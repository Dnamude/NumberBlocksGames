#!/usr/bin/env node
/**
 * Strict Godot 4 Ultra Asset Sync & Import Sidecar Generator
 *
 * - Dequantizes & strips EXT_meshopt_compression from public/models/*.glb into godot-ultra/assets/models/
 *   (FAILS HARD if @gltf-transform or meshoptimizer is unavailable — never silently copies compressed GLBs).
 * - Syncs PBR textures (.jpg, .jpeg, .png, manifest.json) into godot-ultra/assets/textures/pbr/
 *   and writes explicit Godot 4 `.import` sidecars with:
 *     compress/mode=2 (VRAM compressed), mipmaps/generate=true,
 *     compress/normal_map=1 for normal.*, detect_3d/compress_to=0.
 * - Intentionally skips public/hdri/*.hdr (Godot renders procedural skies via sky_pixar_numberland.gdshader).
 * - Syncs public/audio/voices/* into godot-ultra/assets/voices/.
 * - Prunes stale files & orphaned sidecars in godot-ultra/assets/ that no longer exist in public/.
 * - Supports `--verify` mode for CI gates.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const GODOT_DIR = path.join(ROOT_DIR, 'godot-ultra');
const GODOT_ASSETS_DIR = path.join(GODOT_DIR, 'assets');

const PBR_TEXTURE_EXTS = new Set(['.jpg', '.jpeg', '.png']);
const PBR_ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.json']);

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function isTextureFile(filename) {
  return PBR_TEXTURE_EXTS.has(path.extname(filename).toLowerCase());
}

function isNormalMapFilename(filename) {
  const base = path.basename(filename, path.extname(filename)).toLowerCase();
  return base === 'normal' || base.endsWith('_normal') || base.endsWith('-normal');
}

function toResPath(absPath) {
  const rel = path.relative(GODOT_DIR, absPath).split(path.sep).join('/');
  return `res://${rel}`;
}

/**
 * Generates a deterministic Godot 4 CompressedTexture2D `.import` sidecar so
 * headless `godot4 --import` never falls back to uncompressed / no-mipmap defaults.
 */
function buildTextureImportSidecar(destTexturePath) {
  const filename = path.basename(destTexturePath);
  const isNormal = isNormalMapFilename(filename);
  const sourceResPath = toResPath(destTexturePath);
  const normalMapMode = isNormal ? 1 : 2; // 1 = Enable, 2 = Disabled

  return `[remap]

importer="texture"
type="CompressedTexture2D"

[deps]

source_file="${sourceResPath}"

[params]

compress/mode=2
compress/high_quality=false
compress/lossy_quality=0.7
compress/uastc_level=0
compress/rdo_quality_loss=0.0
compress/hdr_compression=1
compress/normal_map=${normalMapMode}
compress/channel_pack=0
mipmaps/generate=true
mipmaps/limit=-1
roughness/mode=0
roughness/src_normal=""
process/fix_alpha_border=false
process/premult_alpha=false
process/normal_map_invert_y=false
process/hdr_as_srgb=false
process/hdr_clamp_exposure=false
process/size_limit=0
detect_3d/compress_to=0
`;
}

async function loadGltfTransformPipeline() {
  try {
    const [{ NodeIO }, { ALL_EXTENSIONS }, { dequantize }, meshoptMod] = await Promise.all([
      import('@gltf-transform/core'),
      import('@gltf-transform/extensions'),
      import('@gltf-transform/functions'),
      import('meshoptimizer'),
    ]);
    const MeshoptDecoder = meshoptMod.MeshoptDecoder;
    if (!MeshoptDecoder) {
      throw new Error('meshoptimizer module did not export MeshoptDecoder');
    }
    await MeshoptDecoder.ready;
    const io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    return { io, dequantize };
  } catch (err) {
    throw new Error(
      `[sync-godot-assets] FATAL: @gltf-transform / meshoptimizer is required to dequantize GLBs for Godot 4 (refusing to copy meshopt-compressed GLBs). Run "npm ci" first. Underlying error: ${err?.message || err}`
    );
  }
}

function collectFilesRecursive(rootDir) {
  if (!fs.existsSync(rootDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function removeEmptyDirs(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      removeEmptyDirs(path.join(dirPath, entry.name));
    }
  }
  if (dirPath !== GODOT_ASSETS_DIR && fs.readdirSync(dirPath).length === 0) {
    fs.rmdirSync(dirPath);
  }
}

function pruneStaleFiles(destRoot, expectedAbsFiles) {
  if (!fs.existsSync(destRoot)) return 0;
  let pruned = 0;
  for (const absPath of collectFilesRecursive(destRoot)) {
    if (!expectedAbsFiles.has(absPath)) {
      fs.unlinkSync(absPath);
      pruned++;
    }
  }
  removeEmptyDirs(destRoot);
  return pruned;
}

function copyFilteredFiles(srcDir, destDir, predicate, expectedFiles, onFileCopied) {
  if (!fs.existsSync(srcDir)) {
    throw new Error(`[sync-godot-assets] Missing required source directory: ${srcDir}`);
  }
  ensureDir(destDir);
  let count = 0;
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copyFilteredFiles(srcPath, destPath, predicate, expectedFiles, onFileCopied);
    } else if (entry.isFile() && (!predicate || predicate(entry.name))) {
      fs.copyFileSync(srcPath, destPath);
      expectedFiles.add(destPath);
      if (onFileCopied) {
        onFileCopied(destPath);
      }
      count++;
    }
  }
  return count;
}

