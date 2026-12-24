# Plan: a realistic jumper for the freefall simulator

**Status (2026-12-24):** the owner turned down the three trial bodies of 2026-12-22 and asked for a realistic person wearing the proper gear, taken from the 3D gear page. That jumper is built and runs in the real simulator page (stages A to C below). On 2026-12-23 the owner saw the pictures, tried the page on his phone, and answered every open choice; his choices are applied (green suit, legs at 45° with pointed toes, the new turn texts, the credit line). The recipe that makes the person is in the repository, and the code was read by independent reviewers (two reviews, the second in four rounds, and one more read of the last corrections, on 2026-12-24), whose findings are corrected. On 2026-12-24 he asked to try the finished page on his own computer first ("lets wait for you to finish, so I can test it locally first"), tried it ("just tested, looks good") and gave his OK to publish ("commit and push"). **Stages A to C are published with that commit**, together with stage 1 (the corrected drawing, 2026-12-16), which stays as the first picture and the backup. The section right below is the current plan; sections 1 to 8 are the earlier work it builds on.

## Where this stands now (2026-12-24)

### What the owner asked

"I don't like any of the options. On all options the gear don't look correct, 3-ring is wrong on all of them. Forget about the USPA model. Help me plan and update the freefall simulator in order to have a realistic person being displayed in the simulator, with the proper gear (that we can take from the 3d simulator)."

So: the three bodies and the look of USPA's videos are dropped. The jumper is a realistic person. The gear is the gear of "Equipamento em 3D", which he reviewed part by part.

### Why the gear was wrong before, and the rule now

In the trial of 2026-12-16 each body was built with a simplified rig of its own. That was my mistake: a redrawn rig is never the rig he reviewed.

The rule now: **the gear is never redrawn.** The simulator builds the rig, helmet, radio, goggles and altimeter with the gear page's own code (`buildRig()` in `js/gear3d/model.js`) and puts them on the person. One source: when a part changes on the gear page, the simulator shows the same change. `js/gear3d/model.js` is not changed for this, so the gear page stays exactly as it is. A test checks that every part of the gear page is worn, and that the simulator's 3D files make no shapes of their own.

### What the person is made of

