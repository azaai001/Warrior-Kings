/** Shared by the asset scripts: Poly Haven downloads and KTX2 encoding. */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const run = promisify(execFile);
const KTX = process.env.KTX_BIN ?? 'ktx';
const HEADERS = { 'User-Agent': 'asset-fetch-script/1.0' };

export const api = async (id) => {
  const r = await fetch(`https://api.polyhaven.com/files/${id}`, { headers: HEADERS });
  if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`);
  return r.json();
};

export async function download(url, file) {
  if (existsSync(file)) return file;
  await mkdir(path.dirname(file), { recursive: true });
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  await writeFile(`${file}.part`, Buffer.from(await r.arrayBuffer()));
  await rename(`${file}.part`, file);
  return file;
}

/** Colour and ARM use ETC1S (tiny); normals use UASTC (no block artefacts on speculars). */
export async function toKtx2(input, output, size, kind) {
  const png = `${output}.tmp.png`;
  await mkdir(path.dirname(output), { recursive: true });
  await sharp(input).resize(size, size, { fit: 'fill' }).removeAlpha().toColourspace('srgb').png().toFile(png);
  const color = kind === 'color';
  const args = ['create', '--format', color ? 'R8G8B8_SRGB' : 'R8G8B8_UNORM', '--assign-tf', color ? 'srgb' : 'linear', '--generate-mipmap'];
  if (kind === 'normal') args.push('--encode', 'uastc', '--uastc-quality', '1', '--uastc-rdo', '--uastc-rdo-l', '1.5', '--zstd', '18');
  else args.push('--encode', 'basis-lz', '--clevel', '1', '--qlevel', color ? '190' : '150');
  await run(KTX, [...args, '--threads', '1', png, output]);
  await rm(png);
}

/** Download a Poly Haven glTF with its textures and return the local .gltf path. */
export async function fetchModel(id, cache, res = '1k') {
  const { url, include } = (await api(id)).gltf[res].gltf;
  const dir = path.resolve(cache, res === '1k' ? id : `${id}_${res}`);
  await Promise.all(Object.entries(include).map(([rel, f]) => {
    const file = path.resolve(dir, rel);
    if (!file.startsWith(dir + path.sep)) throw new Error(`unsafe path ${rel}`);
    return download(f.url, file);
  }));
  return download(url, `${dir}/${id}.gltf`);
}
