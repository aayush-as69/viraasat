// Node module hooks used only by the core unit tests (owner: J).
// They let `node --test` import the real app modules without a bundler:
//  - "@/x" resolves to the web app root, and extensionless relative imports try ".js" then "/index.js";
//  - files under lib/, components/ and app/ are passed through Next's bundled SWC so JSX compiles.
import { createRequire } from 'node:module';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
let swc;

function candidates(abs) {
  return [abs, `${abs}.js`, `${abs}.mjs`, path.join(abs, 'index.js')];
}

export async function resolve(specifier, context, next) {
  let abs = null;
  if (specifier.startsWith('@/')) abs = path.join(WEB, specifier.slice(2));
  else if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
    abs = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
  }
  if (abs) {
    for (const c of candidates(abs)) {
      if (existsSync(c) && statSync(c).isFile()) return next(pathToFileURL(c).href, context);
    }
  }
  return next(specifier, context);
}

export async function load(url, context, next) {
  const result = await next(url, context);
  if (!url.startsWith('file:') || !url.endsWith('.js')) return result;
  const file = fileURLToPath(url);
  const rel = path.relative(WEB, file);
  if (rel.startsWith('..') || rel.startsWith('node_modules') || rel.startsWith('tests')) return result;
  if (!swc) {
    swc = require(path.join(WEB, 'node_modules/next/dist/build/swc'));
    await swc.loadBindings?.();
  }
  const source = String(result.source ?? '');
  const out = await swc.transform(source, {
    filename: file,
    jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2022', transform: { react: { runtime: 'automatic' } } },
    module: { type: 'es6' },
    sourceMaps: false,
  });
  return { format: 'module', source: out.code, shortCircuit: true };
}
