// Who the agents are, which models they may use, and which tools they may call.
// This is the only place an agent is given a tool.

export const LITE = 'gemini-3.5-flash-lite';
export const HYDROGEN = 'gemini-4-hydrogen';
export const LITE_31 = 'gemini-3.1-flash-lite';

export const AGENTS = {
  // A model listed twice gets a second try, unless it has hit its limit.
  reader: { name: 'Reader', models: [LITE, LITE], tools: [] },
  // Never the Reader's model, or the second reading would not be independent.
  checker: { name: 'Checker', models: [LITE_31, LITE_31], tools: [] },
  // These two can fall back to the other model, which has its own free limit.
  // They start on different ones, so a full run does not use up either.
  negotiator: { name: 'Negotiator', models: [LITE_31, LITE], tools: ['calculate', 'compare', 'finish'] },
  writer: { name: 'Writer', models: [LITE, LITE_31], tools: ['calculate', 'compare'] },
};

export const LIMITS = { toolCalls: 6, rounds: 4 };

// Runs an agent's tool calls. Refuses tools the agent was not given, and stops
// at the limit. Every call is reported, refused ones included. If the agent has
// a `finish` tool, its last call is kept for that.
export function createToolbox({ agent, tools, limit = LIMITS.toolCalls, onCall, describe }) {
  const allowed = AGENTS[agent].tools;
  let used = 0;
  const use = (name, input = {}) => {
    let result;
    if (!allowed.includes(name) || !Object.hasOwn(tools, name)) {
      result = { error: 'You do not have this tool.' };
    } else if (used >= limit) {
      result = { error: 'Tool limit reached. Finish with what you have.' };
    } else if (allowed.includes('finish') && name !== 'finish' && used === limit - 1) {
      result = { error: 'Only one call is left. Use finish now.' };
    } else {
      used += 1;
      try {
        result = tools[name](input);
      } catch {
        result = { error: 'That call did not work. Check the inputs.' };
      }
    }
    onCall?.({ name, input, result, ...(describe ? { said: describe(name, input) } : {}) });
    return result;
  };
  use.left = () => limit - used;
  return use;
}
