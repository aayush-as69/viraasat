// Unit tests for lib/i18n: fallback chain, pick(), and translation key parity across area files. Owner: J.
// The parity tests are expected to fail while area files are still being filled in; each failure lists
// the exact missing keys so the owning agent can fix them.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importApp } from './core-support.mjs';

const I18N_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'lib', 'i18n');
const { translate, pick, LOCALES, buildDictionaries } = await importApp('lib/i18n/index.js');

const AREA_FILES = readdirSync(I18N_DIR)
  .filter((f) => f.endsWith('.js') && f !== 'index.js')
  .sort();
const AREAS = {};
for (const f of AREA_FILES) AREAS[f.replace(/\.js$/, '')] = (await importApp(`lib/i18n/${f}`)).default;
const DICT = buildDictionaries(Object.values(AREAS));
const REQUIRED = ['hi', 'hi-Latn'];

describe('locale registry', () => {
  test('has English, Hindi, Hinglish and a Marathi pilot', () => {
    assert.deepEqual(
      LOCALES.map((l) => l.code),
      ['en', 'hi', 'hi-Latn', 'mr'],
    );
    assert.equal(LOCALES.find((l) => l.code === 'mr').pilot, true);
  });

  test('every fallback chain ends at English without a cycle', () => {
    for (const loc of LOCALES) {
      const seen = [];
      let code = loc.code;
      while (code) {
        assert.ok(!seen.includes(code), `cycle in fallback chain of ${loc.code}: ${seen.join(' → ')}`);
        seen.push(code);
        code = LOCALES.find((l) => l.code === code)?.fallback ?? null;
      }
      assert.equal(seen.at(-1), 'en', `chain for ${loc.code} is ${seen.join(' → ')}`);
    }
  });

  test('chains are mr → hi → en and hi-Latn → en', () => {
    const fb = Object.fromEntries(LOCALES.map((l) => [l.code, l.fallback]));
    assert.equal(fb.mr, 'hi');
    assert.equal(fb.hi, 'en');
    assert.equal(fb['hi-Latn'], 'en');
    assert.equal(fb.en, null);
  });

  test('translation review is tracked per locale and not claimed as done', () => {
    for (const l of LOCALES) assert.equal(l.translationReview, 'pending', `${l.code} translation review state`);
  });
});

