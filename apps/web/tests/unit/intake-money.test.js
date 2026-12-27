// Rupee → integer paise parsing for intake answers. Never a float, never an invented number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRupees, amountFact, formatPaise, lakhCrore } from '../../lib/facts-builder.js';

test('plain rupees with Indian and western grouping', () => {
  assert.deepEqual(parseRupees('150000'), { ok: true, paise: 15_000_000, estimate: false });
  assert.equal(parseRupees('1,50,000').paise, 15_000_000);
  assert.equal(parseRupees('150,000').paise, 15_000_000);
  assert.equal(parseRupees('₹ 2,500').paise, 250_000);
  assert.equal(parseRupees('Rs. 999.50').paise, 99_950);
  assert.equal(parseRupees('1200 rupees').paise, 120_000);
});

test('lakh, crore and thousand words in English, Hinglish and Hindi', () => {
  assert.equal(parseRupees('5 lakh').paise, 50_000_000);
  assert.equal(parseRupees('5 lakhs').paise, 50_000_000);
  assert.equal(parseRupees('2.5 lac').paise, 25_000_000);
  assert.equal(parseRupees('1.25 crore').paise, 1_250_000_000);
  assert.equal(parseRupees('3 cr').paise, 3_000_000_000);
  assert.equal(parseRupees('50 hazaar').paise, 5_000_000);
  assert.equal(parseRupees('50k').paise, 5_000_000);
  assert.equal(parseRupees('५ लाख').paise, 50_000_000);
  assert.equal(parseRupees('२ करोड़').paise, 2_000_000_000);
  assert.equal(parseRupees('१०,००० रुपये').paise, 1_000_000);
});

test('estimates are flagged, never rounded', () => {
  const r = parseRupees('lagbhag 3 lakh');
  assert.equal(r.paise, 30_000_000);
  assert.equal(r.estimate, true);
  assert.equal(parseRupees('around 40000').estimate, true);
});

test('comparisons such as "below the limit" never become a number', () => {
  for (const s of ['below the limit', 'under 5 lakh', 'less than 2 lakh', '5 lakh se kam', 'limit tak', 'more than 1 crore', '< 10000']) {
    assert.deepEqual(parseRupees(s), { ok: false, error: 'bound' }, s);
  }
});

test('invalid, empty and sub-paisa inputs are refused', () => {
  assert.equal(parseRupees('').error, 'empty');
  assert.equal(parseRupees('   ').error, 'empty');
  assert.equal(parseRupees(null).error, 'empty');
  assert.equal(parseRupees('some money').error, 'invalid');
  assert.equal(parseRupees('-500').error, 'invalid');
  assert.equal(parseRupees('1.234').error, 'fraction');
  assert.equal(parseRupees('1.2.3').error, 'invalid');
  assert.equal(parseRupees('2.123456 lakh').ok, true); // 2,12,345.60 rupees is a whole number of paise
  assert.equal(parseRupees('2.12345678 lakh').error, 'fraction');
});

test('amountFact: exact, range with open bounds, unsure', () => {
  assert.deepEqual(amountFact({ mode: 'exact', exact: '4 lakh' }).fact, { state: 'present', value: { kind: 'exact', paise: 40_000_000 } });
  assert.deepEqual(amountFact({ mode: 'exact', exact: '4 lakh', estimate: true }).fact.estimate, true);
  assert.deepEqual(amountFact({ mode: 'range', min: '2 lakh', max: '3 lakh' }).fact, {
    state: 'present', value: { kind: 'range', min_paise: 20_000_000, max_paise: 30_000_000 }, estimate: true,
  });
  assert.deepEqual(amountFact({ mode: 'range', min: '', max: '1 lakh' }).fact.value, { kind: 'range', min_paise: null, max_paise: 10_000_000 });
  assert.equal(amountFact({ mode: 'range', min: '5 lakh', max: '1 lakh' }).error, 'order');
  assert.deepEqual(amountFact({ mode: 'range', min: '', max: '' }).fact, { state: 'unknown' });
  assert.deepEqual(amountFact({ mode: 'unsure' }).fact, { state: 'unknown' });
  assert.deepEqual(amountFact(undefined).fact, { state: 'unknown' });
  const bad = amountFact({ mode: 'exact', exact: 'below the limit' });
  assert.deepEqual(bad.fact, { state: 'unknown' });
  assert.equal(bad.error, 'bound');
});

test('formatting keeps Indian grouping and exact paise', () => {
  assert.equal(formatPaise(15_000_000), '₹1,50,000');
  assert.equal(formatPaise(1_234_567_890), '₹1,23,45,678.90');
  assert.equal(formatPaise(99_950), '₹999.50');
  assert.equal(formatPaise(0), '₹0');
  assert.deepEqual(lakhCrore(25_000_000), { n: '2.5', unit: 'lakh' });
  assert.deepEqual(lakhCrore(1_250_000_000), { n: '1.25', unit: 'crore' });
  assert.equal(lakhCrore(5_000_000), null);
  assert.deepEqual(lakhCrore(12_345_600), { n: '~1.23', unit: 'lakh' });
});
