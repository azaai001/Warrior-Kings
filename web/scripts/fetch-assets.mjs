/**
 * Asset pipeline: Poly Haven (CC0) -> KTX2 textures + Draco/KTX2 GLBs.
 *
 *   KTX_BIN=/path/to/ktx npm run assets:fetch
 *
 * Needs the `ktx` CLI from https://github.com/KhronosGroup/KTX-Software (v4.4+).
 * Finished files are skipped; delete one from public/assets to rebuild it.
 */
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, draco, prune, simplify, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { api, download, fetchModel, toKtx2 } from './lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE = path.join(ROOT, '.asset-cache');
const OUT = path.join(ROOT, 'public/assets');
const ENCODE_JOBS = 2;

/** Tiling PBR sets. */
const TEXTURES = {
  wall: { id: 'castle_wall_slates', size: 1024 },
  cobble: { id: 'cobblestone_floor_04', size: 1024 },
  mud: { id: 'muddy_tracks', size: 1024 },
  wood: { id: 'medieval_wood', size: 1024 },
  roof: { id: 'grey_roof_01', size: 512 },
  leather: { id: 'brown_leather', size: 512 },
};

/** Props. `ratio` is the simplification target, `tex` the texture edge in px. */
const MODELS = {
  shield: { id: 'kite_shield', tex: 512, ratio: 0.4 },
  hammer: { id: 'ornate_war_hammer', tex: 512, ratio: 0.6 },
  axe: { id: 'wooden_axe_02', tex: 512, ratio: 1 },
  door: { id: 'large_castle_door', tex: 512, ratio: 0.5 },
  barrel: { id: 'wine_barrel_01', tex: 512, ratio: 0.3 },
  bucket: { id: 'wooden_bucket_01', tex: 256, ratio: 0.4 },
  firepit: { id: 'stone_fire_pit', tex: 512, ratio: 1 },
  rock: { id: 'rock_07', tex: 512, ratio: 0.12 },
  statue: { id: 'gothic_statue', tex: 512, ratio: 0.4 },
};

const SKY = 'overcast_soil_puresky';

async function textureSet(name, { id, size }) {
  const maps = { diff: ['Diffuse', 'color'], nor: ['nor_gl', 'normal'], arm: ['arm', 'data'] };
  if (Object.keys(maps).every((m) => existsSync(`${OUT}/tex/${name}_${m}.ktx2`))) return;
  const files = await api(id);
  for (const [m, [key, kind]] of Object.entries(maps)) {
    const src = await download(files[key]['1k'].jpg.url, `${CACHE}/${id}/${m}.jpg`);
    await toKtx2(src, `${OUT}/tex/${name}_${m}.ktx2`, size, kind);
  }
}

async function model(name, { id, tex, ratio }) {
  const target = `${OUT}/models/${name}.glb`;
  if (existsSync(target)) return;
  const src = await fetchModel(id, CACHE);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'draco3d.encoder': await draco3d.createEncoderModule(),
    'draco3d.decoder': await draco3d.createDecoderModule(),
  });
  const doc = await io.read(src);
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const mat of doc.getRoot().listMaterials()) {
    const kinds = [[mat.getBaseColorTexture(), 'color'], [mat.getNormalTexture(), 'normal'], [mat.getMetallicRoughnessTexture(), 'data'], [mat.getOcclusionTexture(), 'data']];
    for (const [t, kind] of kinds) {
      if (!t || t.getMimeType() === 'image/ktx2') continue;
      const tmp = `${CACHE}/${id}/${t.getName() || kind}-${kind}.ktx2`;
      await toKtx2(Buffer.from(t.getImage()), tmp, tex, kind);
      t.setImage(new Uint8Array(await readFile(tmp))).setMimeType('image/ktx2').setURI('');
    }
  }
  await MeshoptSimplifier.ready;
  await doc.transform(
    dedup(),
    weld(),
    ...(ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01 })] : []),
    prune(),
    draco({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
  );
  await mkdir(path.dirname(target), { recursive: true });
  await io.write(target, doc);
}

/** Decode a new-style RLE Radiance file to float RGB. */
function decodeHdr(buf) {
  let p = 0;
  const line = () => { let s = ''; while (buf[p] !== 10) s += String.fromCharCode(buf[p++]); p++; return s; };
  while (line() !== '') { /* header */ }
  const [, h, , w] = line().split(' ').map((v) => Number(v));
  const out = new Float32Array(w * h * 3);
  const row = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    p += 4;
    for (let c = 0; c < 4; c++) {
      for (let x = 0; x < w;) {
        let n = buf[p++];
        if (n > 128) { n -= 128; row.fill(buf[p++], c * w + x, c * w + x + n); } else { row.set(buf.subarray(p, p + n), c * w + x); p += n; }
        x += n;
      }
    }
    for (let x = 0; x < w; x++) {
      const e = 2 ** (row[3 * w + x] - 136);
      for (let c = 0; c < 3; c++) out[(y * w + x) * 3 + c] = row[c * w + x] * e;
    }
  }
  return { w, h, data: out };
}

