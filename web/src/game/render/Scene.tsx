'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Models, lookFor, type Look } from '../character/models';
import { Rig } from '../character/rig';
import { rt } from '../client/runtime';
import { sound } from '../client/audio';
import { partOf } from '../client/flesh';
import { persist, useGame, type FeedRow, type Hud } from '../client/store';
import { voiceUrl, warm } from '@/lib/voice';
import { coverAhead, groundAt, rayWorld } from '../sim/collision';
import { goalFor, walk, type Goal } from '../sim/guide';
import { HERALD, MATES, POINT_NAMES, SHOUTS, say } from '../sim/herald';
import type { MatchEvent } from '../sim/match';
import { FULL_HP, MODES, PHASE, TEAM_NAMES } from '../sim/modes';
import { EYE, direction, held, type Fire } from '../sim/player';
import { Shoulder, sight, solidity, type Sight } from '../sim/view';
import { WEAPONS, causeName, stats } from '../sim/weapons';
import { GRENADE } from '../sim/grenade';
import { fieldOfView, spring } from '@/story/sim/camera';
import type { Assets } from './assets';
import { Fx } from './fx';
import { lens } from './lens';
import { FOG, fading, globals } from './materials';
import { grade } from './PostFx';
import { Trail, onEdge, showWay } from './trail';
import { weaponParts } from './weaponModels';
import { TorchLights, aimSun, buildWorld, dust, skyLight } from './world';
import type { Session } from '../client/session';
import { settleArena, settleOnline } from '@/economy/actions';
import { ARMOUR, SUPPLIES } from '../sim/supplies';
import { Supplies, breastplate } from './supplies';
import { bannerCloth, currentLook, dropBanner } from '@/economy/dress';
import { cosmeticKey, useEconomy } from '@/economy/store';
import { TICK } from '../sim/player';
import { level, mapId, openMap } from '../sim/level';
import { loadPlace, type World } from './place';

/** Hot, hazy daylight, before the player's brightness setting. */
export const EXPOSURE = 1.12;
/** As on the rest of the screen: blue for the player's side, which is always Benin, and red for the British. */
const TEAM_COLOURS = ['#7fa8dc', '#d2553f'];
let key = 0;

/** Once a round or the match is decided, how each side takes it. A draw pleases nobody and grieves nobody. */
const moodOf = (snap: { phase: number; winner: number | null }, team: number) => (snap.phase !== PHASE.roundEnd && snap.phase !== PHASE.over) || snap.winner === null || snap.winner < 0 ? null : team === snap.winner ? 'won' as const : 'lost' as const;

