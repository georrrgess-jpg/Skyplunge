// How easily he wakes. How near a sound has to come to his name the first time it is
// heard, and on average when it is heard again: natural logarithms of how much
// less likely it is than the best guess at what was said. 0 is as likely as any.
export const EASE = { strict: { sure: -8, still: -5.5 }, balanced: { sure: -10, still: -7.5 }, easy: { sure: -12, still: -9.5 } };
export const GOES_FURTHER = -0.5; // “Hey Bobby” is at least this near to being it
