// Money, number and date formatting for Indian readers. Pure functions, unit-tested in tests/unit/format.test.js.
// Amounts are integer paise from the policy engine. Nothing here rounds a figure silently or invents one:
// an approximation is always labelled "about", and anything that is not an integer stays unknown.
import claims from './i18n/claims.js';

const DEVA = '०१२३४५६७८९';
const LAKH_PAISE = 100000n * 100n;
const CRORE_PAISE = 10000000n * 100n;

function word(locale, key) {
  const k = `claims.money.${key}`;
  return claims[locale]?.[k] ?? claims.en[k];
}

/** Latin digits to Devanagari digits. Other characters pass through. */
export function toDevanagariDigits(s) {
  return String(s).replace(/[0-9]/g, (d) => DEVA[Number(d)]);
}

/** Devanagari digits to Latin digits. */
export function fromDevanagariDigits(s) {
  return String(s).replace(/[०-९]/g, (d) => String(DEVA.indexOf(d)));
}

// Devanagari digits only on request ({digits: 'deva'}); Latin digits are the default in every locale.
function wantsDevanagari(_locale, opts) {
  return opts?.digits === 'deva';
}

/** Indian digit grouping for a non-negative integer string: 1234567 -> 12,34,567. */
export function groupIndian(intStr) {
  const s = String(intStr).replace(/^0+(?=\d)/, '');
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3);
  return rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
}

function toBig(paise) {
  if (typeof paise === 'bigint') return paise;
  if (typeof paise === 'number' && Number.isInteger(paise)) return BigInt(paise);
  if (typeof paise === 'string' && /^\d+$/.test(paise)) return BigInt(paise);
  return null;
}

/**
 * Format integer paise as rupees with Indian grouping: 123456789 -> "₹12,34,567.89".
 * Whole rupees drop ".00". Returns null for anything that is not a non-negative integer.
 */
export function formatPaise(paise, locale = 'en', opts = {}) {
  const p = toBig(paise);
  if (p === null || p < 0n) return null;
  const rupees = p / 100n;
  const rem = p % 100n;
  let out = '₹' + groupIndian(rupees.toString()) + (rem === 0n ? '' : '.' + rem.toString().padStart(2, '0'));
  if (wantsDevanagari(locale, opts)) out = toDevanagariDigits(out);
  return out;
}

function trimDecimal(intPart, fracBig, fracDigits) {
  let frac = fracBig.toString().padStart(fracDigits, '0').replace(/0+$/, '');
  return frac ? `${intPart}.${frac}` : `${intPart}`;
}

/**
 * Express paise in lakh or crore words: 1000000_00 -> "10 lakh", 25000000_00 -> "2.5 crore".
 * Exact when the value fits in two decimals of the unit; otherwise "about 12.35 lakh" (labelled, never silent).
 * Below one lakh it returns the grouped rupee figure. Returns null for invalid input.
 */
export function formatLakhCrore(paise, locale = 'en', opts = {}) {
  const p = toBig(paise);
  if (p === null || p < 0n) return null;
  let unit;
  let unitKey;
  if (p >= CRORE_PAISE) [unit, unitKey] = [CRORE_PAISE, 'crore'];
  else if (p >= LAKH_PAISE) [unit, unitKey] = [LAKH_PAISE, 'lakh'];
  else return formatPaise(p, locale, opts);
  const scaled = p * 100n; // two decimals of the unit
  const whole = scaled / unit;
  const exact = scaled % unit === 0n;
  let hundredths = whole;
  if (!exact) {
    // round half up to two decimals, and say so
    const rem = scaled % unit;
    if (rem * 2n >= unit) hundredths += 1n;
  }
  const num = trimDecimal(groupIndian((hundredths / 100n).toString()), hundredths % 100n, 2);
  let text = `₹${num} ${word(locale, unitKey)}`;
  if (!exact) text = word(locale, 'about').replace('{amount}', text);
  if (wantsDevanagari(locale, opts)) text = toDevanagariDigits(text);
  return text;
}