const AHEAD = new THREE.Vector3();
export function Scene({ assets }: { assets: Assets }) {
  const { gl, scene, camera, size } = useThree();
  const quality = useGame((s) => s.settings.quality);
  const outpost = useMemo<World>(() => buildWorld(assets), [assets]), map = useGame((s) => s.map);
  const [world, setWorld] = useState(outpost);
  const kit = useMemo(() => ({ parts: weaponParts(assets), models: new Models(assets) }), [assets]);
  const sun = useMemo(() => skyLight(quality === 'high' ? 2048 : quality === 'medium' ? 1536 : 1024), [quality]);
  const motes = useMemo(() => dust(quality === 'high' ? 900 : quality === 'medium' ? 500 : 200), [quality]);
  const torches = useMemo(() => new TorchLights(), []);
  const live = useRef({ tick: 0, crates: null as Supplies | null, /** Where the last round to find a body landed, until its hit is told. */ lead: null as { at: [number, number, number] } | null, session: null as Session | null, rigs: new Map<number, { rig: Rig; look: string; step: number }>(), shooters: new Map<number, number>(), hits: new Map<number, { at: [number, number]; t: number }>(), roll: 0, tilt: 0, landed: 9, stood: true, killer: null as string | null, fx: null as Fx | null, banner: undefined as THREE.Mesh | undefined, self: null as { rig: Rig; look: string } | null, shoulder: new Shoulder(), sight: null as Sight | null, sprint: 0, faceYaw: 0, facePitch: 0, hurt: 0, shake: 0, punch: 0, steps: 0, hudT: 0, reloading: false, lastPhase: -1, dead: 0, group: new THREE.Group(), trail: new Trail({ start: 2.6, gap: 2, size: 0.62, count: 9, glow: 1.6 }), goal: null as Goal | null, walk: [] as [number, number][], wayT: 0, heard: null as { at: [number, number]; t: number } | null, fight: 0, timer: 0, briefed: false, shoutT: 0, loading: new Set<number>(), stopWarm: () => {} });

  useEffect(() => {
    scene.environment = assets.env; scene.environmentIntensity = 0.85;
    scene.fog = new THREE.FogExp2(FOG, 0.0052);
    camera.rotation.order = 'YXZ';
    scene.add(live.current.group, live.current.trail.root, camera);
    const l = live.current;
    return () => { l.group.removeFromParent(); l.trail.root.removeFromParent(); l.stopWarm(); };
  }, [assets, scene, camera]);

  const warmed = useRef<World | null>(null); // the last world whose shaders are ready
  // Another map is fetched when it is picked. The rules change to it only once it can be seen.
  useEffect(() => {
    let on = true; const g = useGame.getState();
    const show = (w: World) => { live.current.crates?.dispose(); live.current.crates = null; openMap(map); setWorld(w); if (warmed.current === w) g.set({ ready: true }); };
    if (map === 'outpost') { show(outpost); return; }
    g.set({ ready: false });
    loadPlace(map, assets, gl).then((w) => { if (on) show(w); }).catch((e) => { console.error(e); if (on) g.set({ map: 'outpost', error: 'That map could not be loaded. Check your connection and pick it again.' }); });
    return () => { on = false; };
  }, [map, outpost, assets, gl]);

  // Compile every shader up front so the first shot does not hitch.
  useEffect(() => {
    let on = true;
    const warm = new THREE.Group();
    const cast: [Look, 'foe' | 'mate' | 'self'][] = [['asoro', 'self'], ['warrior', 'mate'], ['warrior', 'foe'], ['champion', 'mate'], ['champion', 'foe'], ['soldierA', 'foe'], ['soldierB', 'foe'], ['officer', 'foe']];
    const rigs = cast.map(([look, side]) => new Rig(kit.models.fighter(look, 0, side), kit.parts)), fx = new Fx(kit.parts, true, []), crates = new Supplies();
    warm.add(crates.root, ...rigs.map((r) => r.root), fx.root); warm.position.y = -50; scene.add(warm);
    gl.compileAsync(scene, camera).catch(() => {}).finally(() => { warm.removeFromParent(); if (on) { warmed.current = world; useGame.getState().set({ ready: true }); } });
    return () => { on = false; };
  }, [gl, scene, camera, kit, world]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), g = useGame.getState(), l = live.current, s = rt.session, input = rt.input, cam = camera as THREE.PerspectiveCamera;
    sun.shadow.needsUpdate = (l.tick = (l.tick + 1) % 2) === 0; // half as often as the picture: the fort never moves
    globals.uTime.value += dt; world.update(globals.uTime.value); gl.toneMappingExposure = EXPOSURE * g.settings.brightness;
    (motes.material as THREE.ShaderMaterial).uniforms.uScale.value = size.height;
    if (s !== l.session) begin(s);
    if (!s || !input) sound.mood(1, 0);
    if (!s || !input) { // menu: a slow drift across the yard towards the keep
      const t = globals.uTime.value * 0.035;
      if (mapId === 'outpost') cam.position.set(Math.sin(t) * 6.5 + 1, 2.5 + Math.sin(t * 1.7) * 0.5, 15.5 + Math.cos(t * 0.8) * 1.6); else cam.position.set(Math.sin(t) * 2.6, 2.7 + Math.sin(t * 1.7) * 0.4, 9.8 + Math.cos(t * 0.8) * 0.9); cam.lookAt(Math.sin(t * 0.6) * 1.5, mapId === 'castle' ? 6.6 : 4.7, -14);
      const look = (window as { wk?: { look?: number[] } }).wk?.look; if (look) { cam.position.set(look[0], look[1], look[2]); cam.lookAt(look[3], look[4], look[5]); } // `?debug` only: a fixed view for pictures
      fov(cam, look ? 68 : 52); aimSun(sun, look?.[3] ?? 0, look?.[5] ?? 2); torches.update(cam.position.x, cam.position.z - 8, globals.uTime.value);
      return;
    }

    input.frame(dt);
    s.frame(dt, input);
    const snap = s.snap, me = snap?.me, b = s.view;
    if (!snap || !me) return;
    const alive = snap.players.find((p) => p.id === s.me)?.alive ?? false, load = held(b, me.loadout), w = stats(load);

    // ---- other fighters
    const seen = new Set<number>();
    const teams = MODES[s.mode].teams, mine = snap.players.find((p) => p.id === s.me)?.team;
    for (const p of s.others) {
      seen.add(p.id);
      const foe = !teams || p.team !== mine, look = `${p.side}${foe}${foe ? '' : cosmeticKey()}`;
      let r = l.rigs.get(p.id);
      if (r && r.look !== look) { r.rig.dispose(); r = undefined; }
      if (!r) { r = { rig: new Rig(kit.models.fighter(lookFor(p.side, p.id), p.id, foe ? 'foe' : 'mate'), kit.parts, null, assets.motions), look, step: 0 }; l.rigs.set(p.id, r); l.group.add(r.rig.root); }
      r.rig.mood = moodOf(snap, p.team); r.rig.armour(p.plate, breastplate);
      r.rig.update(p, dt, Math.hypot(p.x - b.x, p.z - b.z) / input.zoom);
      // Bodies do not block each other, so never draw one from the inside.
      r.rig.root.visible = Math.hypot(p.x - b.x, p.z - b.z) > 0.6 || Math.abs(p.y - b.y) > 1.8;
      const v = Math.hypot(p.vx, p.vz);
      if (p.alive && p.grounded && p.stance === 0 && (r.step += v * dt) > 1.9) { r.step = 0; sound.step([p.x, p.y, p.z], v > 5); }
    }
    for (const [id, r] of l.rigs) if (!seen.has(id)) { r.rig.dispose(); l.rigs.delete(id); }

    // ---- camera
    l.dead = alive ? 0 : Math.min(1, l.dead + dt * 1.8);
    l.shake *= Math.exp(-7 * dt); l.punch *= Math.exp(-14 * dt); l.hurt *= Math.exp(-1.7 * dt); l.roll *= Math.exp(-11 * dt);
    const shake = l.shake * 0.02, t = globals.uTime.value;
    const speed = Math.hypot(b.vx, b.vz), roll = b.stance === 2 ? 0.055 : 0;
    const scoped = alive && load.optic === 'longGlass' && b.ads > 0.85, first = alive && g.settings.view === 'first', eyes = scoped || first, ads = b.ads * b.ads * (3 - 2 * b.ads);
    l.sprint = spring(l.sprint, speed > 5.4 ? 1 : 0, dt, 8);
    // The story's camera, over the right shoulder, or the fighter's own eyes if the player likes that better. The spyglass is always looked through directly.
    if (eyes) { cam.position.set(b.x, b.y + b.eye, b.z); l.shoulder.cut(); } else cam.position.set(...l.shoulder.follow(b, input.yaw, input.pitch, { aim: ads, sprint: l.sprint, combat: w.type === 'melee' && l.fight > 0 ? 0.5 : 0 }, dt));
    const foes = s.others.filter((p) => p.alive && (!teams || p.team !== mine)), aim = (l.sight = eyes ? { ...sight([b.x, b.y + b.eye, b.z], input.yaw, input.pitch, b, foes), yaw: input.yaw, pitch: input.pitch } : sight([cam.position.x, cam.position.y, cam.position.z], input.yaw, input.pitch, b, foes));
    input.lead = alive ? [Math.atan2(Math.sin(aim.yaw - input.yaw), Math.cos(aim.yaw - input.yaw)), aim.pitch - input.pitch] : [0, 0];
    cam.rotation.set(input.pitch + Math.sin(t * 61) * shake, input.yaw + Math.sin(t * 53) * shake, (roll + l.roll) * 0.6 + Math.sin(t * 47) * shake);
    if (b.grounded && alive && b.stance !== 2 && (l.steps += speed * dt) > (speed > 5 ? 2.1 : 1.7)) { l.steps = 0; if (speed > 1) sound.step(undefined, speed > 5); }
    // The camera has weight: it dips with each stride and landing, and leans a little into a side-step. Where shots go does not change.
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; if (b.grounded && !l.stood) l.landed = 0; l.stood = b.grounded; l.landed += dt; l.tilt = spring(l.tilt, alive && !scoped && !calm ? -(b.vx * Math.cos(input.yaw) - b.vz * Math.sin(input.yaw)) * 0.0022 * (1 - ads * 0.7) : 0, dt, 7);
    cam.rotation.z += l.tilt; if (!scoped && !calm && alive) cam.position.y += (b.grounded ? Math.cos((l.steps / (speed > 5 ? 2.1 : 1.7)) * Math.PI * 2) * 0.004 * Math.min(1, speed / 4) * (1 + l.sprint) * (1 - ads * 0.8) : 0) - (l.landed < 0.3 ? Math.sin((l.landed / 0.3) * Math.PI) * 0.05 : 0);
    lens.set(0, 4, 0.8 * l.dead); // an aimed picture stays sharp to its edges
    const zoom = scoped ? w.zoom : 1 + (w.zoom - 1) * ads;
    input.zoom = zoom;
    const wide = fieldOfView({ aim: 0, sprint: l.sprint, tactical: 0, combat: 0, calm }) + (g.settings.fov - 78) * 0.5 + l.punch;
    fov(cam, (2 * Math.atan(Math.tan((wide * Math.PI) / 360) / zoom) * 180) / Math.PI);
    cam.updateMatrixWorld();
    sound.listen(b.x, b.z, input.yaw);

    b.yaw = input.yaw; b.pitch = input.pitch;
    const reloading = b.reloadT > 0, own = snap.players.find((p) => p.id === s.me);
    if (own) {
      const dressed = cosmeticKey(); let r = l.self;
      if (r && r.look !== dressed) { r.rig.dispose(); dropBanner(l.banner); r = null; }
      if (!r) {
        const look = currentLook(); r = l.self = { rig: new Rig(kit.models.fighter('asoro', own.id, 'self'), kit.parts, look.ada, assets.motions), look: dressed };
        l.banner = look.banner ? bannerCloth(look.banner) : undefined; if (l.banner) { l.banner.material = fading(l.banner.material as THREE.MeshStandardMaterial, kit.models.solid); r.rig.pin(l.banner, 'chest'); }
        l.group.add(r.rig.root); l.faceYaw = input.aimYaw; }
      l.faceYaw += Math.atan2(Math.sin(input.aimYaw - l.faceYaw), Math.cos(input.aimYaw - l.faceYaw)) * (1 - Math.exp(-22 * dt)); l.facePitch = spring(l.facePitch, input.aimPitch, dt, 22);
      r.rig.first = first; r.rig.mood = moodOf(snap, own.team); r.rig.gear = me.loadout; r.rig.armour(own.plate, breastplate);
      r.rig.update({ ...own, alive, x: b.x, y: b.y, z: b.z, vx: b.vx, vz: b.vz, eye: b.eye, stance: b.stance, grounded: b.grounded, yaw: l.faceYaw, pitch: l.facePitch, weapon: load.id, ads: b.ads, charge: b.charge, swing: b.swing, cleave: b.cleave, reloading }, dt, 0, reloading ? 1 - b.reloadT / w.reload : -1);
      if (first) { r.rig.under(cam.position, cam.getWorldDirection(AHEAD)); kit.models.solid.value = 1; } else kit.models.solid.value = spring(kit.models.solid.value, solidity([cam.position.x, cam.position.y, cam.position.z], b, input.yaw), dt, 14);
      // Pressed against a wall the camera comes right up to the head; never look at it from the inside.
      r.rig.root.visible = !scoped && (first || Math.hypot(cam.position.x - b.x, cam.position.y - b.y - b.eye, cam.position.z - b.z) > 0.6);
    }
    if (reloading && !l.reloading && w.type !== 'bow') sound.reload(w.reload);
    l.reloading = reloading;

    l.crates?.update(dt, snap.waits); l.fx!.update(dt, snap.arrows, snap.bombs, snap.points, snap.keg, (team) => (team < 0 ? '#c9c4b8' : TEAM_COLOURS[team]), cam.position);
    aimSun(sun, b.x - Math.sin(input.yaw) * 7, b.z - Math.cos(input.yaw) * 7);
    torches.update(b.x - Math.sin(input.yaw) * 3, b.z - Math.cos(input.yaw) * 3, t);
    grade.hurt(Math.min(1, l.hurt + (alive ? Math.max(0, 0.75 - me.hp / (FULL_HP * 0.6)) : 0.8)));
    const team = mine ?? 0; arcs(l.hits, b, t, alive);
    lead(s, dt, alive, team, cam); markers(s, cam, team, g.settings.guide && alive ? l.goal : null, alive ? l.shooters : null, l.hits, t);
    // The herald and the music
    if (!l.briefed) { l.briefed = true; if (snap.phase === PHASE.countdown) herald(say.brief(s.mode, team === snap.attackers)); }
    if (snap.phase === PHASE.live && !snap.keg.site && MODES[s.mode].kind !== 'search' && l.timer > 60 && snap.timer <= 60) herald(say.minute); l.timer = snap.timer;
    l.shoutT -= dt; for (const p of s.others) { const was = l.loading.has(p.id); if (p.reloading && p.alive) { l.loading.add(p.id); if (!was && Math.random() < 0.4) shout(s, p.id, 'reload'); } else if (was) l.loading.delete(p.id); }
    l.fight = Math.max(0, l.fight - dt); if (snap.phase === PHASE.over) sound.mood(1, 0); else if (l.fight > 0 && alive) sound.mood(0.2, 0.7); else sound.mood(0.45, 0); // low enough to hear footsteps

    if ((l.hudT += dt) > 0.05) {
      l.hudT = 0;
      const low = alive && w.type !== 'melee' && b.grounded ? coverAhead(b.x, b.z, b.y, input.aimYaw) : 0;
      const mv = speed / 4.1, hud: Hud = {
        cover: !low ? null : b.stance === 1 ? (b.eye > EYE.crouch + 0.2 ? null : 'hidden') : 'near', ducked: b.stance === 1, foe: alive && aim.foe ? s.roster.find((r) => r.id === aim.foe)?.name ?? 'Enemy' : null, killer: alive ? null : l.killer,
        hp: Math.ceil(me.hp), armour: Math.ceil((me.armour / ARMOUR.full) * 100), alive, respawn: Math.ceil(me.respawn), shield: me.shield > 0,
        bombs: b.bombs, size: w.magazine, wait: Math.ceil(b.reloadT * 10) / 10, blocked: aim.blocked && b.stance !== 1,
        mag: b.mag[b.slot], reserve: b.reserve[b.slot], weapon: w.name, other: WEAPONS[(b.slot === 0 ? me.loadout.secondary : me.loadout.primary).id].name, melee: w.type === 'melee', canReload: !reloading && w.type !== 'melee' && b.mag[b.slot] < w.magazine && b.reserve[b.slot] > 0,
        reloading: reloading ? Math.round((1 - b.reloadT / w.reload) * 20) / 20 : 0, charge: Math.round(b.charge * 20) / 20,
        spread: Math.round((w.type === 'bow' ? 0.03 * (1.1 - b.charge) : w.hip * (1 - b.ads) + w.bloom * b.heat + 0.012 * mv + (b.grounded ? 0 : 0.05)) * 200) / 200, ads: Math.round(b.ads * 5) / 5, scoped,
        phase: snap.phase, timer: Math.max(0, Math.ceil(snap.timer)), scores: snap.scores, round: snap.round, myTeam: snap.players.find((p) => p.id === s.me)!.team, attackers: snap.attackers, keg: snap.keg.site,
        points: snap.points.map((p) => ({ id: p.id, owner: p.owner, progress: Math.round(p.progress * 50) / 50, by: p.by })), use: Math.round(me.use * 50) / 50, can: me.can, me: s.me, ping: s.ping,
      };
      g.patchHud(hud);
      if (g.roster !== s.roster) g.set({ roster: s.roster });
    }
  }, -1);

  /** Build or tear down everything that belongs to one match. */
  function begin(s: Session | null) {
    const l = live.current;
    l.session = s;
    for (const r of l.rigs.values()) r.rig.dispose();
    l.rigs.clear(); l.fx?.root.removeFromParent(); l.self?.rig.dispose(); l.shoulder.cut(); if (rt.input) rt.input.lead = [0, 0];
    l.shooters.clear(); l.hits.clear(); l.killer = null; l.roll = 0;
    l.fx = null; l.self = null; l.sight = null; l.hurt = l.shake = 0; grade.hurt(0);
    if (rt.markers) rt.markers.replaceChildren();
    l.goal = l.heard = null; l.walk = []; l.wayT = l.fight = l.timer = l.shoutT = 0; l.briefed = false; l.loading.clear(); l.trail.update([], 0, true); l.stopWarm(); l.stopWarm = () => {}; sound.quiet();
    if (!s) return;
    if (useGame.getState().settings.voice > 0) l.stopWarm = warm(HERALD);
    const m = MODES[s.mode];
    l.fx = new Fx(kit.parts, m.kind === 'search', m.kind === 'domination' ? (Object.entries(pointsOf())).map(([id, [x, z]]) => ({ id, x, z, owner: -1, progress: 0, by: -1 })) : []);
    l.crates?.dispose(); l.crates = new Supplies(); l.group.add(l.fx.root, l.crates.root);
    s.onFire = (f) => fired(s, f);
    s.onEvent = (e) => event(s, e);
    s.onReward = (r) => { void settleOnline(r); };
    useEconomy.getState().set({ summary: null, note: null });
  }

  /** The way to the next goal: arrows on the ground, a line under the score, and an arrow at the edge for gunfire out of view. */
  function lead(s: Session, dt: number, alive: boolean, team: number, cam: THREE.Camera) {
    const l = live.current, b = s.view, snap = s.snap!, on = alive && useGame.getState().settings.guide, t = globals.uTime.value;
    if (l.heard && (t - l.heard.t > 5 || Math.hypot(l.heard.at[0] - b.x, l.heard.at[1] - b.z) < 3)) l.heard = null;
    if (!on) { l.goal = null; l.walk = []; l.wayT = 0; } else if ((l.wayT -= dt) <= 0) { l.wayT = 0.2; l.goal = goalFor(s.mode, snap, { x: b.x, z: b.z, team }, l.heard?.at ?? null); l.walk = l.goal ? walk(b.x, b.z, l.goal.at) : []; }
    const g = l.goal, far = g ? Math.hypot(g.at[0] - b.x, g.at[1] - b.z) : 0;
    l.trail.update(far > 4 ? l.walk : [], t, matchMedia('(prefers-reduced-motion: reduce)').matches, (x, z) => groundAt(x, z, 0.3, 0.3));
    showWay(document.getElementById('arena-way'), b.yaw, [b.x, b.z], l.walk[Math.min(4, l.walk.length - 1)] ?? null, far, !!g?.foe, g?.label);
    const el = document.getElementById('arena-edge'), box = rt.markers; if (!el || !box) return; if (!g || g.id || far < 3) { el.style.display = 'none'; return; }
    pv.set(g.at[0], 1.5, g.at[1]).project(cam); const back = pv.z > 1; if (!back && Math.abs(pv.x) < 0.95 && Math.abs(pv.y) < 0.95) { el.style.display = 'none'; return; }
    const W = box.clientWidth, H = box.clientHeight, [x, y] = onEdge(back ? -pv.x : pv.x, back ? -1 : pv.y); el.style.display = ''; el.classList.toggle('foe', g.foe); el.style.transform = `translate(${((x + 1) / 2) * W}px, ${((1 - y) / 2) * H}px) rotate(${Math.atan2(x * W, y * H)}rad)`;
  }
  /** An enemy's bullet that passes close by cracks past the ear and shakes the view. */
  function graze(o: readonly [number, number, number], h: readonly [number, number, number]) {
    const l = live.current, v = rt.session!.view, c = { x: v.x, y: v.y + v.eye, z: v.z }, d = [h[0] - o[0], h[1] - o[1], h[2] - o[2]], n = Math.hypot(...d) || 1, k = ((c.x - o[0]) * d[0] + (c.y - o[1]) * d[1] + (c.z - o[2]) * d[2]) / n;
    if (k < 2 || k > n + 0.6) return;
    if (Math.hypot(o[0] + (d[0] / n) * k - c.x, o[1] + (d[1] / n) * k - c.y, o[2] + (d[2] / n) * k - c.z) < 1.3) { sound.whiz(); l.shake = Math.max(l.shake, 0.35); l.fight = Math.max(l.fight, 4); }
  }
  function herald(text: string) { void sound.say(voiceUrl('herald', text), useGame.getState().settings.voice); }
  /** A comrade close by calls out. Enemies never do: it would give them away. */
  function shout(s: Session, id: number, what: keyof typeof SHOUTS) {
    const l = live.current, p = s.others.find((q) => q.id === id), team = s.roster.find((r) => r.id === s.me)?.team; if (!p || !MODES[s.mode].teams || p.team !== team || l.shoutT > 0 || Math.hypot(p.x - s.view.x, p.z - s.view.z) > 18) return;
    l.shoutT = 5; const lines = SHOUTS[what]; void sound.shout(voiceUrl(MATES[id % MATES.length], lines[Math.floor(Math.random() * lines.length)]), [p.x, p.y + 1.6, p.z], useGame.getState().settings.voice);
  }

  /** Our own weapon: shown immediately, without waiting for the server. */
  function fired(s: Session, f: Fire) {
    const l = live.current, input = rt.input!, me = s.snap?.me; if (!me) return;
    const load = held(s.view, me.loadout), big = load.id === 'musket' || load.id === 'longrifle' || load.id === 'sawnoff';
    if (f.kind === 'swing') { sound.whoosh(f.cleave); return; }
    if (f.kind === 'melee') return;
    if (f.kind === 'bomb') { l.self?.rig.toss(); sound.whoosh(false); return; }
    if (f.kind === 'arrow') { sound.twang(); input.kick(...f.kick); l.self?.rig.kick(); return; }
    const w = stats(load), v = s.view, o = { x: v.x, y: v.y + v.eye, z: v.z }, rays = [f.spread, ...(f.pellets ?? [])].map(([x, y]) => { const d = direction(input.aimYaw + x, input.aimPitch + y), t = rayWorld(o.x, o.y, o.z, ...d, 120); return { d, t, h: [o.x + d[0] * t, o.y + d[1] * t, o.z + d[2] * t] as const }; }), { d } = rays[0];
    const at = l.self ? l.self.rig.muzzle(new THREE.Vector3()) : new THREE.Vector3(o.x, o.y, o.z);
    if (!w.quiet) l.fx!.muzzle(at, d, big, true, s.view.ads);
    for (const r of rays) l.fx!.tracer(at, r.h); if (w.type === 'auto' || load.id === 'marksman') l.fx!.shell(l.self ? l.self.rig.port(new THREE.Vector3()) : at, d);
    for (const { t, h } of rays) if (t < 119) { l.fx!.impact(h, [o.x, o.y, o.z], false); l.fx!.mark([o.x, o.y, o.z], h); }
    if ((w.type === 'auto' || load.id === 'marksman') && !w.quiet) sound.gun(true, undefined, s.view.mag[s.view.slot]); else sound.shot(load.id, w.quiet);
    l.self?.rig.kick(); l.shake = Math.max(l.shake, big ? 0.75 : 0.28); l.punch = big ? 3.4 : 1.6; l.roll = (Math.random() - 0.5) * (big ? 0.03 : 0.014);
    input.kick(...f.kick);
  }

  function event(s: Session, e: MatchEvent) {
    const l = live.current, g = useGame.getState(), other = (id: number) => s.others.find((p) => p.id === id), spot = (id: number): [number, number, number] | undefined => { const p = other(id); return p && [p.x, p.y + 1, p.z]; };
    switch (e.e) {
      case 'shot': {
        { const hit = [e, ...(e.more ?? [])].find((q) => q.flesh); l.lead = hit ? { at: hit.h } : null; }
        if (e.id === s.me) { for (const q of [e, ...(e.more ?? [])]) if (q.flesh) l.fx?.impact(q.h, e.o, true); break; }
        const r = l.rigs.get(e.id), at = r ? r.rig.muzzle(new THREE.Vector3()) : new THREE.Vector3(...e.o), dir = new THREE.Vector3(...e.h).sub(at).normalize();
        r?.rig.kick();
        const mine = s.snap?.players.find((q) => q.id === s.me)?.team, enemy = !MODES[s.mode].teams || other(e.id)?.team !== mine;
        if (enemy) { if (!e.quiet) l.shooters.set(e.id, globals.uTime.value); graze(e.o, e.h); }
        { const foe = other(e.id), d = Math.hypot(e.o[0] - s.view.x, e.o[2] - s.view.z); if (!e.quiet && foe && foe.team !== mine && (!l.heard || globals.uTime.value - l.heard.t > 1.5 || d < Math.hypot(l.heard.at[0] - s.view.x, l.heard.at[1] - s.view.z))) l.heard = { at: [e.o[0], e.o[2]], t: globals.uTime.value }; if (d < 14) l.fight = Math.max(l.fight, 4); }
        if (!e.quiet) l.fx?.muzzle(at, [dir.x, dir.y, dir.z], e.w !== 'repeater' && e.w !== 'carbine' && e.w !== 'marksman' && e.w !== 'revolver');
        l.fx?.tracer(at, e.h, enemy ? 'foe' : 'mate'); l.fx?.impact(e.h, e.o, e.flesh, Math.hypot(e.h[0] - s.view.x, e.h[2] - s.view.z) < 0.8); if (!e.flesh) l.fx?.mark(e.o, e.h);
        for (const q of e.more ?? []) { l.fx?.tracer(at, q.h, enemy ? 'foe' : 'mate'); l.fx?.impact(q.h, e.o, q.flesh, false); if (!q.flesh) l.fx?.mark(e.o, q.h); }
        sound.shot(e.w, e.quiet, e.o); if (!e.flesh) sound.dirt(e.h); break;
      }
      case 'swing': l.lead = null; if (e.id !== s.me) sound.whoosh(e.cleave, spot(e.id)); break;
      case 'take': sound.take(e.kind, e.id === s.me ? undefined : e.at); break;
      case 'toss': if (e.id !== s.me) { l.rigs.get(e.id)?.rig.toss(); sound.whoosh(false, spot(e.id)); } break;
      case 'knock': sound.knock(e.at); break;
      case 'blast': { l.lead = null; l.fx?.blast(e.at); sound.blast(e.at); const d = Math.hypot(e.at[0] - s.view.x, e.at[2] - s.view.z); if (d < 16) { l.shake = Math.max(l.shake, 1.7 * (1 - d / 16)); l.fight = Math.max(l.fight, 5); } break; }
      case 'loose': if (e.id !== s.me) sound.twang(e.o); break;
      case 'stick': l.lead = e.flesh ? { at: e.h } : null; if (!e.flesh) l.fx?.stick(e.h); else l.fx?.impact(e.h, e.h, true); sound.thud(e.h, 0.25); break;
      case 'hit':
        if (e.by === s.me || e.to === s.me) l.fight = 7;
        if (e.by === s.me && e.to !== s.me) { sound.marker(e.head); hitmark(e.head); }
        { // Everyone hears a hit land, at the place it landed. The shot that made it is the event before this one.
          const lead = l.lead, self = e.to === s.me, feet = self ? s.view.y : other(e.to)?.y, blade = e.w === 'ada', at = (blade ? null : lead?.at) ?? spot(e.to) ?? (self ? [s.view.x, s.view.y + 1.2, s.view.z] as [number, number, number] : undefined); l.lead = null; if (at && feet !== undefined) sound.flesh(at, { blade, part: self && !blade ? 'self' : partOf(e.head, at[1] - feet), power: e.dmg, killed: false }); }
        if (e.plate) sound.plate(e.to === s.me ? undefined : spot(e.to));
        l.rigs.get(e.to)?.rig.hit(e.head, e.from);
        if (e.to === s.me) { l.self?.rig.hit(e.head, e.from); l.hurt = Math.min(1, l.hurt + e.dmg / 70); l.shake = Math.min(1.4, l.shake + e.dmg / 60); sound.hurt(); l.hits.set(e.by, { at: e.from, t: globals.uTime.value }); if (e.w !== 'grenade') l.shooters.set(e.by, globals.uTime.value); }
        break;
      case 'kill': {
        { const at = spot(e.to); if (at) sound.final(at); }
        const row = (id: number) => s.roster.find((r) => r.id === id), by = row(e.by), to = row(e.to), entry: FeedRow = { key: ++key, by: by?.name ?? '', to: to?.name ?? '?', weapon: e.by || e.w === 'grenade' ? causeName(e.w) : 'Powder keg', head: e.head, byTeam: by?.team ?? -1, toTeam: to?.team ?? -1, mine: e.by === s.me || e.to === s.me };
        g.set({ feed: [...g.feed.slice(-4), entry], ...(e.by === s.me ? { banner: { key: ++key, title: e.head ? 'Headshot' : 'Slain', sub: to?.name } } : {}) });
        if (e.to === s.me) l.killer = !e.by ? (e.w === 'grenade' ? 'Your own grenade' : null) : e.by === s.me ? null : `${by?.name ?? 'An enemy'}, ${causeName(e.w)}${e.head ? ', headshot' : ''}`;
        if (e.by === s.me) { sound.killed(); hitmark(true, true); } else if (e.by) shout(s, e.by, 'kill'); break;
      }
      case 'spawn': if (e.id === s.me) { rt.input?.steady(); l.shoulder.cut(); l.hits.clear(); l.killer = null; if (rt.input) rt.input.duck = false; } break;
      case 'capture': g.set({ banner: { key: ++key, title: `${TEAM_NAMES[e.team]} hold ${POINT_NAMES[e.p]}` } }); herald(say.capture(e.team, e.p)); sound.horn(); break;
      case 'plant': g.set({ banner: { key: ++key, title: `Keg planted at ${e.site}`, sub: 'The fuse is burning' } }); herald(say.plant(e.site)); sound.horn(); break;
      case 'defuse': g.set({ banner: { key: ++key, title: 'Keg defused' } }); break;
      case 'explode': if (s.snap) l.fx?.explode(s.snap.keg.x, s.snap.keg.z); l.shake = 2.2; sound.boom(); break;
      case 'phase': {
        const team = s.roster.find((r) => r.id === s.me)?.team;
        if (e.phase === PHASE.countdown) { l.briefed = true; herald(say.brief(s.mode, team === s.snap?.attackers)); }
        if (e.phase === PHASE.live) { sound.horn(); herald(say.live); g.set({ banner: { key: ++key, title: MODES[s.mode].kind === 'search' ? `Round ${s.snap?.round ?? 1}` : 'To arms' } }); }
        if (e.phase === PHASE.roundEnd) herald(say.round(e.winner === team, e.reason));
        if (e.phase === PHASE.over) herald(say.end(e.winner === -1 ? 'tie' : e.winner === team ? 'won' : 'lost'));
        if (e.phase === PHASE.roundEnd) g.set({ banner: { key: ++key, title: e.winner === team ? 'Round won' : 'Round lost', sub: e.reason } });
        if (e.phase === PHASE.over) finish(s, e.winner);
        break;
      }
    }
  }

  /** Offline results count towards the guest career and pay the purse here; online, the server does both. */
  function finish(s: Session, winner: number | null) {
    sound.horn();
    if (s.online) return;
    const g = useGame.getState(), r = s.roster.find((q) => q.id === s.me), me = 'match' in s ? (s as { match: import('../sim/match').Match }).match.byId(s.me) : undefined;
    if (!r || !me) return;
    const c = g.career;
    settleArena({ kills: me.kills, won: winner === me.team, score: me.score, seconds: (s.snap?.t ?? 0) * TICK, silent: me.silent }, c.xp, c.xp + me.xp);
    if (g.account) return;
    g.set({ career: { xp: c.xp + me.xp, kills: c.kills + me.kills, deaths: c.deaths + me.deaths, headshots: c.headshots + me.headshots, matches: c.matches + 1, wins: c.wins + (winner === me.team ? 1 : 0) } });
    persist();
  }

  return (
    <>
      <primitive object={world.root} /><primitive object={motes} /><primitive object={sun} /><primitive object={sun.target} />
      {torches.lights.map((t, i) => <primitive key={i} object={t} />)}
    </>
  );
}

