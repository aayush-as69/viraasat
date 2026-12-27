// eslint-config-next 15 ships the older config format, so it is loaded through FlatCompat.
import { FlatCompat } from '@eslint/eslintrc';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const compat = new FlatCompat({ baseDirectory: path.dirname(fileURLToPath(import.meta.url)) });

const config = [
  { ignores: ['.next/**', 'node_modules/**', 'test-results/**', 'playwright-report/**', 'public/sw.js'] },
  ...compat.extends('next/core-web-vitals'),
];

export default config;
