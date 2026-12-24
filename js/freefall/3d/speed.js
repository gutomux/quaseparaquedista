/**
 * Watches how fast the 3D jumper is drawn, and says when the picture must get lighter.
 *
 * A weak phone can take longer to draw the 3D jumper than a frame lasts. The simulator must stay smooth
 * there, so the picture steps down by itself: first the compass goes back to its drawing (the jumper is
 * drawn twice a frame, and the small one is the one to miss least), then fewer pixels, and a device that
 * is still too slow gets the whole drawing back.
 *
 * No measure can tell a device that is too slow from one that is busy for some seconds (it has just
 * woken up, a video call is running). So the watch goes by what the device has shown: one that has never
 * drawn the picture well is taken at its word, and the page remembers the lighter picture for its next
 * visit; one that has drawn it well (in this visit, or in an earlier one the page remembers: view.js) is
 * only busy when it gets slow. It loses a step only after two slow measures in a row, one step at a
 * time, and only for this visit: its next visit starts with the picture it could draw.
 *
 * Pure: it is told the time of every frame and answers with numbers, so it runs in tests too.
 */

/**
 * Times in milliseconds.
 * - warmUp: the frames that begin this soon after a start or a change are not counted, however long
 *   they take (pictures and programs are still being sent to the graphics chip then).
 * - window, least: a verdict takes this long, and at least this many frames.
 * - slow: a usual frame time above this (under 25 frames a second) steps the picture down. A phone that
 *   saves power draws 30 frames a second, 33.3 ms each; the next slower pace of a screen is 50 ms. The
 *   line lies between the two, so that the uneven timing of real frames cannot take one for the other.
 * - tooSlow: above this even the lightest 3D picture is given up for the drawing (20 frames a second
 *   are kept; 15 are not).
 * - hopeless: above this the picture steps down all the way at once.
 * - stall, stalls, stalled: a window that has held nothing but frames longer than `stall`, at least
 *   `stalls` of them and `stalled` together, is a verdict at once (Infinity): a device that shows
 *   nothing but such frames must not be made to draw the six frames a window takes. (A window with a
 *   quicker frame counted in it goes on to its usual verdict: a device that froze for a moment is not
 *   one that takes that long for every frame.) What the verdict
 *   does is judge()'s to say: all the way down for a device that never drew the picture well, one slow
 *   measure of two for a device that did (it may be having a bad moment: it woke from sleep, something
 *   else kept it busy).
 * - away: a gap this long is not a frame time at all (the computer slept, with the page on screen):
 *   the watch starts again. Two such gaps in a row are a device that takes that long for a frame: the
 *   same verdict.
 * - twice: on a device that has drawn the picture well, this many slow verdicts in a row step the
 *   picture down (judge()).
 */
export const SPEED = Object.freeze({ warmUp: 500, window: 1200, least: 6, slow: 40, tooSlow: 60, hopeless: 120, stall: 500, stalls: 2, stalled: 2000, away: 5000, twice: 2 });

/**
 * @param {object} [o]
 * @param {boolean} [o.well] The device drew its picture well on an earlier visit (the page remembers it).
 * @returns {{frame: (time: number) => number|null, reset: () => void, judge: Function, well: boolean}} frame(): tell it the time of a
 *   frame drawn while the scene moves (the time the browser gives the frame, not the clock after drawing:
 *   that one carries the drawing's own work as noise); it answers null, or the usual frame time of a finished window
 *   (Infinity after frames that each took very long). reset(): forget the frames so far (the scene
 *   stood still, was off screen, or the tab was hidden: the next gap is not a frame time). What a
 *   reset keeps: that this device has drawn the picture well, and how many slow verdicts in a row it
 *   has had since. judge(): what a verdict does to the picture (see there). well: whether the device
 *   has drawn the picture well, as far as the watch knows.
 */