const pointsOf = () => level.points;

function fov(cam: THREE.PerspectiveCamera, v: number) { if (Math.abs(cam.fov - v) > 0.01) { cam.fov = v; cam.updateProjectionMatrix(); } }

// ---- HUD pieces that move every frame bypass React and write to the DOM directly.
export const live2d = { hit: null as HTMLElement | null, compass: null as HTMLElement | null };
function hitmark(head: boolean, killed = false) {
  const el = live2d.hit; if (!el) return;
  el.style.color = head ? '#ff6a4d' : '#fff';
  el.getAnimations().forEach((a) => a.cancel());
  el.animate([{ opacity: 1, transform: `translate(-50%,-50%) scale(${killed ? 1.9 : 1.35})` }, { opacity: 0, transform: 'translate(-50%,-50%) scale(0.95)' }], { duration: killed ? 480 : head ? 320 : 220, easing: 'ease-out' });
}
const ARC = 2.2;
/** A red arc for each person who hit us, turning with the view so it keeps pointing at them. */
function arcs(hits: Map<number, { at: [number, number]; t: number }>, b: { x: number; z: number; yaw: number }, now: number, alive: boolean) {
  const box = live2d.compass; if (!box) return;
  for (const [id, h] of hits) if (now - h.t > ARC) hits.delete(id);
  const list = alive ? [...hits.values()] : [];
  while (box.children.length < list.length) box.appendChild(document.createElement('i'));
  for (let i = 0; i < box.children.length; i++) {
    const el = box.children[i] as HTMLElement, h = list[i]; if (!h) { el.style.opacity = '0'; continue; }
    el.style.opacity = `${Math.min(1, (ARC - (now - h.t)) * 1.2)}`; el.style.transform = `rotate(${b.yaw - Math.atan2(-(h.at[0] - b.x), -(h.at[1] - b.z))}rad)`;
  }
}
const inSight = (c: THREE.Vector3, x: number, y: number, z: number) => { const dx = x - c.x, dy = y - c.y, dz = z - c.z, d = Math.hypot(dx, dy, dz) || 1e-6; return rayWorld(c.x, c.y, c.z, dx / d, dy / d, dz / d, d) >= d - 0.4; };
const pv = new THREE.Vector3();
function markers(s: Session, cam: THREE.Camera, team: number, goal: Goal | null, shooters: Map<number, number> | null, hits: Map<number, unknown>, now: number) {
  const box = rt.markers; if (!box || !s.snap) return;
  const list: { id: string; x: number; y: number; z: number; text: string; cls: string }[] = [], col = (t: number) => (t < 0 ? 'none' : t === team ? 'ours' : 'theirs');
  for (const p of s.snap.points) list.push({ id: p.id, x: p.x, y: 2.7, z: p.z, text: p.id, cls: `point ${col(p.owner)}` });
  if (MODES[s.mode].kind === 'search') { if (s.snap.keg.site) list.push({ id: 'keg', x: s.snap.keg.x, y: 1.2, z: s.snap.keg.z, text: '!', cls: 'point theirs' }); else for (const [k, [x, z]] of Object.entries(level.sites)) list.push({ id: k, x, y: 2.7, z, text: k, cls: 'point none' }); }
  if (MODES[s.mode].teams) for (const p of s.others) if (p.alive && p.team === team) list.push({ id: `m${p.id}`, x: p.x, y: p.y + p.eye + 0.5, z: p.z, text: '', cls: 'mate' });
  const kin = (id: number) => id !== s.me && MODES[s.mode].teams && s.snap!.players.find((p) => p.id === id)?.team === team; // a comrade's does no harm
  for (const b of s.snap.bombs) if (shooters && !kin(b.owner) && Math.hypot(b.x - s.view.x, b.z - s.view.z) < 8) list.push({ id: `b${b.id}`, x: b.x, y: b.y + 0.35, z: b.z, text: 'Grenade', cls: 'bomb' });
  // What a crate holds is named only close by, and only to somebody who could use it.
  const me = s.snap.me; if (shooters && me) SUPPLIES.forEach((c, i) => { if (s.snap!.waits[i] > 0 || Math.hypot(c.x - s.view.x, c.z - s.view.z) > 9) return; const need = c.kind === 'armour' ? me.armour < ARMOUR.full : s.view.bombs < GRENADE.carried || s.view.reserve[0] < stats(me.loadout.primary).reserve || s.view.reserve[1] < stats(me.loadout.secondary).reserve; if (need && inSight(cam.position, c.x, 0.9, c.z)) list.push({ id: `c${i}`, x: c.x, y: 1.05, z: c.z, text: c.kind === 'armour' ? 'Armour' : 'Ammunition', cls: 'crate' }); });
  // An enemy who has just fired is marked for a moment, but only while in plain sight.
  if (shooters) for (const p of s.others) { const t = shooters.get(p.id); if (t !== undefined && p.alive && now - t < 1.6 && inSight(cam.position, p.x, p.y + p.eye, p.z)) list.push({ id: `f${p.id}`, x: p.x, y: p.y + p.eye + 0.42, z: p.z, text: '', cls: hits.has(p.id) ? 'foe hot' : 'foe' }); }
  const next = goal && list.find((m) => m.id === goal.id); if (next) next.cls += ' next';
  const W = box.clientWidth, H = box.clientHeight;
  while (box.children.length < list.length) box.appendChild(document.createElement('div'));
  for (let i = 0; i < box.children.length; i++) {
    const el = box.children[i] as HTMLElement, m = list[i];
    if (!m) { el.style.display = 'none'; continue; }
    pv.set(m.x, m.y, m.z).project(cam);
    const behind = pv.z > 1;
    const person = m.cls === 'mate' || m.cls === 'crate' || m.cls.startsWith('foe');
    if (behind && person) { el.style.display = 'none'; continue; }
    let x = behind ? -Math.sign(pv.x) * 0.92 : pv.x, y = behind ? -0.2 : pv.y;
    if (!person) { x = Math.max(-0.92, Math.min(0.92, x)); y = Math.max(-0.7, Math.min(0.74, y)); }
    el.style.display = ''; if (el.className !== m.cls) el.className = m.cls; if (el.textContent !== m.text) el.textContent = m.text; if (m === next) { const d = `${Math.round(Math.hypot(m.x - s.view.x, m.z - s.view.z))} m`; if (el.dataset.m !== d) el.dataset.m = d; }
    el.style.transform = `translate(${((x + 1) / 2) * W}px, ${((1 - y) / 2) * H}px) translate(-50%,-50%)`;
  }
}
