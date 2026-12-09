/** Game tuning values live in one place so they are easy to change and test. */
export const TICK_DURATION_MS = 5000; // T: length of one tick (guess window)
export const WIN_SCORE = 3; // first to 3 points wins the match
export const ROUND_INTERVAL_MS = 3000; // pause between roundEnd and next round
export const DISCONNECT_GRACE_MS = 10000; // wait before awarding win on disconnect
export const MAX_ROUNDS = 5; // best of 5: match also ends after this many rounds