/** 256px HDR for image-based light, 2k tonemapped WebP for the visible sky dome. */
async function sky() {
  if (existsSync(`${OUT}/sky/ibl.hdr`) && existsSync(`${OUT}/sky/sky.webp`)) return;
  const files = await api(SKY);
  const file = await download(files.hdri['2k'].hdr.url, `${CACHE}/${SKY}/sky.hdr`);
  const { w, h, data } = decodeHdr(await readFile(file));
  await mkdir(`${OUT}/sky`, { recursive: true });

  const W = 256, H = 128, k = w / W;
  const body = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = [0, 0, 0];
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) for (let c = 0; c < 3; c++) s[c] += data[((y * k + j) * w + x * k + i) * 3 + c] / (k * k);
    const m = Math.max(...s);
    const o = (y * W + x) * 4;
    if (m > 1e-32) {
      const e = Math.ceil(Math.log2(m));
      const f = 256 / 2 ** e;
      for (let c = 0; c < 3; c++) body[o + c] = Math.min(255, s[c] * f);
      body[o + 3] = e + 128;
    }
  }
  await writeFile(`${OUT}/sky/ibl.hdr`, Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`), body]));

  const px = Buffer.alloc(w * h * 3);
  for (let i = 0; i < px.length; i++) px[i] = 255 * (1 - Math.exp(-data[i] * 1.1)) ** (1 / 2.2);
  await sharp(px, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 82 }).toFile(`${OUT}/sky/sky.webp`);
}

/** Tiling chain-mail and hammered-steel normal maps, generated so no scan licence is involved. */
async function armourMaps() {
  if (existsSync(`${OUT}/tex/steel_nor.ktx2`)) return;
  const N = 512;
  const wrap = (d) => d - Math.round(d);
  const mail = new Float32Array(N * N);
  const R = 8; // rings per tile
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let best = 0;
    for (let layer = 0; layer < 2; layer++) {
      const u = (x / N) * R + layer * 0.5, v = (y / N) * R + layer * 0.5;
      const dx = wrap(u - Math.floor(u) - 0.5 + 0), dy = wrap(v - Math.floor(v) - 0.5);
      const r = Math.hypot(dx, dy * 1.15);
      const t = Math.max(0, 1 - ((r - 0.42) / 0.13) ** 2);
      best = Math.max(best, Math.sqrt(t) * (0.8 + 0.4 * (layer ? dx : -dx)));
    }
    mail[y * N + x] = best;
  }
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const steel = new Float32Array(N * N), grime = new Float32Array(N * N);
  const stamp = (map, cx, cy, r, amp) => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y) / r;
      if (d < 1) map[((cy + y + N) % N) * N + ((cx + x + N) % N)] += amp * (1 - d * d) ** 2;
    }
  };
  const ri = () => Math.floor(rnd() * N);
  for (let i = 0; i < 420; i++) stamp(steel, ri(), ri(), 14 + Math.floor(rnd() * 22), -0.35 * rnd());
  for (let i = 0; i < 90; i++) stamp(grime, ri(), ri(), 20 + Math.floor(rnd() * 70), 0.35 * rnd());
  for (let i = 0; i < 260; i++) { // sword scratches
    let x = rnd() * N, y = rnd() * N; const a = rnd() * Math.PI * 2, len = 12 + rnd() * 90;
    for (let s = 0; s < len; s++) {
      const o = ((Math.floor(y) + N) % N) * N + ((Math.floor(x) + N) % N);
      steel[o] -= 0.18; grime[o] -= 0.25; x += Math.cos(a); y += Math.sin(a);
    }
  }
  const normal = (hgt, k) => {
    const o = Buffer.alloc(N * N * 3);
    const at = (x, y) => hgt[((y + N) % N) * N + ((x + N) % N)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * k, ny = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(nx, ny, 1);
      o.set([127.5 + (nx / l) * 127, 127.5 + (ny / l) * 127, 127.5 + 127 / l], (y * N + x) * 3);
    }
    return sharp(o, { raw: { width: N, height: N, channels: 3 } }).png().toBuffer();
  };
  const arm = (f) => {
    const o = Buffer.alloc(N * N * 3);
    for (let i = 0; i < N * N; i++) o.set(f(i).map((v) => Math.max(0, Math.min(255, v * 255))), i * 3);
    return sharp(o, { raw: { width: N, height: N, channels: 3 } }).png().toBuffer();
  };
  await toKtx2(await normal(mail, 4), `${OUT}/tex/mail_nor.ktx2`, N, 'normal');
  await toKtx2(await arm((i) => [0.25 + mail[i] * 0.75, 0.62 - mail[i] * 0.22, Math.min(1, mail[i] * 1.6)]), `${OUT}/tex/mail_arm.ktx2`, N, 'data');
  await toKtx2(await arm((i) => [1 - Math.max(0, grime[i]) * 0.4, 0.34 + grime[i] * 0.45, 1 - Math.max(0, grime[i]) * 0.35]), `${OUT}/tex/steel_arm.ktx2`, N, 'data');
  await toKtx2(await normal(steel, 1.6), `${OUT}/tex/steel_nor.ktx2`, N, 'normal');
}

/** Self-host the WASM decoders so nothing loads from a third-party CDN. */
async function decoders() {
  const libs = path.join(ROOT, 'node_modules/three/examples/jsm/libs');
  await mkdir(path.join(ROOT, 'public/decoders'), { recursive: true });
  for (const f of ['draco_decoder.wasm', 'draco_wasm_wrapper.js']) await cp(`${libs}/draco/gltf/${f}`, path.join(ROOT, `public/decoders/${f}`));
  for (const f of ['basis_transcoder.wasm', 'basis_transcoder.js']) await cp(`${libs}/basis/${f}`, path.join(ROOT, `public/decoders/${f}`));
}

const jobs = [
  ['decoders', decoders], ['sky', sky], ['armour maps', armourMaps],
  ...Object.entries(TEXTURES).map(([n, c]) => [n, () => textureSet(n, c)]),
  ...Object.entries(MODELS).map(([n, c]) => [n, () => model(n, c)]),
];
await Promise.all(Array.from({ length: ENCODE_JOBS }, async () => {
  for (let j; (j = jobs.shift());) { const t = Date.now(); await j[1](); console.log(`${j[0]} ${((Date.now() - t) / 1000).toFixed(1)}s`); }
}));
