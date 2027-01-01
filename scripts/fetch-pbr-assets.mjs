#!/usr/bin/env node
/**
 * Poly Haven CC0 PBR Texture & HDRI Fetcher for Numberblock Rally!
 *
 * - Downloads PBR texture sets for asphalt, grass, rock, wood, and stone.
 * - Saves normal, roughness, AO, and height maps as lossless 1024x1024 PNG
 *   (avoiding Q82 JPEG blocking artifacts on normal & roughness lighting maps).
 * - Fetches AO and height/displacement maps where available from Poly Haven.
 * - Writes asset IDs, checksums, and CC0-1.0 license metadata into
 *   `public/textures/pbr/manifest.json`.
 *
 * Usage:
 *   node scripts/fetch-pbr-assets.mjs
 *   node scripts/fetch-pbr-assets.mjs --skip-hdri
 *   node scripts/fetch-pbr-assets.mjs --lossless-albedo
 *   node scripts/fetch-pbr-assets.mjs --write-manifest-only
 */

import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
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
const PBR_MANIFEST_PATH = path.join(PBR_OUT_DIR, 'manifest.json');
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
    headers: { 'User-Agent': 'NumberblockRally-AssetFetcher/2.0' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function downloadFile(url, destPath) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'NumberblockRally-AssetFetcher/2.0' },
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

