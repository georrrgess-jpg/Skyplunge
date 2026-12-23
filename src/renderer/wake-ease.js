// How easily he wakes. How near a sound has to come to his name the first time it is
// heard, and on average when it is heard twice more: natural logarithms of how much
// less likely it is than the best guess at what was said. 0 is as likely as any.
export const EASE = { strict: { sure: -5, still: -3.5 }, balanced: { sure: -8, still: -6 }, easy: { sure: -10, still: -8 } };
export const GOES_FURTHER = -0.5; // “Hey Bobby” is at least this near to being it
