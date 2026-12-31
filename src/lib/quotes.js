// Checks the AI against the contract: is the quoted sentence really there, and
// are the figures it gave us really in that sentence?

const MIN_QUOTE_LENGTH = 12;

// Letters and digits only, with a map back to the original positions. PDF text
// has odd line breaks, curly quotes and split hyphens, so those are ignored.
function squash(text) {
  let out = '';
  const map = [];
  for (let i = 0; i < text.length; i += 1) {
    for (const ch of text[i].normalize('NFKC').toLowerCase()) {
      if (/[\p{L}\p{N}]/u.test(ch)) {
        out += ch;
        map.push(i);
      }
    }
  }
  return { out, map };
}

// Where the quote sits in the contract, or null if it isn't there.
export function findQuote(contract, quote) {
  if (typeof quote !== 'string') return null;
  const needle = squash(quote).out;
  if (needle.length < MIN_QUOTE_LENGTH) return null;
  const { out, map } = squash(contract);
  const at = out.indexOf(needle);
  if (at === -1) return null;
  const start = map[at];
  let end = map[at + needle.length - 1] + 1;
  while (end < contract.length && /[.,;:)"'”’]/.test(contract[end])) end += 1;
  return { start, end, text: contract.slice(start, end) };
}

// --- Reading numbers out of contract English

const SMALL = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
};
const SCALE = { thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7 };

const wordPattern = `(?:${[...Object.keys(SMALL), 'hundred', ...Object.keys(SCALE)].join('|')})`;
const NUMBER = new RegExp(
  `(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*(${Object.keys(SCALE).join('|')}|k|l)\\b)?` +
    `|\\b(${wordPattern}(?:(?:\\s+and\\s+|[\\s-]+)${wordPattern})*)\\b`,
  'gi',
);
const UNIT =
  /^[\s)\]/-]*(?:(?:calendar|consecutive|continuous|full|completed|complete|clear|working|whole)\s+)*(day|week|month|year)/i;

function wordsToNumber(words) {
  let total = 0;
  let current = 0;
  for (const w of words.toLowerCase().split(/[\s-]+/)) {
    if (w === 'and') continue;
    if (w in SMALL) current += SMALL[w];
    else if (w === 'hundred') current = (current || 1) * 100;
    else {
      total += (current || 1) * SCALE[w];
      current = 0;
    }
  }
  return total + current;
}

// [{ value, unit }], where unit is day, week, month, year or null.
export function numbersIn(text) {
  const found = [];
  for (const m of text.matchAll(NUMBER)) {
    const scale = m[2] ? ({ k: 1e3, l: 1e5 }[m[2].toLowerCase()] ?? SCALE[m[2].toLowerCase()]) : 1;
    const value = m[1] ? Number(m[1].replace(/,/g, '')) * scale : wordsToNumber(m[3]);
    const unit = text.slice(m.index + m[0].length).match(UNIT);
    found.push({ value, unit: unit ? unit[1].toLowerCase() : null });
  }
  for (const m of text.matchAll(/\b(half\s+(?:a|of\s+(?:a|one|the))|half|an?|first|per)\s+(month|year)/gi)) {
    if (/^per$/i.test(m[1])) continue;
    found.push({ value: /^half/i.test(m[1]) ? 0.5 : 1, unit: m[2].toLowerCase() });
  }
  return found;
}

const PER_MONTH = { day: [1 / 30, 12 / 365], week: [7 / 30], month: [1], year: [12] };
const PER_DAY = { day: [1], week: [7], month: [30], year: [365] };

// Is this figure written in the text, allowing for unit changes like
// "two years" -> 24 months?
export function figureIsIn(text, field, value) {
  const near = (a) => Math.abs(a - value) < 0.05;
  return numbersIn(text).some(({ value: n, unit }) => {
    if (field === 'amount') return Math.abs(n - value) < 0.5;
    if (!unit) return false;
    const table = field === 'days' ? PER_DAY : PER_MONTH;
    return table[unit].some((factor) => near(n * factor));
  });
}
