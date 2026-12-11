import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const GODOT_ASSETS_DIR = path.join(ROOT_DIR, 'godot-ultra', 'assets');

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function copyFilteredFiles(srcDir, destDir, predicate) {
  if (!fs.existsSync(srcDir)) {
    console.warn(`[sync-godot-assets] Missing source directory: ${srcDir}`);
    return 0;
  }
  ensureDir(destDir);
  let count = 0;
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copyFilteredFiles(srcPath, destPath, predicate);
    } else if (entry.isFile() && (!predicate || predicate(entry.name))) {
      fs.copyFileSync(srcPath, destPath);
      count++;
    }
  }
  return count;
}

async function syncModelsDequantized(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) {
    console.warn(`[sync-godot-assets] Missing source directory: ${srcDir}`);
    return 0;
  }
  ensureDir(destDir);

  let io = null;
  let dequantizeFn = null;
  try {
    const [{ NodeIO }, { ALL_EXTENSIONS }, { dequantize }, meshoptMod] = await Promise.all([
      import('@gltf-transform/core'),
      import('@gltf-transform/extensions'),
      import('@gltf-transform/functions'),
      import('meshoptimizer'),
    ]);
    const MeshoptDecoder = meshoptMod.MeshoptDecoder;
    await MeshoptDecoder.ready;
    io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    dequantizeFn = dequantize;
  } catch (err) {
    console.warn('[sync-godot-assets] @gltf-transform / meshoptimizer unavailable; falling back to direct GLB copy.', err?.message || err);
  }

  let count = 0;
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.glb')) continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (io && dequantizeFn) {
      const doc = await io.read(srcPath);
      for (const ext of doc.getRoot().listExtensionsUsed()) {
        if (ext.extensionName === 'EXT_meshopt_compression') {
          ext.dispose();
        }
      }
      await doc.transform(dequantizeFn());
      await io.write(destPath, doc);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
    count++;
  }
  return count;
}

async function main() {
  ensureDir(GODOT_ASSETS_DIR);

  const modelsCount = await syncModelsDequantized(
    path.join(PUBLIC_DIR, 'models'),
    path.join(GODOT_ASSETS_DIR, 'models')
  );

  const pbrCount = copyFilteredFiles(
    path.join(PUBLIC_DIR, 'textures', 'pbr'),
    path.join(GODOT_ASSETS_DIR, 'textures', 'pbr'),
    (name) => name.toLowerCase().endsWith('.jpg') || name.toLowerCase().endsWith('.jpeg')
  );

  const hdriCount = copyFilteredFiles(
    path.join(PUBLIC_DIR, 'hdri'),
    path.join(GODOT_ASSETS_DIR, 'hdri'),
    (name) => name.toLowerCase().endsWith('.hdr')
  );

  const voicesCount = copyFilteredFiles(
    path.join(PUBLIC_DIR, 'audio', 'voices'),
    path.join(GODOT_ASSETS_DIR, 'voices'),
    () => true
  );

  console.log(
    `[sync-godot-assets] Synced assets (GLBs dequantized for Godot 4.7) -> models: ${modelsCount}, pbr: ${pbrCount}, hdri: ${hdriCount}, voices: ${voicesCount}`
  );
}

main();