async function syncModelsDequantized(srcDir, destDir, expectedFiles) {
  if (!fs.existsSync(srcDir)) {
    throw new Error(`[sync-godot-assets] Missing required models directory: ${srcDir}`);
  }
  ensureDir(destDir);

  const { io, dequantize } = await loadGltfTransformPipeline();

  let count = 0;
  const entries = fs.readdirSync(srcDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.glb')) continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    const doc = await io.read(srcPath);
    for (const ext of doc.getRoot().listExtensionsUsed()) {
      if (ext.extensionName === 'EXT_meshopt_compression') {
        ext.dispose();
      }
    }
    await doc.transform(dequantize());
    for (const ext of doc.getRoot().listExtensionsUsed()) {
      if (
        ext.extensionName === 'EXT_meshopt_compression' ||
        ext.extensionName === 'KHR_mesh_quantization'
      ) {
        ext.dispose();
      }
    }
    await io.write(destPath, doc);
    expectedFiles.add(destPath);
    count++;
  }
  if (count === 0) {
    throw new Error(`[sync-godot-assets] No .glb files found in ${srcDir}`);
  }
  return count;
}

function verifySidecarContent(importPath, texturePath, errors) {
  if (!fs.existsSync(importPath)) {
    errors.push(`Missing .import sidecar for 3D PBR texture: ${path.relative(ROOT_DIR, texturePath)}`);
    return;
  }
  const text = fs.readFileSync(importPath, 'utf8');
  const requiredLines = [
    'compress/mode=2',
    'mipmaps/generate=true',
    'detect_3d/compress_to=0',
  ];
  if (isNormalMapFilename(path.basename(texturePath))) {
    requiredLines.push('compress/normal_map=1');
  }
  for (const line of requiredLines) {
    if (!text.includes(line)) {
      errors.push(
        `Invalid .import sidecar (${path.relative(ROOT_DIR, importPath)}): missing required "${line}"`
      );
    }
  }
  if (text.includes('mipmaps/generate=false')) {
    errors.push(`Invalid .import sidecar (${path.relative(ROOT_DIR, importPath)}): mipmaps disabled`);
  }
}