/** Full rupee figure plus a lakh/crore reading when it helps: "₹10,00,000 (10 lakh)". */
export function formatPaiseWithWords(paise, locale = 'en', opts = {}) {
  const exact = formatPaise(paise, locale, opts);
  if (exact === null) return null;
  const p = toBig(paise);
  if (p < LAKH_PAISE) return exact;
  const words = formatLakhCrore(p, locale, opts).replace(/^₹/, '').replace(/₹/, '');
  return `${exact} (${words})`;
}

/**
 * An engine amount value: {kind:'exact', paise} | {kind:'range', min_paise, max_paise} | {kind:'unknown'}.
 * Open bounds stay open ("up to ₹5,00,000"); nothing is filled in.
 */
export function formatAmount(amount, locale = 'en', opts = {}) {
  if (!amount || amount.kind === 'unknown') return word(locale, 'unknown');
  if (amount.kind === 'exact') return formatPaise(amount.paise, locale, opts) ?? word(locale, 'unknown');
  if (amount.kind === 'range') {
    const lo = amount.min_paise == null ? null : formatPaise(amount.min_paise, locale, opts);
    const hi = amount.max_paise == null ? null : formatPaise(amount.max_paise, locale, opts);
    if (lo && hi) return word(locale, 'between').replace('{min}', lo).replace('{max}', hi);
    if (hi) return word(locale, 'up_to').replace('{max}', hi);
    if (lo) return word(locale, 'at_least').replace('{min}', lo);
  }
  return word(locale, 'unknown');
}

const UNITS = [
  [/^(crores?|cr|करोड़|करोड)$/i, 10000000n],
  [/^(lakhs?|lacs?|lac|lacks|लाख)$/i, 100000n],
  [/^(thousand|hazaa?r|हज़ार|हजार|k)$/i, 1000n],
];

/**
 * Parse what a person typed into whole paise: "5,00,000", "₹5.5 lakh", "५ लाख", "2 crore".
 * Returns null when it is not a plain figure (for example "below the limit"), so nothing is invented.
 */
export function parseRupeesToPaise(input) {
  if (input == null) return null;
  let s = fromDevanagariDigits(String(input)).trim().toLowerCase();
  s = s.replace(/^(₹|rs\.?|inr|रु\.?|रुपये)\s*/i, '').replace(/\s*(rupees?|रुपये|rs\.?)$/i, '').trim();
  const m = s.match(/^([0-9][0-9,]*)(?:\.([0-9]+))?\s*([^\s0-9.,]+)?$/u);
  if (!m) return null;
  const [, intRaw, fracRaw = '', unitRaw] = m;
  const intDigits = intRaw.replace(/,/g, '');
  if (!/^\d+$/.test(intDigits)) return null;
  let mult = 1n;
  if (unitRaw) {
    const u = UNITS.find(([re]) => re.test(unitRaw));
    if (!u) return null;
    mult = u[1];
  }
  // value in rupees = (int.frac) * mult; paise = value * 100, must be a whole number
  const scale = 10n ** BigInt(fracRaw.length);
  const numer = (BigInt(intDigits) * scale + (fracRaw ? BigInt(fracRaw) : 0n)) * mult * 100n;
  if (numer % scale !== 0n) return null;
  const paise = numer / scale;
  if (paise > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(paise);
}

const INTL_LOCALE = { en: 'en-IN', hi: 'hi-IN', 'hi-Latn': 'en-IN', mr: 'mr-IN' };

/** "2026-12-26" -> "26 Dec 2026" (or the Hindi month name). Returns the input when it is not a date. */
export function formatDate(iso, locale = 'en') {
  if (!iso || typeof iso !== 'string') return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  try {
    return new Intl.DateTimeFormat(INTL_LOCALE[locale] || 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC', numberingSystem: 'latn' }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

/** Today's date as YYYY-MM-DD in the person's own time zone. */
export function todayIso(now = new Date()) {
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

export function formatTime(iso, locale = 'en') {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const tag = locale === 'hi' ? 'hi-IN' : 'en-IN';
  return d.toLocaleString(tag, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