describe('translate()', () => {
  const allKeys = [...new Set(Object.values(DICT).flatMap((d) => Object.keys(d)))];

  test('Marathi falls back to Hindi, then English, for every key', () => {
    for (const k of allKeys) {
      const expected = DICT.mr?.[k] ?? DICT.hi?.[k] ?? DICT.en?.[k] ?? k;
      assert.equal(translate('mr', k), expected, k);
    }
  });

  test('at least one Marathi pilot key really uses the Hindi fallback', () => {
    const viaHindi = Object.keys(DICT.hi).filter((k) => DICT.mr?.[k] === undefined);
    assert.ok(viaHindi.length > 0, 'expected the Marathi pilot to be partial');
    assert.equal(translate('mr', viaHindi[0]), DICT.hi[viaHindi[0]]);
  });

  test('Hinglish and Hindi fall back to English for every key', () => {
    for (const k of allKeys) {
      assert.equal(translate('hi-Latn', k), DICT['hi-Latn']?.[k] ?? DICT.en?.[k] ?? k, k);
      assert.equal(translate('hi', k), DICT.hi?.[k] ?? DICT.en?.[k] ?? k, k);
    }
  });

  test('Hinglish never falls back to Devanagari Hindi', () => {
    for (const k of Object.keys(DICT.hi)) {
      if (DICT['hi-Latn']?.[k] === undefined && DICT.en?.[k] !== undefined) {
        assert.equal(translate('hi-Latn', k), DICT.en[k], k);
      }
    }
  });

  test('a key missing everywhere returns the key itself', () => {
    assert.equal(translate('hi', 'no.such.key'), 'no.such.key');
    assert.equal(translate('mr', 'no.such.key'), 'no.such.key');
  });

  test('an unknown locale is read as English', () => {
    assert.equal(translate('xx', 'nav.home'), DICT.en['nav.home']);
  });

  test('variables are interpolated and unknown placeholders are left visible', () => {
    const k = Object.keys(DICT.en).find((key) => /\{\w+\}/.test(DICT.en[key]));
    if (k) {
      const names = [...DICT.en[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
      const vars = Object.fromEntries(names.map((n) => [n, `<${n}>`]));
      const out = translate('en', k, vars);
      for (const n of names) assert.ok(out.includes(`<${n}>`), `${k} should include ${n}`);
      assert.ok(!/\{\w+\}/.test(out));
      assert.ok(/\{\w+\}/.test(translate('en', k, {})), 'missing variables stay as {name}');
    }
    assert.equal(translate('en', 'no.such {x}', { x: 0 }), 'no.such 0');
  });
});

describe('pick()', () => {
  const obj = { en: 'Savings account', hi: 'बचत खाता', 'hi-Latn': 'Savings khaata' };
  test('returns the exact locale when present', () => {
    assert.equal(pick('hi', obj), 'बचत खाता');
    assert.equal(pick('hi-Latn', obj), 'Savings khaata');
  });
  test('Marathi uses Hindi before English', () => {
    assert.equal(pick('mr', obj), 'बचत खाता');
    assert.equal(pick('mr', { en: 'Only English' }), 'Only English');
  });
  test('Hinglish uses English, not Devanagari, when missing', () => {
    assert.equal(pick('hi-Latn', { en: 'English', hi: 'हिन्दी' }), 'English');
  });
  test('strings pass through and empty values become an empty string', () => {
    assert.equal(pick('hi', 'plain'), 'plain');
    assert.equal(pick('hi', null), '');
    assert.equal(pick('hi', undefined), '');
  });
  test('falls back to any value when neither locale nor English exists', () => {
    assert.equal(pick('hi', { 'hi-Latn': 'Sirf Hinglish' }), 'Sirf Hinglish');
  });
});

// Screens whose strings live in an area file under their own route name.
const EXTRA_PREFIXES = {
  claims: ['product', 'assets', 'fact', 'whatif'],
  documents: ['visit'],
  intake: ['resume'],
  letters: ['reminders'],
};
// Examples that show how to type an amount ("such as 2 lakh") are not cutoffs.
const INPUT_EXAMPLE = /amount_(invalid|help|hint|error)/;

describe('area files: key parity (en → hi, hi-Latn)', () => {
  for (const [area, table] of Object.entries(AREAS)) {
    test(`${area}: every English key exists in hi and hi-Latn`, () => {
      const en = Object.keys(table.en || {});
      const missing = {};
      for (const code of REQUIRED) {
        const have = table[code] || {};
        const gone = en.filter((k) => have[k] === undefined);
        if (gone.length) missing[code] = gone;
      }
      assert.deepEqual(missing, {}, `${area}.js is missing translations: ${JSON.stringify(missing, null, 1)}`);
    });

    test(`${area}: no key exists only in a translation`, () => {
      const en = new Set(Object.keys(table.en || {}));
      const extra = {};
      for (const code of [...REQUIRED, 'mr']) {
        const orphan = Object.keys(table[code] || {}).filter((k) => !en.has(k));
        if (orphan.length) extra[code] = orphan;
      }
      assert.deepEqual(extra, {}, `${area}.js has keys with no English source: ${JSON.stringify(extra)}`);
    });

    test(`${area}: no empty strings and placeholders match English`, () => {
      const problems = [];
      for (const [code, t] of Object.entries(table)) {
        for (const [k, v] of Object.entries(t || {})) {
          if (typeof v !== 'string' || v.trim() === '') problems.push(`${code}:${k} is empty`);
          const src = table.en?.[k];
          if (typeof src === 'string' && typeof v === 'string' && code !== 'en') {
            const a = [...src.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
            const b = [...v.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
            if (a !== b) problems.push(`${code}:${k} placeholders {${b}} differ from en {${a}}`);
          }
        }
      }
      assert.deepEqual(problems, []);
    });

    if (area !== 'core') {
      test(`${area}: keys use the area's own prefixes`, () => {
        const allowed = [area, ...(EXTRA_PREFIXES[area] || [])];
        const bad = Object.values(table)
          .flatMap((t) => Object.keys(t || {}))
          .filter((k) => !allowed.some((p) => k.startsWith(`${p}.`)));
        assert.deepEqual([...new Set(bad)], []);
      });
    }

    test(`${area}: no monetary cutoff or amount is written into a translation`, () => {
      // Amounts and limits come only from the policy engine.
      const money = /(₹|\bRs\.?|\bINR)\s*[\d०-९]|[\d०-९][\d,.]*\s*(lakh|crore|लाख|करोड़)/i;
      const hits = Object.entries(table).flatMap(([code, t]) =>
        Object.entries(t || {})
          .filter(([k, v]) => typeof v === 'string' && money.test(v) && !INPUT_EXAMPLE.test(k))
          .map(([k]) => `${code}:${k}`),
      );
      assert.deepEqual(hits, []);
    });
  }
});

describe('keys do not collide across areas', () => {
  test('an English key is defined in exactly one area file', () => {
    const owner = {};
    const dupes = [];
    for (const [area, table] of Object.entries(AREAS)) {
      for (const k of Object.keys(table.en || {})) {
        if (owner[k]) dupes.push(`${k} (${owner[k]} and ${area})`);
        else owner[k] = area;
      }
    }
    assert.deepEqual(dupes, []);
  });
});