async function verifySyncedAssets() {
  const errors = [];

  if (!fs.existsSync(GODOT_ASSETS_DIR)) {
    errors.push(`Synced assets directory missing: ${path.relative(ROOT_DIR, GODOT_ASSETS_DIR)}`);
  }

  // 1. Verify no unused HDRIs exist in godot-ultra/assets/hdri
  const hdriDestDir = path.join(GODOT_ASSETS_DIR, 'hdri');
  if (fs.existsSync(hdriDestDir)) {
    const leftoverHdrs = collectFilesRecursive(hdriDestDir);
    if (leftoverHdrs.length > 0) {
      errors.push(
        `Unused HDRI files found in godot-ultra/assets/hdri/ (${leftoverHdrs.length}); Godot uses procedural sky shader`
      );
    }
  }

  // 2. Verify all GLBs exist and are free of EXT_meshopt_compression
  const publicModelsDir = path.join(PUBLIC_DIR, 'models');
  const godotModelsDir = path.join(GODOT_ASSETS_DIR, 'models');
  const { io } = await loadGltfTransformPipeline();
  const expectedGlbs = fs
    .readdirSync(publicModelsDir)
    .filter((f) => f.toLowerCase().endsWith('.glb'))
    .sort();

  for (const glb of expectedGlbs) {
    const destPath = path.join(godotModelsDir, glb);
    if (!fs.existsSync(destPath)) {
      errors.push(`Missing synced GLB: godot-ultra/assets/models/${glb}`);
      continue;
    }
    const doc = await io.read(destPath);
    const usedExts = doc.getRoot().listExtensionsUsed().map((e) => e.extensionName);
    if (usedExts.includes('EXT_meshopt_compression')) {
      errors.push(`Synced GLB still uses EXT_meshopt_compression: ${glb}`);
    }
  }

  // 3. Verify all PBR textures and their `.import` sidecars
  const publicPbrDir = path.join(PUBLIC_DIR, 'textures', 'pbr');
  const godotPbrDir = path.join(GODOT_ASSETS_DIR, 'textures', 'pbr');
  const publicPbrFiles = collectFilesRecursive(publicPbrDir).filter((f) =>
    PBR_ALLOWED_EXTS.has(path.extname(f).toLowerCase())
  );

  let verifiedTextures = 0;
  for (const srcFile of publicPbrFiles) {
    const rel = path.relative(publicPbrDir, srcFile);
    const destFile = path.join(godotPbrDir, rel);
    if (!fs.existsSync(destFile)) {
      errors.push(`Missing synced PBR file: godot-ultra/assets/textures/pbr/${rel}`);
      continue;
    }
    if (isTextureFile(destFile)) {
      verifySidecarContent(`${destFile}.import`, destFile, errors);
      verifiedTextures++;
    }
  }
  if (verifiedTextures === 0) {
    errors.push('No 3D PBR textures verified in godot-ultra/assets/textures/pbr/');
  }

  // 4. Verify all voice files synced
  const publicVoicesDir = path.join(PUBLIC_DIR, 'audio', 'voices');
  const godotVoicesDir = path.join(GODOT_ASSETS_DIR, 'voices');
  for (const srcVoice of collectFilesRecursive(publicVoicesDir)) {
    const rel = path.relative(publicVoicesDir, srcVoice);
    const destVoice = path.join(godotVoicesDir, rel);
    if (!fs.existsSync(destVoice)) {
      errors.push(`Missing synced voice asset: godot-ultra/assets/voices/${rel}`);
    }
  }

  // 5. Verify shared canonical tuning JSON synced for GameData.gd
  const sharedTuningSrc = path.join(ROOT_DIR, 'shared', 'data', 'tuning.json');
  const sharedTuningDest = path.join(GODOT_ASSETS_DIR, 'shared', 'tuning.json');
  if (fs.existsSync(sharedTuningSrc) && !fs.existsSync(sharedTuningDest)) {
    errors.push('Missing synced shared tuning: godot-ultra/assets/shared/tuning.json');
  }

  if (errors.length > 0) {
    console.error(`[sync-godot-assets --verify] FAILED with ${errors.length} error(s):`);
    for (const e of errors) {
      console.error(`  - ${e}`);
    }
    process.exit(1);
  }

  console.log(
    `[sync-godot-assets --verify] OK — models=${expectedGlbs.length} (dequantized), pbrTextures=${verifiedTextures} (VRAM compressed + mipmaps + normal flags verified), unused HDRIs=0`
  );
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has('--help') || args.has('-h')) {
    console.log(`Usage: node scripts/sync-godot-assets.mjs [--verify]`);
    return;
  }

  if (args.has('--verify')) {
    await verifySyncedAssets();
    return;
  }

  ensureDir(GODOT_ASSETS_DIR);
  const expectedFiles = new Set();

  const modelsCount = await syncModelsDequantized(
    path.join(PUBLIC_DIR, 'models'),
    path.join(GODOT_ASSETS_DIR, 'models'),
    expectedFiles
  );

  let sidecarCount = 0;
  const pbrCount = copyFilteredFiles(
    path.join(PUBLIC_DIR, 'textures', 'pbr'),
    path.join(GODOT_ASSETS_DIR, 'textures', 'pbr'),
    (name) => PBR_ALLOWED_EXTS.has(path.extname(name).toLowerCase()),
    expectedFiles,
    (destPath) => {
      if (isTextureFile(destPath)) {
        const importPath = `${destPath}.import`;
        fs.writeFileSync(importPath, buildTextureImportSidecar(destPath), 'utf8');
        expectedFiles.add(importPath);
        sidecarCount++;
      }
    }
  );

  // Skip unused .hdr files (Godot uses procedural sky_pixar_numberland.gdshader)
  console.log(
    '[sync-godot-assets] Skipping public/hdri/*.hdr (Godot Ultra uses procedural sky_pixar_numberland.gdshader; HDRIs are unused in Godot).'
  );

  const voicesCount = copyFilteredFiles(
    path.join(PUBLIC_DIR, 'audio', 'voices'),
    path.join(GODOT_ASSETS_DIR, 'voices'),
    () => true,
    expectedFiles
  );

  // Sync canonical shared/data/tuning.json into godot-ultra/assets/shared/tuning.json for GameData.gd
  let sharedCount = 0;
  const sharedTuningSrc = path.join(ROOT_DIR, 'shared', 'data', 'tuning.json');
  if (fs.existsSync(sharedTuningSrc)) {
    const sharedDestDir = path.join(GODOT_ASSETS_DIR, 'shared');
    ensureDir(sharedDestDir);
    const sharedTuningDest = path.join(sharedDestDir, 'tuning.json');
    fs.copyFileSync(sharedTuningSrc, sharedTuningDest);
    expectedFiles.add(sharedTuningDest);
    sharedCount = 1;
  }

  // Prune stale files, old hdri payloads, and orphaned .import sidecars
  const prunedCount = pruneStaleFiles(GODOT_ASSETS_DIR, expectedFiles);

  console.log(
    `[sync-godot-assets] Synced assets for Godot 4.7 -> models: ${modelsCount}, pbr: ${pbrCount} (+${sidecarCount} .import sidecars), hdri: 0 (skipped), voices: ${voicesCount}, shared: ${sharedCount}, pruned: ${prunedCount}`
  );
}

main().catch((err) => {
  console.error('[sync-godot-assets] Fatal error:', err);
  process.exit(1);
});