async function sha256File(filePath) {
  const buf = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function pickTextureUrl(filesJson, mapKeys, { preferLossless = true } = {}) {
  for (const key of mapKeys) {
    const mapEntry = filesJson[key];
    if (!mapEntry) continue;
    const resEntry = mapEntry['1k'] ?? mapEntry['2k'];
    if (!resEntry) continue;
    if (preferLossless) {
      if (resEntry.png?.url) return { url: resEntry.png.url, ext: 'png', sourceKey: key };
      if (resEntry.exr?.url && resEntry.jpg?.url) return { url: resEntry.jpg.url, ext: 'jpg', sourceKey: key };
      if (resEntry.jpg?.url) return { url: resEntry.jpg.url, ext: 'jpg', sourceKey: key };
    } else {
      if (resEntry.jpg?.url) return { url: resEntry.jpg.url, ext: 'jpg', sourceKey: key };
      if (resEntry.png?.url) return { url: resEntry.png.url, ext: 'png', sourceKey: key };
    }
  }
  return null;
}

/**
 * Normalizes a downloaded map to 1024x1024:
 * - format === 'png': lossless PNG (`RGB` for albedo/normal, 8-bit `L` for scalar roughness/AO/height)
 * - format === 'jpg': high-quality 4:4:4 progressive JPEG (Q92, used for albedo only)
 */
async function normalizeTexture(srcPath, destPath, { format = 'png', mode = 'RGB', size = 1024 } = {}) {
  const pyCode = `
import sys
from PIL import Image
src, dst, fmt, mode, sz = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5])
with Image.open(src) as im:
    im = im.convert(mode)
    if im.size != (sz, sz):
        im = im.resize((sz, sz), Image.Resampling.LANCZOS)
    if fmt == "png":
        im.save(dst, format="PNG", optimize=True)
    else:
        im.save(dst, format="JPEG", quality=92, subsampling=0, optimize=True, progressive=True)
`;
  await execFileAsync('python3', ['-c', pyCode, srcPath, destPath, format, mode, String(size)]);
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

async function processPbrSurface(spec, tmpDir, { losslessAlbedo = false } = {}) {
  let chosenId = null;
  let filesJson = null;
  for (const id of spec.candidates) {
    try {
      const json = await fetchJson(`https://api.polyhaven.com/files/${id}`);
      if ((json.Diffuse || json.diff_1k) && json.nor_gl && (json.Rough || json.rough)) {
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
    {
      kind: 'albedo',
      outName: losslessAlbedo ? 'albedo.png' : 'albedo.jpg',
      format: losslessAlbedo ? 'png' : 'jpg',
      mode: 'RGB',
      preferLossless: losslessAlbedo,
      optional: false,
      keys: ['Diffuse', 'diff_1k'],
    },
    {
      kind: 'normal',
      outName: 'normal.png',
      format: 'png',
      mode: 'RGB',
      preferLossless: true,
      optional: false,
      keys: ['nor_gl'],
    },
    {
      kind: 'roughness',
      outName: 'roughness.png',
      format: 'png',
      mode: 'L',
      preferLossless: true,
      optional: false,
      keys: ['Rough', 'rough'],
    },
    {
      kind: 'ao',
      outName: 'ao.png',
      format: 'png',
      mode: 'L',
      preferLossless: true,
      optional: true,
      keys: ['AO', 'ao', 'ambient_occlusion'],
    },
    {
      kind: 'height',
      outName: 'height.png',
      format: 'png',
      mode: 'L',
      preferLossless: true,
      optional: true,
      keys: ['Displacement', 'disp', 'Bump', 'bump'],
    },
  ];

  const mapRecords = {};
  for (const m of maps) {
    const picked = pickTextureUrl(filesJson, m.keys, { preferLossless: m.preferLossless });
    if (!picked) {
      if (m.optional) {
        console.log(`[PBR] ${spec.surface}/${m.outName} <- unavailable on ${chosenId} (optional, skipped)`);
        continue;
      }
      throw new Error(`Missing required map ${m.keys.join('/')} for ${chosenId}`);
    }
    const rawPath = path.join(tmpDir, `${spec.surface}_${m.kind}.${picked.ext}`);
    const finalPath = path.join(outDir, m.outName);
    await downloadFile(picked.url, rawPath);
    await normalizeTexture(rawPath, finalPath, { format: m.format, mode: m.mode, size: 1024 });
    const stat = await fs.stat(finalPath);
    const sha256 = await sha256File(finalPath);
    mapRecords[m.kind] = {
      file: `${spec.surface}/${m.outName}`,
      format: m.format,
      colorSpace: m.kind === 'albedo' ? 'sRGB' : 'linear',
      sourceKey: picked.sourceKey,
      bytes: stat.size,
      sha256,
    };
    console.log(
      `[PBR] ${spec.surface}/${m.outName} <- ${chosenId} (${m.format.toUpperCase()}, ${(stat.size / 1024).toFixed(1)} KB)`
    );
  }

  return {
    surface: spec.surface,
    assetId: chosenId,
    source: 'Poly Haven',
    sourceUrl: `https://polyhaven.com/a/${chosenId}`,
    license: 'CC0-1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    resolution: 1024,
    maps: mapRecords,
  };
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
  const sha256 = await sha256File(finalPath);
  console.log(`[HDRI] ${spec.theme}.hdr <- ${chosenId} (${(stat.size / 1024).toFixed(1)} KB)`);
  return {
    theme: spec.theme,
    assetId: chosenId,
    file: `public/hdri/${spec.theme}.hdr`,
    source: 'Poly Haven',
    sourceUrl: `https://polyhaven.com/a/${chosenId}`,
    license: 'CC0-1.0',
    bytes: stat.size,
    sha256,
  };
}

async function buildManifestFromLocalDisk() {
  const surfaces = [];
  for (const spec of PBR_SPECS) {
    const assetId = spec.candidates[0];
    const dir = path.join(PBR_OUT_DIR, spec.surface);
    const mapRecords = {};
    for (const kind of ['albedo', 'normal', 'roughness', 'ao', 'height']) {
      for (const ext of ['png', 'jpg']) {
        const candidate = path.join(dir, `${kind}.${ext}`);
        try {
          const stat = await fs.stat(candidate);
          if (stat.isFile()) {
            mapRecords[kind] = {
              file: `${spec.surface}/${kind}.${ext}`,
              format: ext,
              colorSpace: kind === 'albedo' ? 'sRGB' : 'linear',
              bytes: stat.size,
              sha256: await sha256File(candidate),
            };
            break;
          }
        } catch {
          // continue
        }
      }
    }
    surfaces.push({
      surface: spec.surface,
      assetId,
      source: 'Poly Haven',
      sourceUrl: `https://polyhaven.com/a/${assetId}`,
      license: 'CC0-1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      resolution: 1024,
      maps: mapRecords,
    });
  }

  const hdris = [];
  for (const spec of HDRI_SPECS) {
    const assetId = spec.candidates[0];
    const filePath = path.join(HDRI_OUT_DIR, `${spec.theme}.hdr`);
    let bytes = 0;
    let sha256 = null;
    try {
      const stat = await fs.stat(filePath);
      bytes = stat.size;
      sha256 = await sha256File(filePath);
    } catch {
      // optional on disk
    }
    hdris.push({
      theme: spec.theme,
      assetId,
      file: `public/hdri/${spec.theme}.hdr`,
      source: 'Poly Haven',
      sourceUrl: `https://polyhaven.com/a/${assetId}`,
      license: 'CC0-1.0',
      bytes,
      sha256,
    });
  }
  return { surfaces, hdris };
}

async function writePbrManifest(surfaces, hdris) {
  await fs.mkdir(PBR_OUT_DIR, { recursive: true });
  const manifest = {
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    license: 'CC0-1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    provider: 'Poly Haven (https://polyhaven.com)',
    notes: 'Normal, roughness, AO, and height maps are stored as lossless PNG to eliminate JPEG block artifacts in PBR lighting.',
    surfaces,
    hdris,
  };
  await fs.writeFile(PBR_MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`[PBR] Wrote metadata & CC0 license manifest -> ${path.relative(ROOT_DIR, PBR_MANIFEST_PATH)}`);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const skipHdri = args.has('--skip-hdri');
  const losslessAlbedo = args.has('--lossless-albedo');
  const writeManifestOnly = args.has('--write-manifest-only');

  if (writeManifestOnly) {
    const { surfaces, hdris } = await buildManifestFromLocalDisk();
    await writePbrManifest(surfaces, hdris);
    return;
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nbr-polyhaven-'));
  try {
    console.log('Fetching Poly Haven CC0 PBR textures (lossless PNG for normal/roughness/AO/height) & HDRIs...');
    const pbrResults = [];
    for (const spec of PBR_SPECS) {
      pbrResults.push(await processPbrSurface(spec, tmpDir, { losslessAlbedo }));
    }
    const hdriResults = [];
    if (!skipHdri) {
      for (const spec of HDRI_SPECS) {
        hdriResults.push(await processHdri(spec, tmpDir));
      }
    }
    await writePbrManifest(pbrResults, hdriResults);
    console.log('\nDone! Chosen Poly Haven CC0 assets:');
    console.log('PBR:', JSON.stringify(pbrResults.map((r) => ({ surface: r.surface, assetId: r.assetId, maps: Object.keys(r.maps) }))));
    if (!skipHdri) {
      console.log('HDRI:', JSON.stringify(hdriResults.map((r) => ({ theme: r.theme, assetId: r.assetId }))));
    }
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
