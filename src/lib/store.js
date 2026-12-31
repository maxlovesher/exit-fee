// Keeps the current run in this browser only. A full or blocked store must never
// break the app, it just means the run is not remembered.

const KEY = 'exit-fee-agent-run';

export const browserStore = {
  load() {
    try {
      return JSON.parse(localStorage.getItem(KEY));
    } catch {
      return null;
    }
  },
  save(run) {
    try {
      localStorage.setItem(KEY, JSON.stringify(run));
    } catch (err) {
      console.warn('This run could not be saved:', err);
    }
  },
  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing was stored.
    }
  },
};
