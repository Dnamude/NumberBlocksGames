#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const PBR_OUT_DIR = path.join(ROOT_DIR, 'public', 'textures', 'pbr');
const HDRI_OUT_DIR = path.join(ROOT_DIR, 'public', 'hdri');

const PBR_SPECS = [
  { surface: 'asphalt', candidates: ['asphalt_02', 'asphalt_01'] },
  { surface: 'grass', candidates: ['leafy_grass', 'grass_ground'] },
  { surface: 'rock', candidates: ['cliff_side', 'aerial_rocks_01'] },
  { surface: 'wood', candidates: ['brown_planks_09', 'dark_wooden_planks'] },
  { surface: 'stone', candidates: ['cobblestone_floor_04', 'cobblestone_floor_01'] },
];

const HDRI_SPECS = [
  { theme: 'morning', candidates: ['citrus_orchard_puresky', 'farm_field_puresky'] },
  { theme: 'sunset', candidates: ['belfast_sunset_puresky', 'qwantani_sunset_puresky'] },
  { theme: 'starlight', candidates: ['rogland_clear_night', 'dikhololo_night'] },
];

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'NumberblockRally-AssetFetcher/1.0' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function downloadFile(url, destPath) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'NumberblockRally-AssetFetcher/1.0' },
  });
  if (!res.ok || !res.body) {
    throw new Error(`Download failed (${res.status}) for ${url}`);
  }
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  const tmpPath = `${destPath}.part`;
  const writer = createWriteStream(tmpPath);
  await pipeline(Readable.fromWeb(res.body), writer);
  await fs.rename(tmpPath, destPath);
}

function pickTextureUrl(filesJson, mapKeys) {
  for (const key of mapKeys) {
    const mapEntry = filesJson[key];
    if (!mapEntry) continue;
    const resEntry = mapEntry['1k'] ?? mapEntry['2k'];
    if (!resEntry) continue;
    if (resEntry.jpg?.url) return { url: resEntry.jpg.url, ext: 'jpg' };
    if (resEntry.png?.url) return { url: resEntry.png.url, ext: 'png' };
  }
  return null;
}

async function normalizeTextureJpg(srcPath, destPath) {
  const pyCode = `
import sys
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as im:
    im = im.convert("RGB")
    if im.size != (1024, 1024):
        im = im.resize((1024, 1024), Image.Resampling.LANCZOS)
    im.save(dst, format="JPEG", quality=82, optimize=True, progressive=True)
`;
  await execFileAsync('python3', ['-c', pyCode, srcPath, destPath]);
}

async function downsampleAndClampHdr(srcPath, destPath) {
  const pyCode = `
import sys
import bpy
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1:]
src, dst = argv[0], argv[1]

bpy.ops.wm.read_factory_settings(use_empty=True)
img = bpy.data.images.load(src, check_existing=False)
img.scale(512, 256)
w, h = img.size[0], img.size[1]
buf = np.empty(w * h * 4, dtype=np.float32)
img.pixels.foreach_get(buf)
px = buf.reshape((-1, 4))
rgb = px[:, :3]
lum = 0.2126 * rgb[:, 0] + 0.7152 * rgb[:, 1] + 0.0722 * rgb[:, 2]
max_lum = 14.0
scale = np.where(lum > max_lum, max_lum / np.maximum(lum, 1e-6), 1.0)
rgb *= scale[:, None]
np.clip(rgb, 0.0, max_lum, out=rgb)
px[:, :3] = rgb
img.pixels.foreach_set(buf)
img.file_format = 'HDR'
img.filepath_raw = dst
img.save()
`;
  await execFileAsync('blender', [
    '--background',
    '--python-expr',
    pyCode,
    '--',
    srcPath,
    destPath,
  ]);
}

async function processPbrSurface(spec, tmpDir) {
  let chosenId = null;
  let filesJson = null;
  for (const id of spec.candidates) {
    try {
      const json = await fetchJson(`https://api.polyhaven.com/files/${id}`);
      if (json.Diffuse && json.nor_gl && json.Rough) {
        chosenId = id;
        filesJson = json;
        break;
      }
    } catch {
      // try next candidate
    }
  }
  if (!chosenId || !filesJson) {
    throw new Error(`No valid Poly Haven texture set found for surface "${spec.surface}"`);
  }

  const outDir = path.join(PBR_OUT_DIR, spec.surface);
  await fs.mkdir(outDir, { recursive: true });

  const maps = [
    { outName: 'albedo.jpg', keys: ['Diffuse', 'diff_1k'] },
    { outName: 'normal.jpg', keys: ['nor_gl'] },
    { outName: 'roughness.jpg', keys: ['Rough', 'rough'] },
  ];

  for (const m of maps) {
    const picked = pickTextureUrl(filesJson, m.keys);
    if (!picked) {
      throw new Error(`Missing map ${m.keys.join('/')} for ${chosenId}`);
    }
    const rawPath = path.join(tmpDir, `${spec.surface}_${m.outName}.${picked.ext}`);
    const finalPath = path.join(outDir, m.outName);
    await downloadFile(picked.url, rawPath);
    await normalizeTextureJpg(rawPath, finalPath);
    const stat = await fs.stat(finalPath);
    console.log(`[PBR] ${spec.surface}/${m.outName} <- ${chosenId} (${(stat.size / 1024).toFixed(1)} KB)`);
  }
  return { surface: spec.surface, assetId: chosenId };
}

async function processHdri(spec, tmpDir) {
  let chosenId = null;
  let hdrUrl = null;
  for (const id of spec.candidates) {
    try {
      const json = await fetchJson(`https://api.polyhaven.com/files/${id}`);
      const url = json?.hdri?.['1k']?.hdr?.url ?? json?.hdri?.['2k']?.hdr?.url;
      if (url) {
        chosenId = id;
        hdrUrl = url;
        break;
      }
    } catch {
      // try next candidate
    }
  }
  if (!chosenId || !hdrUrl) {
    throw new Error(`No valid Poly Haven HDRI found for theme "${spec.theme}"`);
  }

  await fs.mkdir(HDRI_OUT_DIR, { recursive: true });
  const rawPath = path.join(tmpDir, `${spec.theme}_raw.hdr`);
  const finalPath = path.join(HDRI_OUT_DIR, `${spec.theme}.hdr`);
  await downloadFile(hdrUrl, rawPath);
  await downsampleAndClampHdr(rawPath, finalPath);
  const stat = await fs.stat(finalPath);
  console.log(`[HDRI] ${spec.theme}.hdr <- ${chosenId} (${(stat.size / 1024).toFixed(1)} KB)`);
  return { theme: spec.theme, assetId: chosenId };
}

async function main() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nbr-polyhaven-'));
  try {
    console.log('Fetching Poly Haven CC0 PBR textures & HDRIs...');
    const pbrResults = [];
    for (const spec of PBR_SPECS) {
      pbrResults.push(await processPbrSurface(spec, tmpDir));
    }
    const hdriResults = [];
    for (const spec of HDRI_SPECS) {
      hdriResults.push(await processHdri(spec, tmpDir));
    }
    console.log('\nDone! Chosen Poly Haven CC0 assets:');
    console.log('PBR:', JSON.stringify(pbrResults));
    console.log('HDRI:', JSON.stringify(hdriResults));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
