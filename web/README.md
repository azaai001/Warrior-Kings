# Warrior Kings (web)

Two browser games built with Next.js and React Three Fiber:

- **The story** (`/`): a third-person adventure in eight chapters about the Benin Kingdom, from Prince Ogun's return
  (about 1440) to the invasion of 1897 and the return of the Bronzes. It follows `../Knowledge_base/README.md`.
- **Outpost arena** (`/arena`): a shooter in a red-earth outpost, over the shoulder or in first person, with bots, online matches (Colyseus) and accounts (Supabase).

They are separate from the Unreal project in the parent folder and use none of Lyra's art, which is licensed for
Unreal Engine products only. The story does use this project's own warrior and eben models from `Content/WarriorKings/Source`.

## Run it

```bash
npm install
npm run dev                 # http://localhost:3000, playable against bots straight away
```

Online play needs the match server and an `.env.local` (copy `.env.example`):

```bash
npm run server              # ws://localhost:2567
```

Accounts, server-side progress, the purse and the leaderboard need a Supabase project: run
every file in `supabase/migrations/` in order, then fill in the Supabase values. The service-role key belongs to the match
server only.

The site is built for `https://beninwarriorkings.com` (`src/lib/site.ts`) and hosted on Cloudflare: build command `npm run build`,
then `npx wrangler deploy`, from this folder (`wrangler.jsonc`, `public/_headers`). Set `NEXT_PUBLIC_MATCH_SERVER` to a `wss://`
address when building; without one the live site offers bot matches only. The match server needs a Node host.

The Android app in `android/` opens this site; `public/.well-known/assetlinks.json` ties the two together (see `android/README.md`).

