'use strict';
// Where a window goes back to when it is not at full size any more. Windows tells it counted from the corner of the work area
// of the screen that the window belongs on, and with the unseen edge around it.
const EDGE = 7; // dots, at a scale of 1

/**
 * @param rect [left, top, right, bottom] as Windows gives it
 * @param monitor { x, y, work: { x, y } } of the screen it lies on, or null  @param scale of that screen
 * @returns { x, y, w, h } of what is seen of the window, in dots of the whole desktop
 */
function usualPlace([left, top, right, bottom], monitor, scale = 1, sizable = true) {
  const edge = sizable ? Math.round(EDGE * scale) : 0;
  // Only what a taskbar at the left or the top takes away: the place of the screen itself is in the numbers already.
  const dx = monitor ? monitor.work.x - monitor.x : 0, dy = monitor ? monitor.work.y - monitor.y : 0;
  return { x: left + edge + dx, y: top + dy, w: right - left - 2 * edge, h: bottom - top - edge };
}

module.exports = { usualPlace };
