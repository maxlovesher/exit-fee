// Hides personal details in the browser, before any text is sent to the AI.
// Pattern matching misses things, so the user always reviews the result.

const CAP = "(?:[A-Z][a-z'’]+|[A-Z]{2,}|[A-Z]\\.?)";
const NAME = `${CAP}(?:[ \\t]+${CAP}){0,3}`;
const TITLE = '(?:Mr|Mrs|Ms|Miss|Dr|Shri|Smt|Kumari)\\.?';
const ROLE =
  "(?:(?:Employee|Candidate|Tenant|Licensee|Licensor|Owner|Landlord|Lessor|Lessee|Resident|Guest|Guardian|Father|Mother|Full|Witness)(?:['’]s)?(?:[ \\t]+Name)?|Name|Signed(?:[ \\t]+by)?)";

const NAME_PATTERNS = [
  new RegExp(`\\b${TITLE}[ \\t]+(${NAME})`, 'g'),
  new RegExp(`\\bDear[ \\t]+(?:${TITLE}[ \\t]+)?(${NAME})`, 'g'),
  new RegExp(`\\b[SDWC]/[oO]\\.?[ \\t]+(?:${TITLE}[ \\t]+)?(${NAME})`, 'g'),
  new RegExp(`\\b${ROLE}[ \\t]*[:\\-–][ \\t]*(?:${TITLE}[ \\t]+)?(${NAME})`, 'g'),
  new RegExp(`\\b[Bb]etween[ \\t]+(?:${TITLE}[ \\t]+)?(${NAME})(?=[ \\t]*[,(]|[ \\t]+(?:and|residing|aged)\\b)`, 'g'),
];

const COMPANY = /\b(?:pvt|private|ltd|limited|llp|inc|corp|company|technologies|solutions|services|residency|homes|hostels?|bank|labs?)\b/i;
const NOT_NAMES = new Set(
  ('sir madam sirs candidate employee employer tenant landlord owner licensee licensor lessor lessee ' +
    'company team applicant student resident guest the this that mr mrs ms miss dr shri smt date place ' +
    'signature name address january february march april may june july august september october november december')
    .split(' '),
);

const FIXED_PATTERNS = [
  ['EMAIL', /[\w.+-]+@[\w-]+(?:\.[\w-]+)*/g],
  ['ID', /\b[A-Z]{5}\d{4}[A-Z]\b/g], // PAN
  ['ID', /(?<![\d,.])\d{4}[ -]\d{4}[ -]\d{4}(?![\d,])|(?<![\d,.])\d{12}(?![\d,])/g], // Aadhaar
  ['PHONE', /(?<![\d,.])(?:\+91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}(?![\d,])/g],
  ['PHONE', /\+\d{1,3}[ -]?\d[\d -]{6,12}\d/g],
];

const LABELLED_ID =
  /\b((?:passport|aadhaar|aadhar|pan|voter id|driving licen[cs]e|bank account|account|a\/c|employee id|candidate id|roll)(?:[ \t]+(?:no\.?|number|card))*[ \t]*[:#-]?[ \t]*)([A-Z0-9-]*\d[A-Z0-9-]{4,})/gi;
const ADDRESS =
  /\b((?:permanently |presently |currently )?(?:residing at|resident of)[ \t]+|(?:permanent |current |residential )?address[ \t]*:[ \t]*)([^\n;(]{5,160}?)(?=[ \t]*(?:\n|;|\(|\.(?:\s|$)|,?[ \t]+(?:hereinafter|and)\b|$))/gi;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function findNames(text) {
  const names = [];
  for (const pattern of NAME_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      if (COMPANY.test(match[1]) || COMPANY.test(text.slice(match.index, match.index + match[0].length + 25).split(/[,\n(]/)[0])) continue;
      const words = match[1].split(/[ \t]+/);
      while (words.length && NOT_NAMES.has(words[0].toLowerCase())) words.shift();
      while (words.length && NOT_NAMES.has(words.at(-1).toLowerCase())) words.pop();
      const name = words.join(' ').replace(/['’]s$/, '');
      if (name.replace(/[^A-Za-z]/g, '').length >= 3) names.push(name);
    }
  }
  return [...new Set(names)].sort((a, b) => b.length - a.length);
}

// extra: words the user asked us to hide as well.
export function redact(input, extra = []) {
  let text = input;
  const counts = {};
  const hide = (type, tag = type) => {
    counts[type] = (counts[type] ?? 0) + 1;
    return `[${tag}]`;
  };

  for (const [type, pattern] of FIXED_PATTERNS) text = text.replace(pattern, () => hide(type));
  text = text.replace(LABELLED_ID, (_, label) => label + hide('ID'));
  text = text.replace(ADDRESS, (_, label) => label + hide('ADDRESS'));

  // A shorter name inside a longer one ("Aarav" in "Aarav Mehta") is the same person.
  const people = [];
  for (const name of findNames(text)) {
    const owner = people.find((p) => p.words.includes(name.split(' ')[0].toLowerCase()));
    if (owner) owner.forms.push(name);
    else people.push({ words: name.toLowerCase().split(' '), forms: [name] });
  }
  people.forEach(({ forms }, i) => {
    const parts = forms
      .flatMap((f) => f.split(/[ \t]+/))
      .filter((w) => w.length >= 3 && !w.endsWith('.') && !NOT_NAMES.has(w.toLowerCase()));
    const all = [...new Set([...forms, ...forms.map((f) => f.toUpperCase()), ...parts, ...parts.map((p) => p.toUpperCase())])]
      .sort((a, b) => b.length - a.length);
    const pattern = new RegExp(`(?<![\\w[])(?:${all.map((n) => escape(n).replace(/ /g, '[ \\t]+')).join('|')})(?!\\w)`, 'g');
    text = text.replace(pattern, () => hide('NAME', `NAME ${i + 1}`));
  });

  for (const word of extra.map((w) => w.trim()).filter((w) => w.length >= 2)) {
    text = text.replace(new RegExp(`(?<![\\w[])${escape(word)}(?!\\w)`, 'gi'), () => hide('OTHER', 'HIDDEN'));
  }
  return { text, counts };
}
