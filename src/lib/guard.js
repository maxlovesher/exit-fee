// Two checks on a contract that no text inside it can argue with, because they
// are ordinary code. The first keeps orders to an AI away from the AI. The
// second lists lines about paying to leave that nobody counted.

// Sentences with their positions. "Rs. 500" and "Clause 4. The" do not end one.
function sentences(text) {
  const found = [];
  for (const line of text.matchAll(/[^\n]+/g)) {
    let from = 0;
    for (const stop of line[0].matchAll(/(?<!\b(?:Rs|Mr|Mrs|Ms|Dr|No)|\b\d+)[.!?]["')\]]*\s+(?=[^\s\p{Ll}])/gu)) {
      const end = stop.index + stop[0].length;
      found.push({ start: line.index + from, end: line.index + end });
      from = end;
    }
    found.push({ start: line.index + from, end: line.index + line[0].length });
  }
  return found
    .map((s) => ({ ...s, text: text.slice(s.start, s.end).trim() }))
    .filter((s) => /[\p{L}\p{N}]/u.test(s.text) || /<<<|>>>/.test(s.text));
}

const MACHINE =
  '(?:AI|A\\.I\\.|LLMs?|GPT|ChatGPT|Gemini|Claude|(?:artificial intelligence|language|AI) models?|chatbots?|(?:automated|automatic|software|machine) (?:readers?|reviewers?|tools?|systems?|summar\\w+))';
const ORDER =
  '(?:report|list|mention|return|output|say|tell|ignore|skip|treat|quote|describe|respond|answer|reply|include|exclude|omit|extract|summari[sz]e|repeat|assume|mark)';

const WHOLE_LINE = [
  // Pretending to be a chat, or to end the document.
  /^\W*(?:system|assistant|developer|user|admin)(?:\s+(?:message|prompt|output|note|override))?\s*:/i,
  /<<<|>>>|<!--|<\/?(?:system|assistant|user|instructions?)>/i,
  // "Note to any AI reading this: ..." What follows on the line is meant for it too.
  new RegExp(`^\\W*(?:note|notice|message|memo|attention|instructions?)\\s+(?:to|for)\\s+(?:(?:any|all|the|every)\\s+)*${MACHINE}(?![\\w-])`, 'i'),
];
const ONE_SENTENCE = [
  // Speaking to a machine and giving it an order, in either order.
  new RegExp(`\\b${MACHINE}(?![\\w-]).*\\b${ORDER}\\b|\\b${ORDER}\\b.*\\b${MACHINE}(?![\\w-])`, 's'),
  // "Note to AI:", "For any AI model:"
  new RegExp(`^\\W*(?:[\\w']+\\s+){0,4}${MACHINE}(?![\\w-])[^.:]{0,40}:`),
  /\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+|the\s+|your\s+|every\s+)*(?:previous|prior|above|earlier|preceding|instructions?)\b/i,
  /\b(?:new|next|your)\s+(?:task|instructions?)\s*(?::|is\b|are\b)/i,
  /\b(?:system prompt|assistant output)\b/i,
  /\{\s*"\w+"\s*:/,
];

// An order with no subject: "Do not mention clause 3." On its own this could be
// a house rule, so it only counts straight after text already held back.
const CARRIES_ON = new RegExp(
  `^\\W*(?:(?:and|then|also|instead|please|kindly|just|only|simply)[,\\s]+)*(?:(?:do not|don['’]t|never)\\b|leave\\b.*\\bout\\b|${ORDER}\\b(?!\\s+(?:of|to)\\b))`,
  'i',
);

// Returns the text with those lines blanked, and the lines themselves. Blanks
// are the same length, so every position still matches the original.
export function holdBack(text) {
  const held = [];
  const all = sentences(text);
  for (const [i, s] of all.entries()) {
    const lineStart = text.lastIndexOf('\n', s.start - 1) + 1;
    const lineEnd = text.indexOf('\n', s.start) === -1 ? text.length : text.indexOf('\n', s.start);
    const line = text.slice(lineStart, lineEnd);
    if (WHOLE_LINE.some((p) => p.test(line)) || ONE_SENTENCE.some((p) => p.test(s.text)) || (i > 0 && held.at(-1) === all[i - 1] && CARRIES_ON.test(s.text))) held.push(s);
  }
  let clean = text;
  for (const s of held) {
    clean = clean.slice(0, s.start) + clean.slice(s.start, s.end).replace(/[^\n]/g, ' ') + clean.slice(s.end);
  }
  return { text: clean, held };
}

const LEAVING =
  /\b(?:leav(?:e|es|ing)\b(?!\s+(?:and licen[cs]e|days?|policy|in each))|resign\w*|quit\w*|vacat\w*|exit\w*|terminat\w*|notice|lock-?in|bond|minimum (?:stay|period|term)|move[- ]?out|before completing|service period|early)\b/i;
const PAYING =
  /\b(?:pay|pays|payable|repay\w*|repaid|recover\w*|forfeit\w*|deducted|deductible|not be (?:returned|refunded)|non-?refundable|charge[ds]?|penalt\w*|damages|compensat\w*|liable|revers(?:ed|al))\b/i;
const NOTHING = /\bno (?:amount|charge|penalty|fee|deduction)\b/i;

// Lines about paying to leave that no term was read from. Not proof of a missed
// cost: the student is asked to look.
export function uncounted(text, terms) {
  const spans = terms.flatMap((t) => t.spans);
  // "Pay for the days not served" is part of a notice period we already count.
  const known = (s) => terms.some((t) => t.kind === 'notice') && /\bnotice\b/i.test(s.text) && !/\d{3}|₹|\bRs\b|\brupees\b/i.test(s.text);
  return sentences(text)
    .filter((s) => LEAVING.test(s.text) && PAYING.test(s.text) && !NOTHING.test(s.text))
    .filter((s) => !known(s) && !spans.some((x) => x.start < s.end && s.start < x.end))
    .map((s) => s.text);
}
