/**
 * Lightweight Node 22 TypeScript loader hook for `node:test` suites.
 * Uses `module.registerHooks` + `typescript.transpileModule` so tests can
 * directly import real `src/**\/*.ts` modules that use bundler-style
 * extensionless relative imports without modifying any runtime source files.
 */
import fs from 'node:fs';
import module from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

let registered = false;

export function registerTsLoader() {
  if (registered) return;
  registered = true;

  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        (specifier.startsWith('./') || specifier.startsWith('../')) &&
        context.parentURL &&
        context.parentURL.startsWith('file:')
      ) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const base = path.resolve(parentDir, specifier);

        const candidates = [
          base,
          `${base}.ts`,
          `${base}.tsx`,
          `${base}.mts`,
          `${base}.mjs`,
          `${base}.js`,
          path.join(base, 'index.ts'),
          path.join(base, 'index.js'),
        ];

        for (const candidate of candidates) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return {
              url: pathToFileURL(candidate).href,
              shortCircuit: true,
            };
          }
        }
      }
      return nextResolve(specifier, context);
    },

    load(url, context, nextLoad) {
      if (url.startsWith('file:') && /\.(ts|tsx|mts)$/i.test(url)) {
        const filePath = fileURLToPath(url);
        const rawSource = fs.readFileSync(filePath, 'utf8');
        const transpiled = ts.transpileModule(rawSource, {
          fileName: filePath,
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            moduleResolution: ts.ModuleResolutionKind.Bundler,
            esModuleInterop: true,
            resolveJsonModule: true,
            verbatimModuleSyntax: false,
          },
        });
        return {
          format: 'module',
          source: transpiled.outputText,
          shortCircuit: true,
        };
      }
      return nextLoad(url, context);
    },
  });
}

registerTsLoader();
