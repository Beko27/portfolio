/** Feed it each frame's time. Calls onLag once, after two 2-second stretches in a row under 24 frames a second.
 *  Call it with null when the tab is hidden, so the pause is not counted. */
export function lagMeter(onLag) {
  let start = null, frames = 0, slow = 0, done = false;
  return (now) => {
    if (done) return;
    if (now === null) { start = null; slow = 0; return; }
    if (start === null) { start = now; frames = 0; return; }
    frames++;
    const ms = now - start;
    if (ms < 2000) return;
    slow = frames * 1000 / ms < 24 ? slow + 1 : 0;
    start = now;
    frames = 0;
    if (slow === 2) { done = true; onLag(); }
  };
}
