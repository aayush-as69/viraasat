// Shared setup for core unit tests (owner: J). Registers the hooks above once per test process.
import { register } from 'node:module';

let registered = false;
export function registerAppModules() {
  if (!registered) {
    register('./core-support-hooks.mjs', import.meta.url);
    registered = true;
  }
}

/** Import an app module by its app-relative path, e.g. importApp('lib/i18n/index.js'). */
export async function importApp(rel) {
  registerAppModules();
  return import(`@/${rel}`);
}