export function createSpeedWatch({ well = false } = {}) {
  let start = null; // the time of the first frame of this window
  let before = 0; // the time of the frame before
  let times = [];
  let stalls = 0; // long frames counted in this window,
  let stalled = 0; // and how long they took together
  let aways = 0; // gaps in a row too long to be frames
  let smooth = Boolean(well); // this device has drawn the picture well
  let slowRun = 0; // slow verdicts in a row since then
  const reset = () => {
    start = null;
    times = [];
    stalls = 0;
    stalled = 0;
    aways = 0;
  };
  return {
    reset,
    get well() { return smooth; },
    frame(time) {
      if (start === null) {
        start = time;
        before = time;
        return null;
      }
      const [gap, began] = [time - before, before];
      before = time;
      if (gap > SPEED.away) {
        const inARow = aways + 1;
        reset();
        if (inARow >= SPEED.stalls) return Infinity;
        aways = inARow;
        start = time; // the watch starts again with this frame
        return null;
      }
      aways = 0;
      if (began - start < SPEED.warmUp) return null;
      if (gap > SPEED.stall) {
        stalls += 1;
        stalled += gap;
      }
      if (stalls >= SPEED.stalls && stalled >= SPEED.stalled && times.length === stalls - 1) { // (nothing but long frames in this window)
        reset();
        return Infinity;
      }
      times.push(gap);
      if (time - start < SPEED.warmUp + SPEED.window || times.length < SPEED.least) return null;
      // The device's usual frame, with nothing in its way: a quarter of the window's frames were at
      // least this quick. Every frame draws the same jumper, so a device that is too slow is slow in
      // all of them; a few long frames among quick ones are something else keeping the device busy,
      // and with only six frames in a window the middle one would take three such frames for the device.
      const usual = times.sort((a, b) => a - b)[Math.floor(times.length / 4)];
      reset();
      return usual;
    },
    /**
     * What a verdict does to the picture. Every verdict of frame() goes through here.
     *
     * A device that has never drawn the picture well is taken at its word: one slow verdict steps the
     * picture down (stepDown), and that is worth remembering for its next visit (`lasting`).
     * A device that has drawn it well can draw the picture it has (within a visit the picture only gets
     * lighter): when it gets slow, something else is keeping it busy. Only `twice` slow verdicts in a
     * row step its picture down, one step at a time however slow it is, and only for this visit:
     * nothing is remembered, so its next visit starts with the picture it could draw.
     * @param {number} usual What frame() answered.
     * @param {{ratio: number, compass: boolean}} level The picture as it is now.
     * @returns {{level: {ratio: number, compass: boolean}|null, lasting: boolean}} level: the picture to
     *   use (the same object when nothing changes; null: give the drawing back). lasting: whether the
     *   page should remember it for the next visit.
     */
    judge(usual, level) {
      if (stepDown(usual, level) === level) {
        smooth = true; // (the lightest picture at 20 frames a second is kept as it is: that counts as drawn well too)
        slowRun = 0;
        return { level, lasting: false };
      }
      if (!smooth) return { level: stepDown(usual, level), lasting: true };
      slowRun += 1;
      if (slowRun < SPEED.twice) return { level, lasting: false };
      slowRun = 0;
      return { level: stepDown(Math.min(usual, SPEED.hopeless), level), lasting: false };
    },
  };
}

/**
 * What the picture should be after one window whose usual frame took `usual` ms, on a device that is
 * taken at its word (the watch's judge() decides whether it is).
 * @param {number} usual
 * @param {{ratio: number, compass: boolean}} level Now: how many screen pixels per CSS pixel are drawn,
 *   and whether the compass shows the 3D jumper too.
 * @returns {{ratio: number, compass: boolean}|null} The level to use (the same object when nothing
 *   changes); null: 3D is too slow here, give the drawing back.
 */
export function stepDown(usual, level) {
  if (usual <= SPEED.slow) return level;
  const lightest = level.ratio <= 1 && !level.compass;
  if (usual > SPEED.hopeless) return lightest ? null : { ratio: Math.min(level.ratio, 1), compass: false };
  if (level.compass) return { ...level, compass: false };
  if (level.ratio > 1) return { ...level, ratio: 1 };
  return usual > SPEED.tooSlow ? null : level;
}

/**
 * A level kept from an earlier visit (see load3dLater in view.js), made safe to use: anything else is no level.
 * @param {unknown} kept
 * @returns {{ratio: number, compass: boolean}|null}
 */
export function keptLevel(kept) {
  if (!kept || typeof kept !== 'object') return null;
  const { ratio, compass } = kept;
  if (typeof ratio !== 'number' || !(ratio >= 0.5 && ratio <= 3) || typeof compass !== 'boolean') return null;
  return { ratio, compass };
}