| Part | From | Licence |
|---|---|---|
| Body, skeleton, skin, eyes, eyebrows | MakeHuman (base body, "game engine" skeleton, skin "young caucasian male") | CC0, public domain: nothing required |
| One-piece suit | "Male coveralls 1" by Elvaerwyn, MakeHuman community pack "suits03" (static.makehumancommunity.org/assets/assetpacks/suits03.html; the suit's own old page, node/2698, no longer answers) | CC-BY: a visible credit with the author's name, the licence and that it was changed |
| Shoes | MakeHuman "shoes05", the shape only | CC0 |
| Rig, helmet, radio, goggles, altimeter | this site's 3D gear page | ours |

Not used on purpose: the suit's and the shoes' own pictures (textures). The shoes' picture shows a sports brand's marks, and the suits' pictures carry logos. Suit and shoes get plain colours of our own.

### How the rig gets on the person

1. **Before publishing (the bake, on the computer: `node scripts/jumper/bake.mjs`):** the body is sized to 1.76 m like the gear page's figure. The rig is placed where the suit has to move least (3.6 cm forward, same size). The suit is then pressed in under every strap, pad and the container, so cloth and gear do not cut through each other. The trouser legs are put over the shoes. The result is one data file and three small pictures (`data/jumper/`).
2. **In the page:** the gear page's code builds the rig. Each point of it is tied to the bones that move the cloth under it, so the harness bends with the body. Rings, buckles and handles keep their shape. The container follows the back. The leg straps open wider (as when a jumper adjusts them) to go round real thighs. The helmet is narrowed 8% for a real head, the goggles come down to the eyes, and the chin cup rests on the chin.

Because of step 1, **a change to the rig's shape on the gear page needs a new bake** (otherwise cloth and gear may cut through each other where the shape changed).

### What exists today

In the site's folder (committed on 2026-12-24):

- `js/freefall/3d/`: `scene.js` (the canvas over the scene, the side view and the compass view, light), `body.js` (loads the baked person), `wear.js` and `wearfit.js` (the gear page's rig on the person), `pose.js` (the simulator's positions on the person's bones), `speed.js` (a slow device gets a lighter picture), `pack.js` (how the person's numbers are stored).
- `data/jumper/`: the baked person and `CREDITS.txt`.
- `scripts/jumper/`: the recipe. `fetch.mjs` downloads the 16 source files into `.jumper-sources/` (other people's files: listed in `.gitignore`, never committed), `sources.mjs` lists them with their sizes and fingerprints, `makehuman.mjs` reads them, `bake.mjs` writes `data/jumper/`.
- `js/freefall/view.js`, `main.js`, `figure.js`, `css/freefall.css`: the page loads the 3D jumper after it is in use and shows it in the drawing's place. The drawing has the 3D jumper's colours.
- `tests/freefall3d.test.js`, `tests/freefall3d-scene.test.js` (with its stand-in page and graphics chip in `tests/support/`), `tests/freefall-loop.test.js` (the page's own script on a stand-in page, also in `tests/support/`) and `tests/jumper-bake.test.js`, the credit line and the turn texts in both languages, the README.

In the trial folder `.trial-jumper/` (not part of the site, never committed): the browser checks (`tools/drive.mjs` drives a headless Chrome, `s3/checks/page.mjs` holds the cases), a page to take pictures (`s3/look.html`), the pictures for the owner (`s3/out/show/` with the blue suit he saw first, `s3/out/show2/` with his choices applied), and the lists and runners of the planted-bug checks (`planted-bugs/`, with a note on how to run them).

Checked:

- By eye, standing and in every position the simulator has: the rig is piece for piece the gear page's. By test, in all 135 combinations of buttons, measured on the person's bones against the drawing's own points: every limb points where the drawing's limb points (less than a hundredth of a degree off), the hips are at the drawing's hips, the trunk follows the drawing's back, knees and elbows fold the right way, the feet are pointed and the hands lie palm down as in the drawing, and the head looks where the drawing's head looks. And measured on what is drawn (since 2026-12-24): each of the 154 thousand points of skin, suit and rig is where its bones carry it, standing and in four positions; the pack's face lies within half a centimetre of the suit's back; and in all 81 combinations of legs, arms, arch and turn the pack, the chest strap, the 3-ring releases and the leg straps stay within a centimetre of the cloth under them; the altimeter's band goes round the sleeve.
- **By the owner, on his phone (Samsung S26, 2026-12-23):** "we can see the drawing loading first, but after one second (more and less), we can see the 3d person showing, and it works fine." (That was before the reviews' corrections and before his choices were applied.)
- The real page in a headless Chrome, Portuguese and English, light and dark, desktop and phone size: the drawing shows first, then the 3D jumper stands where the drawing stood, turned the same way, in the scene and in the compass; the label "Vista de cima" and the compass ring stay in front of it; nothing is written to the browser's error list.
- The page opens as before: the first screen is the drawing, and nothing of the 3D loads until the page is in use. First visit: 0.68 MB compressed for the 3D jumper in all (the 3D library 200 kB, which a visitor of the gear page already has; the person's data 299 kB; pictures 131 kB; code 50 kB).
- The drawing stays, or comes back, when: the browser cannot do 3D; a file does not arrive or the two data files are not from the same bake; the browser asks to save data; anything fails while drawing; the graphics chip is lost (tried at four moments while the 3D jumper is starting, and once after it shows).
- The picture follows the screen: it was tried with the screen's pixels changed from 1 to 2 for each of the page's (as when a window moves to a sharper screen), with the scene's box at three widths, and with a change made while the scene was out of sight.
- A slow device: tried with no graphics chip at all (software drawing), again on the final code (2026-12-24). The 3D jumper showed after about 4.5 s; 3.5 s later the compass went back to its drawing and the picture to fewer pixels at once; 2 s after that the whole drawing was back, and the page remembered it (it does not download and try again that day, or until the next update of the site).
- A good device that gets busy: tried on this laptop, with five smooth seconds first and then the page kept so busy that it draws fewer than 8 pictures a second. Busy for 2.5 s: nothing changes. Busy for good: the compass goes back to its drawing after about 4 s, the picture gets fewer pixels after about 8 s, and the whole drawing is back after about 12 s. No lighter picture is remembered: the next visit starts with the whole 3D picture. (After the five smooth seconds the page had noted that the device draws the picture well. When the visit ended with the drawing back, it forgot that again, so the next visit is judged afresh.)
- A device the page remembers as drawing well, opened while it is busy from the first moment: it loses the compass after about 4 s, for that visit, and keeps the 3D jumper; what the page remembers does not change. The same start on a device the page does not know: fewer pixels and no compass after about 2 s, the drawing back after about 4 s, remembered for the day (the limit named below).
- Pause and Play tapped twice inside one frame, six times: the page still asks for one frame for each frame of the screen (90 and 90 in a second and a half); Pause stops the frames and Play starts them again.
- While the jumper holds still, nothing is drawn (a phone's battery is not spent on a still picture): 0 pictures in 2 s at rest, and 0 again after each button is let go. Reduced motion: starts paused, with the 3D jumper standing still.
- On this laptop: 60 frames a second, ready 1.6 s after the page.
- The recipe: the 16 source files were downloaded again from where they are published, each with the size and fingerprint written down; the bake from them gives the files in `data/jumper/` byte for byte. A test does that bake again whenever `.jumper-sources/` is there.

### Stages from here

Each stage is shown to the owner before the next is published. Every commit and push needs his explicit OK.

| Stage | What | State |
|---|---|---|
| A. The look | The realistic person with the gear page's rig: standing beside the gear page's figure, gear close-ups, every freefall position, face, suit colours | Built. Seen and approved by the owner on 2026-12-23, with the suit changed to green |
| B. In the real page | The simulator shows this jumper: same buttons, same side view, same compass. The page opens as fast as today with the drawing; the 3D jumper loads afterwards and takes the drawing's place. If 3D is not possible on a device, the drawing stays. Nothing is drawn while the scene is off screen | Built, tested, reviewed twice (the second review in four rounds). Tried by the owner on his own computer on 2026-12-24 ("just tested, looks good"), and published with his OK |
| C. Lighter and phones | A smaller download (462 to 299 kB for the data, 158 to 94 kB for the skin picture), a picture that steps down by itself on a slow device | Built and tested. Tried by the owner on his Samsung S26: "it works fine" |
| D. Views and scene | Buttons for side, top, front and three-quarter view; a larger jumper or a zoom; something to see movement against (horizon, clouds); the air in 3D | Not started |
| E. Teaching aids | Arrows for the relative wind and the movement, a faint copy of the box behind the current position, angle marks. None yellow | Not started |

### Before stages A to C are published

1. Done (2026-12-23): the owner's eye on the pictures and on the page, and his choices (next list).
2. Done: his review of the credit texts (section 9): "ok".
3. Done: a try on a real phone (his Samsung S26).
4. Done: the recipe is in the repository (`scripts/jumper/`), a test notices when the gear page's rig changed after the bake, and another bakes again and compares.
5. Done: two reviews of the new code by independent readers, and their findings corrected (see "The two reviews" below).
6. Done on 2026-12-23: new `?v=` on the pages (`2026-12-23.1`), build, tests, link check. Publishing came a day later, so on 2026-12-24 the freefall entry's mark in `data/page-dates.json` was deleted and the pages were built again: the sitemap carries the publishing day.
7. Done (2026-12-24): the owner tried the finished page on his own computer: "just tested, looks good".
8. Done (2026-12-24): commit and push with his explicit OK ("commit and push"). What follows the push: a look at the live page (the compressed data file arrives, the 3D jumper shows).

### The owner's choices (answered 2026-12-23)

| Question | His answer | What was done |
|---|---|---|
| 1. Does this person look right for school use? | "Yes" | Kept |
| 2. The gear on a real body (helmet, goggles, chin cup, leg straps, altimeter) | "yes, looks good" | Kept |
| 3. Suit colour (it was blue) | "Change the suite color to green" | Green (`#2e7d4f`, `DEFAULT_COLORS` in `body.js`). The drawing that shows first got the same colours: green suit, light rig, orange helmet (`css/freefall.css`), so the change to 3D is not a jump |
| 4. The credit line (section 9) | "ok" | In the page, both languages |
| 5. Suit type: the coverall, or the racing suit | "keep the current one" | The coverall |
| 6. Face | "the current one is fine" | Kept |
| 7. Side view from 10 degrees above, or exactly from the side | "the current angle is great (with this 10 degrees angle)" | Kept |
| 8. The jumper's size in the scene | "The current size is also good" | Kept. A zoom stays in stage D |
| 9. The turn texts (section 7) | "looks good" | In the page, both languages |
| 10. The legs in the box (section 5: A to D) | "lets use 45 then" | The legs open 45° (22.5° each side), and the toes are pointed in every leg position, in the drawing and in 3D (`LEGS.spread` and `TOES` in `figure.js`) |
| 11. USPA for the English page (section 6) | "the current behavior for turning is ok, no need to change." | Nothing changed: both languages turn the same way |

### The two reviews

**First review (2026-12-23): 12 findings, all dealt with.**

- A graphics chip lost while the 3D jumper was starting left the page with no jumper at all. Now the drawing stays (`createLife` in `scene.js` ends everything in one place).
- The preparation froze the page in large pieces. Putting the rig on the person now pauses between pieces. Building the rig itself cannot be cut without changing the gear page's code (see the limits).
- A shader that fails without an error left an empty picture. Now the drawing comes back.
- A phone drawing 30 pictures a second could be called slow by chance. The limit went from 34 to 40 ms a picture, and a slow device now gives up the compass first, then pixels, then 3D.
- After "Selar menos" the scene never came to rest. Fixed: nothing is drawn while the jumper holds still.
- The fit relied on details of the gear page's rig that nothing checked. The bake now writes a shape print of each of the 28 worn parts into `jumper.json`, and a test compares them with the gear page: when a part's shape changes there, the test says to bake again.
- The tests only read the code as text. They now run the code that puts the gear on and the code that ends the 3D picture.
- A stopped 3D picture kept its memory. It is released now.
- The picture did not follow a change of the screen's pixels. It is checked at every picture drawn.
- The 3D jumper passed in front of the label "Vista de cima" and the compass ring. They are now a layer of their own in front (`.ff-over`).
- Two needless costs, at every picture and at every change of size, are gone.
- The two data files were not tied to each other. The data file now carries a check number and `jumper.json` names it; files from two different bakes are refused and the drawing stays. The README's `?v=` rule now names `data/jumper/`.
- Also from that review: a device found too slow was asked to download and try again on every visit. The page now remembers it, for the same `?v=` (for 14 days at first; one day since the second review).

**Second review (2026-12-23 and 24), in four rounds.** After each round the findings were corrected and the next reader started from the corrected code. Each round also planted bugs: one wrong line at a time in a copy of the code, to see whether the tests notice.

Round 1 could not break the main rule (the page always ends with either the 3D jumper or the drawing). It found four other things:

- Two long frames in a row were taken for a hopeless device, and the page remembered that for 14 days. Now what counts is the device's usual frame over about a second of movement (`speed.js`), and the page remembers for one day.
- No test could fail for the code that draws the picture: of 59 planted bugs the tests noticed 25. The tests now run `scene.js` and `view.js` as they are, on a stand-in page and a stand-in graphics chip (`tests/freefall3d-scene.test.js`, `tests/support/`).
- A note from the browser that the scene is in sight could arrive after the 3D picture had ended, and was still acted on. It is ignored now.
- Asking for the 3D jumper twice made two canvases. A second call now gets the first one's answer.

Round 2 found the four corrected, and could not break the main rule either. It found five new things:

- A good device that was busy for a few seconds (it has just woken up, a video call is running) could still lose steps, or the 3D jumper for the day. Now the watch goes by what the device has shown (`judge()` in `speed.js`). A device that has drawn the picture well is only busy when it gets slow: it takes two slow measures in a row (about three seconds of slow drawing at the very least) to lose one step, one step at a time, and nothing is remembered. Only a device that never drew the picture well is taken for a slow one and remembered for a day.
- The tests saw when a picture was drawn, not what was in it: of 44 newly planted bugs, 36 went unnoticed (a jumper drawn 52 times too small, one that never turns, a compass in the wrong corner). The stand-in chip now notes every picture: where on the canvas, through which camera, and the jumper's place, size, turn and body position. The tests measure that frame by frame against the drawing.
- One wait in the tests could hang for ever. Every wait now gives up after ten seconds and says what it waited for.
- A 3D picture ended from outside left the page believing 3D was still on. However it ends, the drawing comes back and 3D may be asked for again.
- On a Node older than 22.15 the scene tests are skipped, not failed. The README says so; the site's own Node is newer.

Round 3 (2026-12-23 and 24) had two readers: one played the part of a visitor's device, the other read the tests. Neither could break the main rule, and in 40,000 random runs of the slow-device rule nothing was remembered or lost that should not be. They found:

- **A defect in older code, which the published page has too.** Pause and Play pressed inside one frame (two quick taps on a phone that is slow to answer) started a second frame loop beside the first. From then on the page did all its work twice for every frame of the screen, and the speed watch measured nothing, so a slow device was never helped. The page now asks the browser for one frame at a time, whatever is pressed (`frameAsker` in `view.js`, used by `main.js`).
- "Never drew the picture well" was counted for each visit. A good device that was busy when a visit started (a reload while the phone is still busy) could lose the 3D jumper for the day. The page now remembers for the day that a device drew its picture well; such a device is only busy when it is slow on a later visit. When a visit ends with the drawing back, the page forgets that again, and the next visit is judged afresh.
- Two long frames at the wrong moment could still be taken for a hopeless device. Now only a measure with nothing but very long frames in it ends at once.
- A device that had drawn well and then became very slow (a frame every 0.6 to 2 s) waited 25 to 98 s for its drawing. It now waits 22 to 48 s.
- What the page remembers lasted a day from its last note, so up to 46 hours from the first. It now lasts a day from the first thing the page learned.
- Three small weak spots where the 3D picture ends: a page that ended the scene from inside its own ending was told again and again; a listener stayed behind when the first sizing failed; and the README and a comment promised a gentler rule than the code kept.
- The tests: of 57 newly planted bugs they noticed 27 (and 24 of the other reader's 28). Among those they missed: a trunk laid out backwards, a body a metre from its place, a person with no shape, a black jumper. Three causes. The body's position was only compared with the posing code's own report; the stand-in chip keeps no picture; and one test passed for the wrong reason (two clocks). Now the body is measured on its bones against the drawing's own points, in every position. The person's shape data, the pack's bending with the back, the altimeter's size, the light, the picture files and every CSS rule that can hide a jumper are checked. The stand-in was brought closer to the real 3D library in six places, and a Node too old for the scene tests now fails one test instead of skipping all of them without a word.

Planted bugs after round 3 (one wrong line at a time in a copy; a test must fail):

- The earlier lists hold 184 bugs. Five are no longer bugs: the rule they broke was changed on purpose, or their line is gone. Of the other 179 the tests notice every one.
- Round 3: the readers' files list 90 bugs (the tests reader counted 57 of its 62 in its report), of which three are no longer bugs, and 28 more were planted for this round's own corrections. Of these 115 the tests notice 114.
- The one they do not notice is a typing slip in the text of the sky's graphics program. No test without a graphics chip can see it. It was tried in a real browser, with the slip put into the program's text on its way to the graphics chip (`s3/checks/sky-slip.mjs` in the trial folder): the chip refuses the program, the page keeps its drawing, nothing is thrown and nothing is remembered about the device. The browser check of the normal page, which waits for the 3D jumper, is where such a slip is noticed.

One correction came out of that check itself: with the stricter rule for a measure that ends at once, a small branch of the speed watch no longer did anything (two older planted bugs in it went unnoticed, rightly). The branch was removed.

Round 4 (2026-12-24) had the same two parts again, on the corrected code.

The reader that played a visitor's device could not break any of round 3's corrections: the page's real script on a stand-in page through 90,000 actions (never two frame loops, never a dead one), 756 thousand random frames through the speed watch, some 420 played visits. It found nothing a visitor meets in normal use, and five small things:

- The documents said "about 12 s" for a good device that stays busy. That holds while its frames take up to a fifth of a second; with longer frames each step takes longer (about 22 s in all at half a second a frame, 48 s at two seconds). The README and the limits below now say so.
- Two pages open at once (two tabs, or both languages). The older one could write a lighter picture, or "off", over the other's note that the device draws well, and could stretch the day to 47 hours. Now a page reads what is stored before it writes: it writes nothing lighter over "draws well", and the earlier of the two first times counts. (This rule was not complete yet: see the read after round 4, below.)
- A canvas that cannot be given its size when its box changes, the page is zoomed or the window moves to another screen was not caught (reasoned, never seen). It now ends the 3D picture like any other fault, and the drawing comes back.
- One busy spell that covers two page views can still cost the 3D jumper for the day. It is left as it is and named in the limits below, with two ways to make it softer.
- Some sentences promised more than the code keeps ("once a day", "within seconds", "does not download again"). They are corrected.

The reader of the tests found no defect in the code. It planted 41 new bugs, of which the tests noticed 22. The 19 they missed showed three gaps, now closed:

- **Nothing ran the page's own script.** Its frame loop was only matched as text, so a loop that never moves, a Pause that does not pause, and a page that fails at its first frame all passed. `tests/freefall-loop.test.js` now runs `main.js` as it is on a stand-in page and compares every frame with `sim.js`: the start, Pause and Play, reduced motion, and how the 3D jumper is asked for.
- **The tests read bones, never a drawn point.** Skin torn from the bones, bones counted in another order than the data counts them, a body drawn 25 cm beside its bones and a rig 8 or 20 cm off the back all passed. Now every drawn point of the person and of the rig is measured (the 3D library's own sum for the point, against one made from the data file alone), the pack against the suit's back, and the gear against the cloth under it in every position. The chin straps must reach the chin cup, the fingers are measured, the collarbones may turn 15 degrees on the chest and no more, the neck must run as the drawing's does, and each joint is held to where this person's build puts it beside the drawing's point (the old allowances let shoulders pass that were 13 cm out of place).
- **The stand-in for the graphics chip drew a rig that was switched off, and its clock was the frames' own time.** It now leaves out what the 3D library leaves out, each picture is checked to hold the whole jumper, and a test gives the scene a clock that differs from its frames' times. A rule of the stylesheet that would lift the drawing above the 3D canvas is noticed too, and an assertion that could not fail was replaced.

The reader also named a test that only wrote the code's formula out again: the altimeter's size. Its band is now measured on what is drawn, against the sleeve under it. Two bugs planted for that (an altimeter standing 2 cm off the arm, and one sitting 1.5 cm beside the forearm's bone) went unnoticed before, and are noticed now.

Two things were found while those tests were written, and left as they are (see the limits below). The code opens the baked hand, where its comment said it curls the fingers: the comment is corrected and a test holds the hand the owner approved. And the altimeter's band is a round ring, while the loose sleeve under it hangs to one side: a test now holds the fit as it is.

After round 4 (2026-12-24, early morning) one more reader read round 4's two safety changes alone, because nobody but their author had read them. A second reader tried to refute each of its points.

- The guard round the canvas's sizing held in every case tried: each of the three events that can change the canvas's size, events that arrive while the 3D picture is ending or after it has ended, and the first sizing while the scene is still being made.
- The two-pages rule had a hole. It read the storage before it wrote a step down, and not before it wrote "drew well" or forgot it. The reader found six cases, and the second reader reproduced all six. None of them can happen with one page open. With two pages open: a lighter picture, drawn well, was written over the other page's whole picture drawn well (the device then kept the lighter picture for the rest of the day); a page that ended busy wrote its own lighter picture over the other's; a page's first good measure was not written; a page's own first time was lost after the storage had been emptied; a page that was behind wrote its heavier picture over the other's lighter one, or over "the drawing is back" (the 3D jumper was then downloaded again that day); and a page left open past the end of its day gave yesterday's lighter picture a new day.
- The rule was written again (`load3dLater` in `view.js`). The page keeps no copy of "drew well" any more: every message from the scene reads what is stored before it writes. What may be written over what is in the README ("A slow device"). Tests hold each of the six cases.
- The same reader then checked the new rule. The six cases are closed, by hand and through the real scene code. In about 3.7 million played sequences of two and three pages (random and enumerated, with the storage emptied, the clock moved, the storage refusing) it found two more rare cases: a page left open past the end of its day could still write yesterday's lighter picture where a second page had written something that day; and after a device's clock was set back by more than a day, what the page learned was written with a time that no page believes. Both are corrected with one line each. The reader had tried those same two lines on its own copies: in 180,000 random runs nothing else changed. Tests hold both.

The second reader reproduced both cases on the code as it had been read. It also ran the corrected code: neither case happens any more (0 in 500,000 and 0 in 150,000 random runs), and its own sequences for the six earlier cases give the same results as before those two lines. So the rule as it stands was checked by a reader who did not write it.

These two reads used about 1.09 million tokens (0.50 and 0.59 million) and took 41 and 53 minutes: far more than the 45 lines suggested, because each reader built its own stand-ins and played millions of sequences.

Planted bugs, on the final code and tests:

- Round 4 and the read after it: the round-4 reader's 41, and 56 more planted for the corrections and the new tests (five of them are wrong lines the last reader had chosen for its own checks). One of these 97 is no longer a bug (the page keeps no copy of the other page's note any more). The tests notice the other 96.
- The earlier lists were run again, with their bugs pointed at the lines as they are now. Of the first lists' 184, five are no longer bugs, and the tests notice the other 179. Of round 3's 118, four are no longer bugs, and the tests notice 113 of the other 114.
- In all: 388 of 389.
- The one they do not notice is still the typing slip in the text of the sky's graphics program, which only a real graphics chip can show (see above).
- The real-browser checks ran again on the final code: 23 cases, 66 checks, none failing. (In the case of a quick device, the page's note "the whole picture, drawn well" was written by the new rule, in a real browser's storage.)

### Known limits today

- With the head up in freefall, the back of the helmet touches the top of the container (it does on a real student too; here it sinks in a little).
- The trouser hems bulge a little over the heels.
- The fingers are relaxed in 3D and a plain dot in the drawing, so the air dots flow round a slightly different hand.
- The hand is nearly flat: the code opens the baked hand (each finger ends 1 to 9 degrees toward the palm, where the bake has 22), and the middle joints of three fingers end bent back by 8 to 10 degrees. At the size the jumper is shown, that is a pixel or two. It is the hand of the pictures the owner approved on 2026-12-23, so it was left alone; a more closed hand is a one-line change (`makeAfterPose` in `body.js`) and his to ask for.
- The altimeter's band is a round ring about the forearm's bone (4.8 to 5.2 cm from it), and the loose sleeve under it is not: it hangs to one side. There, folds of the cloth come through the band by up to 1.3 cm (10 of the 35 cloth points beside and under the arm); on the other side the band stands 1 to 1.5 cm off the cloth. At the size the jumper is shown that is about one pixel. It is the altimeter of the pictures the owner approved, so it was left alone; it will matter if stage D brings a zoom.
- Building the gear page's rig takes about a tenth of a second on a fast laptop, in one piece (longer on a phone): the page cannot answer during it. It happens once, after the first picture is on screen.
- Not tried: Safari and an iPhone, Firefox, a weak Android phone. The owner's phone test was on a strong phone, before the reviews' corrections. Read in the code only: Safari does not say when the browser is idle (the page waits a fifth of a second after loading instead) nor when the visitor saves data (so the 3D jumper is always asked for there). Firefox with "resist fingerprinting" turned on rounds its times to a tenth of a second: frames of 50 to 70 ms then pass for quick ones, and such a device keeps a picture that is not smooth.
- A device that really is too slow tries the 3D jumper again once a day: it loads the 3D files again (0.68 MB, less where the browser still has its copy) and has its drawing back some 4 to 8 seconds into the jumper's first movement, later if it needs more than a second for a frame. A device that is busy at the very first measure the page ever takes of it that day is taken for a slow one, for that day: at the start no measure can tell the two apart. One day is `KEPT_DAYS` in `js/freefall/view.js`, and the owner's to change.
- A page opened after the page has noted that the device draws the picture well does not count a busy start against it. But that note is dropped when a visit ends busy, with the drawing back. A reload during the same busy spell is then judged like a device the page does not know, and can end with the drawing for the day: one long busy spell that covers two page views can cost a good device its 3D jumper until the next day. Two ways to make this softer, if the owner wants: drop the note only after two such endings, or keep "the drawing for the day" for less than a day on a device that drew well that day. It is left as it is.
- Where the browser cannot do 3D at all, nothing is remembered: each visit loads the 3D scripts (about 0.26 MB compressed, less where the browser still has its copy) before it finds out, and keeps the drawing.
- What the page remembers lasts a day by the device's own clock: a clock that is set back makes the day longer by as much, up to one day (a note from more than a day ahead of the clock is not believed, and the page starts afresh). Where the browser's storage cannot be written, nothing is remembered and each visit finds out again.
- Two pages open at once (two tabs, or both languages) share what is remembered, and each reads it before it writes. Two things were only read in the code, not tried: another page writing in the microseconds between a page's read and its write, and a page that comes back from the browser's back/forward cache (it behaves like a page that was left open). Pages of two releases of the site open at once each read only their own notes.
- A device the page does not know yet that freezes for two to three seconds right when a measure starts (nothing but frames longer than half a second, beginning in the measure's first half second) is taken for a hopeless one; so is one with two gaps of more than five seconds in a row. Both are rare, and cost one day.
- A good device that stays busy has its drawing back after about 12 s while its frames take up to a fifth of a second, and later with longer frames (about 22 s at half a second a frame, 48 s at two seconds, more than a minute at three), for that visit. The picture does not step up again within a visit; the next visit starts with the picture the device could draw, and is judged afresh.
- A screen that shows only 24 pictures a second (some TVs) ends at the lightest 3D picture: the compass as a drawing, and fewer pixels.
- Where the browser cannot prepare the graphics programs in the background (seen with software drawing), the first picture, which is not shown yet, takes one longer piece of time.
- A graphics context that the browser gives back after it was lost is not used: the drawing stays until the page is opened again.
- The single steps (compass only, then fewer pixels, then the drawing) were seen one by one in a real browser for a busy device. For a device that is slow from the start they were seen only together there; tests that play slow devices cover each of them.
- The browser checks live in the trial folder and are run by hand; the tests in the repository do not open a browser. Their stand-in for the graphics chip keeps no picture: colours, light and the graphics programs themselves are seen only in the browser checks.
- Red and green: the cutaway handle's red and the suit's green are about equally bright, so a reader who does not tell red from green sees the handle less clearly than on the blue suit. A lighter or bluer green would help; the owner chose the colour, and it is his to change.

## 1. Goal

The owner's request: the simulator's jumper should "look more professional and not so much sketchy… so skydiving schools can use it to teach". Two things follow from it: the positions must be the ones an instructor teaches, and the jumper must look like a student wearing real gear.

## 2. What the review found

**The look.** The jumper is a stick figure: its skeleton is already 3D, but it is drawn flat, as 13 lines of fixed width, 4 circles and 1 rectangle in flat colours, with shoulders, hips, hands and feet only as lines and dots. The gear is a symbol (a dark circle, a dot, a rectangle): it is not the student of "Equipamento em 3D". From the side, the far arm and leg sit exactly behind the near ones until the jumper turns. As the jumper turns, parts jump in front of each other again and again (the stacking order changes in more than 200 of the 360 degrees of a full turn). On the dark sky the helmet and container almost vanish; on the light sky the hands, boots and visor do. On a small phone the jumper is about 130 px long and the top view 42 px.

**The body's measures** (against Drillis and Contini's average adult): arms clearly too short (15% to 30%, depending on how the hand, drawn only as a dot on the wrist, is counted), legs about 15% too short, torso about 20% too long.

**The positions, against the CBPq AFF handbook** (PDF pages; PDF page = printed page + 2):

| Position | Handbook | Simulator before stage 1 |
|---|---|---|
| Box, arms | "Os braços 90° com o tronco, o antebraço 90° com o braço" (p. 23) | Upper arms 30° ahead of the shoulder line, elbows 123°; the 90°/90° shape only under "Braços para trás" |
| Box, head | "com a cabeça para cima" (p. 23), "referência no horizonte" (p. 29) | Visor about 30° below the horizon, never moves |
| Box, arch | Side view (p. 24): the hips are the lowest point | Lowest point at mid-torso |
| Esticar as pernas | "esticar totalmente ambas as pernas" (p. 58) | Knees still bent 20° |
| Curvas | "1) Olhar na direção que se deseja girar; 2) Descer o ombro, torcendo o troco [as printed] inteiro, sem alterar o resto da posição. Todos os Ângulos da “Box” devem permanecer os mesmos." (p. 57) | Whole body, legs included, rolls 16° as one block; the low arm is pushed further down; the head never looks |
| Selar menos | "Desselar": "projetar o CG para cima… tende a virar do dorso" (p. 25) | A flat body that falls slower and rocks slightly |

**What "professional" looks like.** Of 20 sources looked at, 13 teach belly body position and none uses a 3D person that looks like a photo. The handbook draws a faceted 3D mannequin in four views (frontal, lateral, superior, perspectival) with angle marks and wind arrows; USPA's training videos use simple 3D people with real proportions, real gear and plain faces. No site was found that lets a student change arms and legs and see the effect.

## 3. The owner's decisions (2026-12-15)

1. **Box arms**: "It doens't need to be 90/90. The arms can be a bit streched foward". So they were left as they are (30° ahead of the shoulder line).
2. **"Braços para trás"** stays as it is: the rest position has the arms a little forward so there is room to pull them back.
3. **Turns**: "Look first, yes. Then lower the arm (and bring the other arm up, so they always keep a 180 degrees between tham). Do not twist the torso. Legs unchanged."
4. **"Selar menos"**: "keep the behavior from the current freefall simulator".
5. **English page following USPA**: undecided; he asked for a list to compare (section 6).
6. **The 3D stages' extra download** is fine "if we can keep the page loading quickly, and have the freefall simualtor loading async after".

Decided without a question, as announced to him: "Esticar as pernas" becomes fully straight; the knees stay at 45°; the head looks at the horizon; his Portuguese texts stay until he changes them.

## 4. Stages (the list of 2026-12-15; replaced by "Stages from here" at the top)

Each stage is shown to the owner before the next starts. New or changed texts go to him as a list first. Every commit and push needs his explicit OK.

1. **Correct today's drawing** (no extra download): the body's measures, the hips as the lowest point, the head up, straight legs, the owner's turn, and the scene's first picture written into the page. It stays afterwards as the first picture while the 3D loads, and as the backup for devices without 3D (about 3 in 100).
2. **The 3D jumper on a trial page** (nothing on the site; done twice: the three bodies of 2026-12-16 were turned down on 2026-12-23, see the top): the same student as "Equipamento em 3D" (orange open-face helmet, goggles, radio, altimeter on the left wrist, the rig), built in code, with a new body (real shape, shoulders, hips, hands, shoes, smooth joints). The look first, on the box and the three hardest positions (strong arch, legs tucked, arms back in a turn), in the handbook's four views, light and dark, at phone size, in two or three suit colours, with a free ready-made body beside the code-built one. If the look is not approved, the plan stops here and the site keeps the corrected drawing.
3. **3D on the real page**, same side view and buttons: loaded after the page is ready (decision 6), with the drawing shown until then, a pause when off screen, a full-screen button, and speed checks.
4. **Views and scene**: buttons Lateral, Superior, Frontal and Perspectiva; something to see movement against (a horizon, a cloud layer or a second jumper, compared on the trial page); air in 3D; a bigger jumper on phones.
5. **Teaching aids**: arrows like the handbook's for relative wind and direction of movement, a faint copy of the box behind the current position, angle marks to switch on. 3D objects, none yellow.

Not in this plan: exit, circle of awareness, practice pulls, the pull, hand signals, track.

## 5. Stage 1 as built

- `js/freefall/figure.js`: the body's sizes (`LENGTH`) in an adult's proportions; the torso rises from the hips to the shoulders (`TORSO`), so the hips are the lowest point, and arching more pushes them down; the head is up and the visor level with its middle (`HEAD`); the container lies on the back (`RIG`); stretched legs are straight; in a turn the two arms tilt 25° together (`TURN_ARM_DEGREES`: one down, the other up, the angle between them unchanged) and the head looks that way, while the torso, the legs and the body's level don't change. The visor is stacked with the helmet (on it while the face is toward the camera or side-on, under it once turned away, and always under it in the view from above), so the two no longer blink against each other: the visor changes sides twice per full turn (12 to 22 times before), and a figure at rest keeps it where it was while the body rocks. `figureMarkup()` writes the figure as text.
- `js/freefall/sim.js`: `follow()` moves the drawn body toward the buttons' position; in a turn the head looks first (0.3 s), and the arms move, and the turn starts, only then. `frameSeconds()` is the time a frame covers (never less than none, never a long gap), `advance()` is one frame of the page, and `resetState()` is the neutral-position button: back at the start at once, with nothing left of a turn in progress (before, the jumper ended about 17° off its heading).
- `js/freefall/view.js`: `sceneMarkup()` is the scene's first picture; the compass ring is a little bigger and the jumper in it a little smaller (`COMPASS`), so the longer body stays clear of the ring in every position.
- `scripts/build-pages.mjs` writes that picture into `freefall.html` and its English copy (`data-freefall-scene`).
- Tests: the turn, the proportions, the hips, the head, the visor's place on the helmet, the container, the compass, the order of a turn (also as the page runs it), the reset, and that the page's picture, and a turn drawn live, are what the script writes.

**The review of 2026-12-16** (four reviewers: code, positions, the page in a browser, the manuals' quotes) found nothing wrong for a student, and no blocker. Corrected after it: a time step that could run backward for one frame, the visor blinking against the helmet, the reset, the compass margin, tests for what was not guarded, and the wording of sections 2, 3, 6 and 7 here.

Open after stage 1:

- Closed on 2026-12-23: the turn texts (section 7) are approved and in the page.
- Closed on 2026-12-23 ("lets use 45 then"): the legs in the box. Four choices were drawn for the owner on 2026-12-16 (A as built, B toes pointed, C toes pointed and 45°, D toes pointed and knees at shoulder width), because the feet were hooked (78° to the shin) where the handbook's side view and USPA ("toes pointed") show them pointed, and the legs opened 56° (28° each side, knees 1.6 times the shoulders' width), where the handbook's top view marks 45° (knees 1.4 times the shoulders) and USPA says knees at shoulder width (24° in this drawing). Now: 45°, toes pointed.
- "Look first" is in the model and in the timing, but from the side the near forearm covers most of the visor (as in USPA's own drawing of the neutral position), so the head's turn is hard to see until the arms move. The 3D stages' front and top views are where it will show.
- Going straight from one turn to the other, the jumper starts turning the new way after about 0.6 s (0.15 s before) and the arms settle after about 0.9 s (0.4 s before): the head crosses first. It follows from "look first".
- The two times per full turn that the visor still changes sides of the helmet are each a jump in one frame, from the whole visor to a thin edge of it. Left for the 3D stages.
- Whether the body should also bank a little in a turn (today it stays level, as the owner's words say).
- The colours on the dark sky (left for the 3D look).
- Site-wide, not from this stage: on screens 56rem and wider the top bar is added by the script, so every page moves down 65 px when it appears. On this page the jumper is now already drawn when that happens. Writing the bar into the pages at build time would end it.
- Older than this stage, and harmless: two presses of Pause within one frame (a script can do it, a person cannot) start a second drawing loop; the jumper's speed doesn't change.

## 6. CBPq and USPA side by side (for decision 5)

USPA: Skydiver's Information Manual 2026 (PDF page = printed page + 3). It never says "box": it says "neutral body position".

| | CBPq handbook | USPA SIM 2026 | If the English page followed USPA |
|---|---|---|---|
| Neutral, arms | "Os braços 90° com o tronco, o antebraço 90° com o braço" (p. 23) | "upper arms positioned 90 degrees or less from the torso and relaxed", "elbows bent 90-120 degrees and relaxed" (p. 19) | USPA doesn't say where its angle is measured. Measured at the armpit (the likelier reading), its upper arms are on the shoulder line or further back toward the hips, never ahead of it; the simulator's are 30° ahead (120°). Measured from the head side, the simulator's 60° would already fit. Elbows: USPA 90° to 120°, the simulator 123°. The handbook's 90°/90° is inside USPA's range |
| Neutral, legs | "as pernas abertas, formando um ângulo da largura dos ombros", "os joelhos dobrados a quase 45°" (p. 23) | "knees at shoulder-width apart", "legs extended slightly, knees bent 45 degrees, toes pointed" (p. 19) | Toes pointed (the handbook's pictures show them pointed too; only the drawing hooks them). Legs: USPA says knees at shoulder width (24° between the thighs in this drawing); the handbook says legs "da largura dos ombros" but its top view marks 45° (knees 1.4 times the shoulders); the drawing has 56° (1.6 times) |
| Neutral, head and arch | "selado com a cabeça para cima" (p. 23) | "hips forward with back arched", "chin up" (p. 19) | Nothing |
| Forward | "encolher os braços para trás e/ou esticar as pernas" (p. 25); "esticar totalmente ambas as pernas" (p. 58, in the chapter "Nível VIII – Pós Graduação"; Level V asks for an approach "esticando as pernas", p. 53) | Legs only: "extend your legs with your toes pointed while keeping your arms in a neutral position" (p. 35); "Use your legs for forward movement, keeping your arms neutral" (p. 85) | "Stretch legs" stays. To move forward USPA keeps the arms neutral (Categories B and G). Arms swept back come only later: in the track ("sweeping your arms back slightly", Category F, p. 76) and the delta dive ("sweep your arms back and up slightly", Category H, p. 96) |
| Backward | "esticar os braços para frente e/ou encolher as pernas e/ou selar o peito mais que o joelho" (p. 25) | Not found as an exercise of its own for students. Arms forward is how to stop: "Stop by briefly extending both arms and pushing down slightly" (p. 85). Category H names "the body positions for back and up movement" when stopping a dive (p. 97), without teaching to move backward | "Tuck legs" and "Reach arms forward" as ways to go backward are CBPq's |
| Fall faster | Not said (arching gives "melhor aerodinâmica e estabilidade", p. 24) | "pushing your hips forward, raising your chin, and lifting your shoulders and knees to spill air" (p. 86) | Nothing: "Arch more" already agrees |
| Fall slower | "Desselar" is unstable: "tende a virar do dorso" (p. 25) | A skill: "rounding your spine, widening and dropping your knees, cupping your shoulders and chest, and extending your arms and pushing down slightly. Your legs will remain neutral." (p. 86) | "De-arch" would take USPA's shape, and stretched legs would leave the slow-fall tip |
| Turns | "1) Olhar na direção que se deseja girar; 2) Descer o ombro, torcendo o troco inteiro, sem alterar o resto da posição." (p. 57, in the chapter "Nível VIII – Pós Graduação"; the AFF levels ask for turns from Level IV without writing how) | "Find a point ahead on the horizon as a primary heading reference"; "level shoulders"; "Start by pressing one elbow down from the shoulder joint only. Press your arm down no more than 45 degrees. Maintain a neutral leg position during the turn." (p. 52) | Little: the owner's turn already has no twist and neutral legs. USPA presses one elbow down and doesn't say to raise the other, or to look into the turn |
| Stopping | Asked from Level IV ("Iniciar e parar curva de 90º", p. 52); no method written | Start, coast, stop: "Your momentum will continue to turn you while you are neutral, much like your car continues to go forward after taking your foot off the accelerator"; "Stop by countering the turn in the opposite direction" (p. 52). The same for moving forward (p. 85) and up or down ("if needed, stop by applying movement in the opposite direction", p. 86) | The largest change: the jumper would keep turning (and moving forward, up or down) for a while after a button is released, and the opposite button would be what stops it promptly |

## 7. Texts for the owner to review (stage 1)

The drawing shows the turn as he teaches it, and three texts in each language described a shoulder going down. The owner approved these suggestions on 2026-12-23 ("looks good"); they are in the page:

| Text | Before | Now |
|---|---|---|
| `freefall.explain.dipLeft` (pt) | Ombro esquerdo abaixo: o ar escapa pelo lado esquerdo e você gira para a esquerda. | Olhe para a esquerda, depois abaixe o braço esquerdo e levante o direito, sem torcer o tronco: você gira para a esquerda. |
| `freefall.explain.dipRight` (pt) | Ombro direito abaixo: o ar escapa pelo lado direito e você gira para a direita. | Olhe para a direita, depois abaixe o braço direito e levante o esquerdo, sem torcer o tronco: você gira para a direita. |
| `freefall.how.items.4` (pt) | **Curvas**: abaixar um ombro faz o corpo girar para aquele lado. | **Curvas**: olhar para o lado da curva, abaixar o braço desse lado e levantar o outro faz o corpo girar para aquele lado. |
| `freefall.explain.dipLeft` (en) | Left shoulder down: air spills off your left side and you turn left. | Look left, then lower your left arm and raise your right, without twisting your torso: you turn left. |
| `freefall.explain.dipRight` (en) | Right shoulder down: air spills off your right side and you turn right. | Look right, then lower your right arm and raise your left, without twisting your torso: you turn right. |
| `freefall.how.items.4` (en) | **Turns**: dipping a shoulder turns your body that way. | **Turns**: looking that way, then lowering the arm on that side and raising the other, turns your body that way. |

The suggestions say "abaixe … levante", which a reviewer found more usual in Portuguese than "desça … suba" ("descer o ombro" is the handbook's own verb). The other texts on the page say what the air does, which these suggestions don't. The words are the owner's.

Also his to decide: the source line (`freefall.how.ref`) cites PDF pages 22 to 25 only, and the handbook's turn and forward movement are on pages 57 and 58.

## 8. Costs and risks of the 3D stages (updated 2026-12-23, after stage C)

- **Download**: measured: 0.68 MB compressed on a first visit: the person's data 299 kB (`jumper.bin.gz`), skin picture 94 kB, eyes and eyebrows 36 kB, the 3D library 200 kB (the same file the gear page uses, so a visitor who saw that page already has it), the gear page's model code 27 kB, the simulator's own 3D code 24 kB. All of it loads after the page is ready and usable. The estimate of 2026-12-15 (30 to 40 kB for a jumper built in code) no longer holds: a realistic body and a real suit are heavier.
- **How it got smaller (stage C)**: the data file's numbers are stored as small steps from one to the next, with the triangles in walking order, before compression (`js/freefall/3d/pack.js`): 462 kB became 299 kB. The skin picture keeps only the head, neck and hands (the suit and shoes hide the rest): 158 kB became 94 kB. More is possible (a smarter coding of the triangles, about 50 kB), at the cost of more code.
- **GitHub Pages and the data file**: Pages cannot be counted on to compress a `.bin` file by itself (not checked on the live site). So the file is published already compressed (`jumper.bin.gz`) and the page opens it (`DecompressionStream`, in every current browser); `jumper.bin` holds the same numbers for a browser that cannot (769 kB). Checked in the browser both ways. To confirm on the live site after publishing.
- **Waiting**: on a slow mobile connection the 3D jumper will come several seconds after the page; the drawing shows until then.
- **Speed**: 203 thousand triangles move with the skeleton (128 thousand are the rig). 60 frames a second on a laptop; fine on the owner's Samsung S26. The page measures its own speed and steps down within seconds (`speed.js`): the compass back to its drawing, then fewer pixels, then the whole drawing back, and it remembers that for one day; tests play slow devices, and devices that are only busy for a moment, through it. If phones turn out too slow, a lighter rig must come from the gear page's own code (an option of `buildRig()`), never from a second drawing.
- **Gear page files**: `js/gear3d/model.js` is used as it is. Nothing in it changes, so the gear page cannot be affected. A change to the rig's shape there needs a new bake of the person (see "How the rig gets on the person").
- **Licence**: the suit is CC-BY (Elvaerwyn). The page carries a visible credit line (section 9). Everything else is CC0 or ours.
- **Look**: a realistic face can look odd close up (eyes, skin under hard light). The helmet and goggles cover most of it, and the simulator shows the jumper small.
- **Tools**: no 3D editor was needed (Blender is not installed and was not used); the whole bake runs in Node, with macOS's `sips` for the pictures.

## 9. Texts for the owner to review (the 3D jumper)

One new line at the end of the page's "Como usar" list, after the source line (`freefall.how.credit`). The suit's licence (CC BY) asks for the author's name, the licence, and a note that the work was changed. The owner approved these texts on 2026-12-23 ("ok"); they are in the page:

| Language | Text |
|---|---|
| pt | Paraquedista em 3D: corpo, rosto e tênis do projeto MakeHuman (domínio público, CC0); macacão de Elvaerwyn, do pacote [suits03](https://static.makehumancommunity.org/assets/assetpacks/suits03.html) da comunidade MakeHuman (licença CC BY), adaptado para este simulador; equipamento da página [Equipamento em 3D](equipamento). |
| en | 3D skydiver: body, face and shoes from the MakeHuman project (public domain, CC0); jumpsuit by Elvaerwyn, from the MakeHuman community pack [suits03](https://static.makehumancommunity.org/assets/assetpacks/suits03.html) (CC BY licence), adapted for this simulator; gear from the [3D gear](equipamento) page. |

The licence is given as "CC-BY" with no version number, both in the suit's own file and in the pack's list.

## 10. Where the person's source files came from

The list is in the repository now: `scripts/jumper/sources.mjs` names each of the 16 files with the address it is downloaded from, its size and its SHA-256 fingerprint, and `node scripts/jumper/fetch.mjs` downloads them into `.jumper-sources/` (never committed). A file whose size or fingerprint differs is not written, and the bake opens no file that is not on that list.

- **MakeHuman's Blender add-on MPFB2** (github.com/makehumancommunity/mpfb2; its data files are CC0, see its LICENSE.ASSETS.md): the base body, the body's shape (young male), the "game engine" skeleton and its weights. Four files, read at the commit `30c159e4632ce72a6c0c6ec9650987cf432608cc` (2026-12-20), under `src/mpfb/data/`.
- **The pack "makehuman_system_assets"** (CC0), files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip: skin, eyes, eyebrows and the shoes' shape. Ten files.
- **The pack "suits03"** (CC-BY, Elvaerwyn), files.makehumancommunity.org/asset_packs/suits03/suits03_cc-by.zip: the suit. Two files.

The two packs are large (the larger about 280 MB); `fetch.mjs` reads only the wanted files out of them. Checked on 2026-12-23: every file downloaded again from these addresses had the size and fingerprint written down on 2026-12-22.

Not read by the bake: the suit's and the shoes' own pictures (logos and brand marks), the other skins, the racing suit (same pack, same author), and the other packs looked at.
