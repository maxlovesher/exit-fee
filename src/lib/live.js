// The agents, wired to the live AI. The app and the proof tests both use this,
// so the tests measure what a student gets.

import { AGENTS } from './agents.js';
import { askForReply, askForTerms, chooseAsk, draftMessage } from './ai.js';
import { CHECKER_OPENING } from './checker.js';
import { extractTerms } from './extract.js';
import { readReply } from './reply.js';

export const liveAgents = {
  reader: (text, onEvent) => extractTerms(text, (prompt) => askForTerms(prompt, AGENTS.reader.models, onEvent)),
  checker: (text, onEvent) =>
    extractTerms(text, (prompt) => askForTerms(prompt, AGENTS.checker.models, onEvent), { opening: CHECKER_OPENING }),
  replyReader: (deal, onEvent) => readReply(deal, (prompt) => askForReply(prompt, AGENTS.reader.models, onEvent)),
  negotiator: chooseAsk,
  writer: draftMessage,
};