Errors from the browser and the match server go to [Sentry](https://sentry.io) once `NEXT_PUBLIC_SENTRY_DSN` is set. For
readable stack traces from the built site, also set `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` when building.

| Command | What it does |
| --- | --- |
| `npm test` | Simulation tests plus a live match server with simulated latency |
| `npm run typecheck` | TypeScript |
| `npm run build` | Static site in `out/` |
| `npm run assets:castle` | Rebuild the castle and re-bake its lighting (about 10 s) |
| `npm run assets:fetch` | Rebuild textures and props; needs the [`ktx`](https://github.com/KhronosGroup/KTX-Software) CLI (`KTX_BIN=...`) |
| `npm run assets:models` | Rebuild fighters and weapons in Blender 4.5 (`BLENDER_BIN`, `KTX_BIN`; about 15 min). Needs three head models, see below |
| `npm run assets:guns` | Fit the four guns of the bought Fab pack (`scripts/models/weapoms*.fbx`, `BLENDER_BIN`, `KTX_BIN`; about 2 min a gun, `ONLY=revolver` bakes one) |
| `npm run assets:m4` | Fit the bought M4 and rifle scope (`scripts/models/m4_animations.zip`, `lowpoly10xscope.zip`, `BLENDER_BIN`, `KTX_BIN`; about 20 s) |

## Folder structure

```
scripts/           offline asset pipeline: CC0 downloads -> KTX2 / Draco, castle builder and light bake
public/assets/     what the browser downloads
src/game/sim/      the rules. No rendering, no DOM; shared by browser and server
  player.ts        FPS core: sprint, slide, crouch, jump, aim, reload, recoil
  weapons.ts       weapon and attachment tables (tune here)
  match.ts         authoritative match: hit detection, rewind, scoring, input validation
  modes.ts bots.ts nav.ts progression.ts snapshot.ts collision.ts
src/game/client/   input, sound, settings, local and networked sessions
src/game/render/   materials, castle, effects, weapon models, first-person view, post-processing
src/game/character/ the story's people on the arena's skeleton, and their procedural animation
src/ui/            menus and HUD (Tailwind)
server/            Colyseus room, matchmaking, profile writes
supabase/          database schema and row security
```

## How the story works

- `src/story/sim/chapters.ts` holds the whole script as data: lines, goals, fights and the closing notes on what is history
  and what is invented. Edit the story there.
- `src/story/sim/world.ts` runs the rules with no graphics, so `tests/story.test.ts` can play every chapter to the end.
- `src/story/sim/town.ts` runs daily life in the city: who lives there, their routines, and what they say in each chapter.
- `src/story/sim/people.ts` holds the people and timeline shown under "People and dates".
- `src/story/sim/script.ts` lists every line that is spoken. The recordings in `public/assets/story/voice/` are named after the voice and
  the words, so after changing any line, goal or voice run `npm run assets:voice` (needs Python and Kokoro, see `scripts/voice/make.py`); a test fails if one is missing.
- The theme is composed and rendered by `scripts/music/theme.py` (`npm run assets:music`): a calm and a battle layer in time with each other, faded in `score` in `src/story/render/Scene.tsx`.
- The way to the next goal comes from `World.guide` and `Paths.route`: arrows on the ground, at the edge of the picture and under the goal.
- `src/story/sim/place.ts` holds the shape of the city (outer wall, nine gates, houses) and of Gelegele. Collision, scenery and the Map page
  (`src/story/ui/Map.tsx`) all read it.
- `src/story/render/` draws it: `paint.ts` holds the surfaces (scanned earth, laid thatch from `straw.ts`), the skies and how bright each night is, `plants.ts` the trees, palms and grass, `arms.ts` the scanned guns shared with the arena, `lod.ts` lighter bodies for people far away, `city.ts` the city, `river.ts` Gelegele and the Benin River, `cast.ts` the
  costumes, `gore.ts` wounds and blood.
- Add `?debug` to the address for `window.story`; `story.skip(5)` jumps to step 5 of a chapter.
- `npm run assets:story` repacks the characters. It needs `.asset-cache/benin/warrior.glb`, a copy of
  `Content/WarriorKings/Source/warrior_rigged_weapons.glb` from the `cursor/warrior-ranged-weapons-114d` branch.

## Phones and tablets

Touch screens get on-screen sticks and buttons (`src/story/ui/Touch.tsx`, `Touch` in `src/ui/Hud.tsx`) and start on low graphics.
Both share the round buttons in `src/ui/Keys.tsx`: the main action in the corner, up to three more on a curve around it, rare ones
in a row at the top right, and each only while it can do something. Sizes and places are the `.key` rules in `src/app/globals.css`.
The game is always drawn sideways: `#stage` in `src/app/globals.css` turns a quarter on an upright phone or tablet, and a tall
window on a computer shows a wide picture. Browsers refuse fullscreen until the player acts, so the first tap, click or key
anywhere starts it (`src/ui/Stage.tsx`), and Begin, Play and Resume return to it after Esc; iPhones
do not allow it from a web page, only from the home screen. The title screen offers to install the game (`src/lib/install.ts`).

## How the arena works

- **One simulation.** `Match` runs in the tab for bot games and on the server online. Bots and people use the same `Cmd`.
- **Maps.** Matches against bots are fought at the Outpost, in the Town or in the Castle; the menu chooses. `sim/level.ts` holds the place being fought over, and
  `perLevel` works derived lists out again when it changes. The town and the castle are each one list of what stands where (`world/town.ts`, `world/castle.ts`): the
  rules take their colliders from it and `render/place.ts` draws it. Nearly every piece has a twin half way round the middle, so neither side is favoured. Online matches are always at the Outpost, so the match server knows nothing of the others. `tests/maps.test.ts` checks both.
- **Sides.** People are always Benin warriors, up to four together, against British soldiers played by bots; warrior bots make up the numbers in
  team modes. In Free for All a lone warrior faces three soldiers, and each warrior who joins brings one more. Warriors fight each other there too.
- **People.** The fighters are the story's own (`story/render/tailor.ts` sews their clothes). `character/models.ts` moves them onto the arena's
  skeleton, and `rig.ts` poses them in code. `moves.ts` holds the stride and what the hands do in each reload; the story uses the same
  reloads on top of its recorded clips (`story/render/cast.ts`).
- **Lens.** `render/lens.ts` is shared by both games: depth of field in the story's conversations and opening shots, soft edges while aiming.
  Nothing near the middle of the screen is blurred in a fight, and low quality leaves it out.
- **Grenades and hits.** `sim/grenade.ts`: two a life, thrown with G. They bounce, walls stop the blast, and it hurts the thrower but not comrades. Shots to the
  legs do less. A hit throws the body away from where it came from (`Rig.hit`).
- **Crates.** `sim/supplies.ts` places two of ammunition and two of armour. Walking up to an open one is enough; it is filled again after a while. Armour takes part
  of every blow except to the head, and is lost on death. `render/supplies.ts` draws them.
- **Netcode.** 60 Hz simulation, 20 Hz snapshots. Clients predict themselves and replay unacknowledged input; others are
  drawn 100 ms in the past. The server rewinds targets by up to about 217 ms when judging a shot.
- **Cheating.** Clients send only movement, view and buttons. Position, ammo, fire rate, damage and unlocks are decided by
  the server, and input is limited to real time. Aimbots and wallhacks are not detected.
- **Intruders.** `server/honeypot.ts` answers decoy addresses such as `/.env` and `/wp-login.php`, reports whoever opens one and
  blocks their network for 15 minutes. Behind a proxy, set `TRUSTED_PROXIES`; until then it reports but does not block.
- **Light.** Sky visibility and torchlight are baked per vertex in `build-castle.mjs`. At runtime there is one shadowed sun
  and two torch lights that follow the viewer.
- **Finding the way.** `sim/guide.ts` picks the goal: the nearest point, site or keg, or in the kill modes the last loud gunshot. It never points at a
  silent enemy. `render/trail.ts` draws the arrows for both games.
- **Sound.** The herald's calls and comrades' shouts are listed in `sim/herald.ts` and recorded with the story's voices; the theme is the story's, played low.
- **Frame rate.** Resolution adapts to hold 60 FPS. Quality presets are in `GameCanvas.tsx` and `Scene.tsx`.

## Cowries, manillas and the market

The story and the arena share one purse. **Cowries** are the common currency, earned by playing. **Brass manillas** are rarer: first-time chapter finishes, optional chapter challenges, and arena level-ups. Queen Idia’s name is not used on either currency.

- Story: cowries for defeated invaders, finishing a chapter, and a few hidden cowrie caches in Benin City. Manillas for the first finish of a chapter and for optional challenges such as finishing without falling.
- Arena: cowries for finishing a match, winning, and kills. The match server decides online rewards. Short matches and idle play pay almost nothing, and a day of arena play is capped.
- The **Market**, from the title screen and the menus, sells cosmetics only: armour finishes, ada and eben designs, war paint, banners, and allied warrior looks. Masks, damage, health, ammo and weapon stats are never sold. Armour, war paint, the ada, the banner and the allies' look show in both games; the eben shows in the story only. The colour goes on the metal, never on skin (`src/economy/dress.ts`).
- Guests keep the purse in this browser, and it stays there: an account starts its own purse and never takes anything from a guest's. Signed-in players keep theirs in Supabase, where the browser can only buy and equip.
- **Who pays an account.** Only the match server, and only for play it has seen. It referees online matches itself. For a story chapter, the browser sends a recording of the inputs (`story/sim/tape.ts`), and the server plays it again through the same `World` (`server/story.ts`) and pays for what happens in that replay. Chance comes from the player and the run, and the recording carries a running check of how it went, so a copied one fails. A run is paid once, and nobody can be paid for more play than there was time for. Chapters played again share the arena's daily limit. Matches against bots run in the browser unseen, so they pay guests only.
- **Keep the replay exact.** `story/sim` may use only its inputs and its seed: no clock, no `Math.random`, and `sin`, `cos`, `atan2`, `exp` and `hypot` from `exact.ts`, because `Math` differs between browsers. The page may read the `World` but not change it. The site and the match server must run the same version of `story/sim`: after changing it, deploy both, or finished chapters are refused.
- What this cannot stop is a program that really plays the chapters, in real time.
- There is no real money, crypto, trading or cash-out. `src/economy/payments.ts` and `credit_manillas_from_payment` are the later Stripe credit path. They stay disabled and would credit on the server, once per payment id.
- `tests/purse.test.ts` runs every migration on a real Postgres in memory and checks that prices, pay and caps match the game's own. `tests/tape.test.ts` records and replays every chapter and tries to cheat the server. Run `0003_economy.sql` and `0004_checked_rewards.sql` before deploying the match server; until then accounts are paid nothing.

## Roadmap

1. Done: scene, baked light, post-processing, asset pipeline
2. Done: first-person movement, five weapons, attachments, bots
3. Done: four modes, authoritative server, prediction, lag compensation
4. Done: HUD, menus, XP, unlocks, loadouts, accounts schema, leaderboard
5. Next: profile on real GPUs and phones, then tune the presets
6. Next: deploy (static host for `out/`, a Node host for `server/`), regional servers, reconnect after a drop
7. Done: Blender-baked fighters, scanned faces and rifles
8. Next: a second map
9. Next: skill-based matchmaking, parties, reporting and statistical cheat detection

## Credits

- Textures, sky, props and the scanned bolt-action rifle (used for the Longrifle and, re-cut, the Repeater): [Poly Haven](https://polyhaven.com), CC0.
- Faces: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT, via [rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs). Keep `public/assets/models/LICENSE-ROCKETBOX.txt` and `public/assets/story/LICENSE-ROCKETBOX.txt` with the game.
- Story animations: Universal Animation Library by Quaternius, CC0 (`public/assets/story/LICENSE-UAL.txt`).
- Music: an original piece, written and played by `scripts/music/theme.py`.
- Voices: generated on our own machine with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), Apache 2.0.
- Castle, armour, cloth, musket, Ada and sound are made by the scripts in this folder. The story's assault rifle is built in `src/story/render/arms.ts`.

To rebuild the models, download `rocketbox-threejs-mid.zip` from the rocketbox-threejs v0.3.0 release and unzip `Delivery_Male_01`, `Male_Adult_12` and `Police_Male_07` into `.asset-cache/rocketbox/`.

### Bought guns

The AK-47, the pump shotgun, the revolver and the sawn-off come from "LOW POLY GUNS" by SNDK STUDIOS BR on Fab (Fab Standard licence). The licence lets the
game use them but not share the files, so the pack and `public/assets/models/armoury.glb` are ignored by git: **never commit them**.
Without them the game still runs, with its own older guns. Build the live site on a computer that has `armoury.glb`.

The M4 (with its recorded reload) and the rifle scope (by powers28) are bought too, and are treated the same way: `armoury_m4.glb` and the `armoury_m4_*` and
`armoury_optic_*` pictures are ignored by git, and must be on the computer that builds the live site.

The Marksman Rifle is `scripts/models/sm_rifle.fbx`, fitted by `npm run assets:rifle` (`armoury_dmr*`). Its picture did not come with it, so the script bakes its
steel and sand-coloured polymer. The champion, one in three of Benin's fighters who are not the player, is a gladiator fitted by `npm run assets:champion` (`champion.glb`, `champion_*`);
his clay skin is made brown there. The game may use both but not share the files, so they are ignored by git, and must be on the computer that builds the live site. Without them
the rifle is drawn as the older repeater and the champion as a warrior.

### Acted motions

`npm run assets:moves` (needs Blender 4.5) takes the falls, cheers and ways of standing about from two packs in `scripts/models`, Combat Essentials (`combat_essentials*.zip`)
and Basic Motions (`animation_pack_basic*.unitypackage`), and writes `public/assets/models/moves.bin`. In the arena the fallen pitch forward or go down on their knees, and
when a round is decided the winners cheer and the losers hang their heads; in the story people fall the same way, and townsfolk talk with their hands, fold their arms and
call out their wares. It is drawing only: `src/game/character/motion.ts` plays it, and neither simulation knows of it. The game may use the packs but not share them, so they and the file
are ignored by git, and must be on the computer that builds the live site. Without the file the dead topple stiffly and nobody cheers.

### Fab packs for the maps

The town is built from "Slum Alley" and the castle from "Medieval Castle", both by Atlas Kits, with vehicles and tents from "Military Free" and stones from "Free
Realistic Rocks". The hides on the story's floors are from "Animal Rug Pack - Free Version". They come from Fab under its Standard licence: the game may use them but not share the files, so
the zips in `scripts/models` and what `npm run assets:places` makes from them (`place_*.glb`, `hide_*.webp`) are ignored by git: **never commit them**. A copy built without
them offers only the Outpost. Build the live site on a computer that has them. The kits came without their pictures, so the colours are ours and `render/place.ts` adds the stone, brick and rust.
