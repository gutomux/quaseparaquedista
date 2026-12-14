# QuaseParaquedista.com.br

Free skydiving tools for people who have never jumped, students and experienced jumpers, in **English (en_US)** and **Brazilian Portuguese (pt_BR)**:

- **Every page** has the same navigation, built from `MENU` in `js/nav.js`: on a phone, a ☰ menu at the top right with names only (no descriptions), a yellow icon per item, Início on top and four titled groups (Ferramentas, Cantinho de Estudo, Guias, Sobre Nós), the page you are on highlighted with "Você está aqui", the page behind dimmed, and a PT | EN switch at the end (on a screen shorter than the menu, it ends at the bottom edge and scrolls inside); on a computer (56rem and wider), a top bar fixed while scrolling, with the site name (goes home), Ferramentas ▾ (a dropdown with the five tools), Cantinho de Estudo, Guias, Sobre Nós and PT | EN. The language choice is remembered on the device. The material pages show a "QuaseParaquedista › Materiais de instrução ›" trail above their title.
- **Every page** ends with the same site footer (`mountSiteFooter` in `js/nav.js`, like the menu): the name, buttons for About us, the suggestion form and Instagram, and "Feito por paraquedistas, para paraquedistas." Above it, each page keeps its own disclaimer, a quiet ⚠ note.
- **Welcome page** (`index.html`): cards linking to each tool right below the welcome text (a test checks that every tool in the menu has one, in the menu's order), then who the site is for (each card linking to the tool that fits) and the disclaimer.
- **Glossary** (`glossary.html`): a searchable glossary of skydiving terms and acronyms. Below the search, every entry is listed from A to Z with its definition (and its name in the other language), so each one is in the page for readers and for search engines; a term opens its card. `npm run build` writes that list from `data/glossary.json`, so run it after changing an entry.
- **Wing load** (`wingload.html`, from the menu and the welcome page): the "Carga alar" definition (read from its glossary entry), the calculator and the CBPq limits table, the same pieces as the glossary entry, which keeps its own calculator; the page has no link to the glossary. Script: `js/wingload.js`.
- **Freefall simulator** (`freefall.html`): how body position changes a jumper's flight.
- **Navigation simulator** (`navigation.html`, "Landing pattern simulator" in English): plan and fly the landing pattern (holding area, points A, B and C, final approach), the CBPq's on the Portuguese page and the USPA's on the English page, with left/right taps and the flare, then get a landing report. The report can be shared as an Instagram story: a preview of a 1080 × 1920 image styled like a game's results screen (a sky photo, `images/instagram/backgroundImage-web.jpg`, a smaller copy of `backgroundImage.png`; at the top the address and "Simulador de navegação" in white Space Mono, then a blank line; a rank in its tier color, Lendário ≤ 5 m, Épico ≤ 10 m, Raro ≤ 20 m, Quase! beyond, with the distance under it; the pattern flown from above; and badges. A sharp turn below 300 ft or letting go of the flare makes it "Morridinha de leve pra sempre!" whatever the distance: the mistake shows in red above the rank, the rank is white, and the picture `images/instagram/morridinhadeleve.jpeg` replaces the map), then Share (the phone's share menu, where Instagram is) or Download.
- **3D gear** (`equipamento.html`, "Equipamento em 3D" under **Ferramentas** and on the welcome page; published in stages, starting with the rig and its flaps): a jumper wearing a student rig in 3D (Three.js), built in code from simple shapes like the 3-ring drawings (`js/gear3d/model.js`), its shape based on the UPT Vector SE as seen in UPT's 3D configurator (a reference only; nothing of it is copied): one container (the reserve in its top part, the main in its bottom part), thin at the top and deep low down, ending just above the hips, its back rolling over at the top edge, with the AAD's control unit there in the middle; on each side a padded yoke that rises out of the top of the container, comes over the shoulder and widens into the chest pad; padded hip straps and leg cuffs; adjustable main lift webs; and 3-ring releases assembled as on the 3-ring guide's drawings, laid along the yokes with the risers (`rail` and `layAlong` in `model.js`), the large ring shaped as on the Vector SE (broad and flat, with a round opening and, below the crossbar under it, a slot for the main lift web), and the yellow RSL release beside the right one. A test checks that no part goes into the jumper, with the flaps closed or open. Turn it any way (drag; pinch or mouse wheel to zoom; two fingers to move), hover over or tap a part to see its name (a cyan outline, never yellow, since the cutaway cable is yellow; the rest fades back but stays solid), and open the flaps of a gear check: the main and reserve pin covers (the reserve's opens up, the main's down, from where it is sewn on; the main's a shade darker, so its edges show; the main pin curved, on the bridle; the reserve pin straight, a ring at its top, on its ripcord cable, with the rigger's seal, the RSL's lanyard tied to the ring at the pin's top and the Skyhook's tape, all to be seen through the reserve flap's clear window; under the reserve pin cover, the reserve's closing flaps as in the owner's photo, the left and right side flaps closed first and the top flap over them, a shade darker, sewn on under the top tape, its tip just under the pin's end, with the cable and the RSL lying on it and the Skyhook going in under its edge, the side flaps' edges meeting just under its tip; each loop out of its grommet; under the main pin cover, the main's closing flaps as on a real rig, the side flaps closed first and the bottom flap over them, its round tip on top at the pin, the loop through the three flaps' grommets; the bridle running from the main pin down the bottom flap and under the line where the main pin cover is sewn on, to the BOC: selected, its outline shows the hidden way). The handles hang from their cables: the cutaway handle's two yellow cables and the reserve handle's ripcord go up into housings under the chest pads and come out by the 3 rings, the reserve's going on over the left shoulder; the ripcord comes straight down out of its housing onto the D's top bar. The riser covers open onto the risers and the RSL. The AAD's control unit has its display, light and button. The altimeter, on the left wrist, is like the analog ones in the owner's pictures (`wristAltimeter` in `model.js`): an octagonal black case with a screw at each corner, the dial drawn on a canvas in thousands of feet (0 to 11, red up to 2,500 ft, yellow up to 3,500), the needle on 0 as on the ground, the knob that zeroes it, and a black strap round the wrist through the case's sides; its 0 points to the hand, as it's worn to be read in freefall, so on the standing jumper it reads upside down. Chosen, it is seen from 30 cm, so its dial can be read (a part can ask for its own `distance`); zooming in stops 25 cm from what you look at. The jumper also wears what students must have besides the rig (`helmet()`, `radio()` and `goggles()` in `model.js`): an open-face orange helmet, as in the owner's photos, a hard shell over the top and back of the head and over the ears, with a rubber trim, a hard chin cup and a pocket moulded into its left side for the radio, an ordinary walkie-talkie, whose black antenna comes up out of the top of the pocket (chosen, the radio shows through the shell; a test checks that only its antenna comes out); and clear goggles under the helmet's front edge, in a black frame that dips over the nose, their strap round the head under the helmet (a test checks it never goes over it). The info panel says what each part does and links its glossary entry; above it, a dropdown with every part, by group (`js/gear3d/parts.js`), selects parts too, and is the way in by keyboard. On phones and tablets (narrower than 62rem, where the page is one column), and in full screen, the explanation is a card over the bottom of the 3D view instead, where the eye already is (below the view, the panel went unnoticed on a phone): the part's group and name, its text cut to three lines with "Ver mais", its buttons, and a ✕ that closes it (opening or closing a flap from the card closes it too, so the flap and what's under it show in full). A part tapped on the model slides, without turning or zooming, into the space above the card, and the camera then turns round it (`center` and `setInset` in `viewer.js`). Switches: names on the model and the jumper. As a student rig, it has main lift web adjusters. A part can be linked as `equipamento#<part id>`. Positions and names follow the CBPq AFF handbook (PDF pages 18, 19 and 21) and the USPA SIM (PDF page 16). Three.js is a pinned bundle, `js/vendor/three-0.187.0.min.js` (MIT; its license is beside it), made by `node scripts/build-three.mjs`. The next modes (opening of the main, cutaway with RSL and MARD, reserve, AAD, inside and exploded views, games) will be published one stage at a time; their plan is in `docs/plan-equipamento-3d.md`.
- **Training materials** (`materiais-instrucao.html`; its pages show a "Materiais de instrução ›" trail, and the videos page has shortcuts to each level): the CBPq AFF handbook (`apostila-aff.html`) and emergency review (`revisao-emergencias-aff.html`) shown inside the page straight from the CBPq site (no copies are stored here), and videos of AFF levels I to VII (`aff-videos.html`). The list has two tabs, **CBPq (Brasil)** and **USPA (EUA)**, kept in the address (`materiais-instrucao#uspa`); with no tab in the address, Portuguese opens on CBPq and English on USPA. The USPA tab links the Skydiver's Information Manual and the USPA downloads page (they open on uspa.org, which forbids showing its pages inside other sites) and the **Skydiver Update** page (`uspa-update.html`), which shows the latest issue through Google's viewer and links to all issues.
- **Traveling with your rig** (`traveling.html`, "Viajar com paraquedas" under **Guias** in the menu): how to fly with your own parachute, carry-on or checked, the AAD (CYPRES, Vigil, MarS M2) in the X-ray, documents to print, the security checkpoint, gear, a checklist and the sources. The documents list and the checklist are real checkboxes (tap the box or its text); `js/checklist.js` remembers the ticks on the device, and a **Desmarcar tudo** button under each list clears it. All its text is in the i18n files under `travel`, with bold and links written as described in "Editing interface text". Styles: `css/guide.css`.
- **3-ring release** (`tres-argolas.html`, "Sistemas de 3 argolas" under **Guias** in the menu): what the 3-ring release is, its parts (labelled drawings of the assembled release from the front and from behind, with the cable, housing and handle), why it matters, and how the force drops ring by ring, following Bill Booth's own figures (two 10-to-1 levers and the loop as a 2-to-1 pulley, 200 to 1), with a drawing per stage (the release seen from the side, where the middle and small rings are levers resting on the ring below: in blue the force coming in, in red what holds it, for 45 kgf on a riser), a calculator (`js/tres-argolas.js`: pick the force on one riser and see what each stage holds), Aerodyne's measured figures for mini rings and a YouTube video of a release letting go in slow motion. Also the assembly: an animation of the four steps (`images/tres-argolas/montagem.gif`, with a still, `montagem.png`, for people who turn animations off), then the steps drawn one by one, each with a red arrow for the movement and the part's starting position dashed, with a close-up side view between steps 3 and 4 (the loop going through the riser to the back, the cable through it; the animation turns the riser to its side there too) and a link to the FAA handbook's photos. Then the sources. The animation `images/tres-argolas/3ring-release-animation.gif` is by Acodered on Wikimedia Commons, under CC BY-SA 3.0, used unchanged and credited under it on the page. Texts under `threeRing` in the i18n files; styles in `css/guide.css` and `css/tres-argolas.css`. The drawings of sections 2, 4 and 5 are made by `scripts/draw-tres-argolas.mjs`, from one shared geometry based on the FAA photos and Booth's manual (section 4's side views sit the rings as tight as on a real riser, so the levers show): change them there and run `node scripts/draw-tres-argolas.mjs`, which rewrites them in the page between its `<!-- drawing:… -->` markers (a test checks the page matches, and that the rings are drawn resting on each other, never linked: what goes through each ring is webbing). The animation is made from the same drawings: after changing them, also run `node scripts/animate-tres-argolas.mjs` (it needs Google Chrome, which draws each frame); the GIF carries a fingerprint of its frames, and a test says when it needs remaking.
- **AAD guide** (`aad.html`, "DAA" in Portuguese and "AAD" in English, under **Guias** in the menu after the 3-ring guide; the 3D gear's AAD links to it): what an AAD is (its three parts, and drawings of the reserve's part of the container, cut through, as the cutter cuts the closing loop and the spring pilot chute jumps out), why it matters (USPA's figures: then-and-now bars of the share of US deaths from not opening, the lives saved in 2021 and 2022, the three no-pull deaths of 2025, then the CBPq rules and the makers' own save counts), how it decides (and that it only works once the plane has climbed: 1,500 ft for a CYPRES, 1,000 ft for a Vigil, 1,475 ft for an M2, more for Tandem), the modes of the CYPRES 2, the Vigil Cuatro and the M2 Multi (a table, a column per brand; on a phone, a block per mode), how to switch it on and off (the four clicks; a box per brand), the gear check (the control unit on and off), when to reset it, the offset, landing with the plane, service and the cutters' lives, and what it can't do. Then the sources. Every number comes from the manuals, the CBPq sporting code and USPA, with the source named on the page; the plan is `docs/plan-daa.md`. **Units:** a switch under the contents (and another under the chart) shows every altitude in feet or meters and every speed in km/h, mph or m/s, feet and km/h unless the reader picks others (`js/units.js`, remembered on the device; see "Editing interface text"). **The chart** (`js/aad.js`): the last 3,000 ft of a jump read like a timeline, altitude across (3,000 ft on the left, the ground on the right) and speed of fall up the side, so the line drops when the jumper slows down. A red box in the top right is where the chosen brand (CYPRES 2, Vigil Cuatro or M2 Multi) and mode fires (low and fast at once); five jumps fly across it (normal, no pull, partial malfunction, low pull, low turn), with each part of the line named (queda livre, velame aberto, curva, dois velames…). Under it, the rule as two lights, "Abaixo de …" and "Mais rápido que …" (`checks`): live while the jump flies, then stopped on the moment that decided it, where it fired or the closest it came (`decisiveMoment`, marked on the line); then the outcome in words. Behind it, the manuals' rules for each mode (`BRANDS`, `checks`, `firesNow`) and a simple model of each jump (`simulate`): tests check that a normal jump never fires it, a no-pull is caught by every mode at its altitude, only the modes for students catch a partial malfunction and only Speed, Xtreme and Canopy Piloting let a hard turn through, that the lights are the same rule, and that the modes table says the same numbers. The jump flies once when the chart first comes into view, and again with **Ver de novo**; with reduced motion it is shown finished. Texts under `aad` in the i18n files; styles in `css/guide.css` and `css/aad.css`. The drawings are made by `scripts/draw-aad.mjs`: change them there and run `node scripts/draw-aad.mjs`, which rewrites them in the page between its `<!-- drawing:… -->` markers (a test checks the page matches).
- **RSL guide** (`rsl-skyhook.html`, "RSL, Collins e Skyhook", in the menu as "RSL e Skyhook" under **Guias** after the AAD guide; the 3D gear's RSL, RSL release and Skyhook link to it): what the RSL (also called Stevens), the Collins lanyard and a MARD (the Skyhook) are, how they came about (a timeline in the sources' order: the RSL in 1964, the 3 rings in 1976, RSLs as standard in 1990, the Collins lanyard in 1998, the Skyhook in 2003, then other makers' MARDs), why they matter (two of USPA's cases as altimeter strips, from the cutaway to the reserve, three cases in words, the times UPT gives for the Skyhook, the CBPq and USPA rules), how a cutaway goes, and the difference between an RSL alone and one with a Skyhook: what a gear check shows (the shackle and its release from the front; the top of the container from behind with an RSL alone, with a Collins lanyard and with a Skyhook, numbered parts matching a table), the inside of the reserve, the two cutaways side by side stage by stage, and a table of what changes. Then when to disconnect the RSL (CBPq and USPA, a table), the gear check, limits and myths, and the sources. Every fact comes from UPT, the FAA rigger handbook, the CBPq (code, AFF handbook, emergency review) and USPA, named on the page; the plan is `docs/plan-rsl.md`. **Veja a desconexão** (`js/rsl.js`): pick the gear (no RSL, RSL, RSL + Collins, Skyhook) and the situation (a normal cutaway, the RSL riser letting go alone, a total malfunction) and follow the steps, each a drawing of the jumper from behind (`js/rsl-scene.js`, which draws a frame from a plain description of the moment) with its caption, ending on the outcome (the reserve came out by itself, it came out with the main still on one riser, or only the reserve handle opened it). It plays once when first seen, a step every few seconds; with reduced motion it waits for the reader; back, next and each step's dot move through it. Tests check the rules from the sources on every cutaway: with an RSL the pin comes out only once the main has let go on both sides, except with no Collins lanyard when the RSL riser goes alone; nothing but the reserve handle opens a total malfunction; the Skyhook always has a Collins lanyard; only its normal cutaway has times (UPT's 0.2, 0.4 and 0.5 s). The two cutaways side by side are drawn by the same code (`STRIPS`), one grid that scrolls sideways on a phone with both rows together. Altitudes use the units switch (feet or meters). Texts under `rsl` in the i18n files; styles in `css/guide.css` and `css/rsl.css`. The fixed drawings (the gear check, the shackle, the reserve cut through) are made by `scripts/draw-rsl.mjs`: change them there and run `node scripts/draw-rsl.mjs` (a test checks the page matches, and that each numbered part is drawn on the rigs the table says).
- **About us** (`sobre.html`, last in the menu): who makes the site, Augusto Ferreira and Kethlyn Karla, with their photo (`images/aboutUs/AugustoEKethlyn-web.jpg`, a resized copy of `AugustoEKethlyn.jpg`, cropped to a square by CSS) and a card for each.
- **Latest Skydiver Update:** `data/uspa-update.json` names the latest issue. A GitHub Action (`.github/workflows/uspa-newsletter.yml`) runs `scripts/update-uspa-newsletter.mjs` every day; when USPA publishes a new issue, it updates the file, commits it and asks GitHub Pages to rebuild. To run it by hand: `node scripts/update-uspa-newsletter.mjs`, or "Run workflow" in the repository's Actions tab.

In the glossary, type one letter and suggestions appear; pick one to see its definition, its name in the other language, and related entries. Each entry has its own link (for example `glossary.html#term-canopy`) and a **Compartilhar** button, and the browser's Back button returns to the previous entry.

No build step and no dependencies: plain HTML, CSS and JavaScript modules, ready for GitHub Pages.

## Visual style

The look follows the @quaseparaquedista Instagram posts: real sky photos, wide titles (Archivo, expanded), canopy yellow `#F5B400` and black on cloud white `#F4F7FB`, with a matching dark theme. Body text is Atkinson Hyperlegible, chosen for legibility. All colors are tokens at the top of `css/styles.css`:

- **Yellow only fills** (main buttons, icon tiles, highlights, the current page dot) with black text on it; as text on white it would be unreadable. Links and text stay black or grey.
- **Focus rings** use `--focus` (black in light mode, yellow in dark), so keyboard focus is always visible.
- **Icons** are small line drawings on yellow tiles, the same on every phone (no emoji).
- **The welcome page header** shows the poster `images/hero/quaseParaquedista-web.jpg` whole: a trimmed, smaller copy of `quaseParaquedista.jpeg` (keep the original for new crops). The poster already prints QUASE PARAQUEDISTA, so the page title is kept for screen readers only. It sits on its own paper color, with its edges faded so no seam shows. Photos for other pages should have no printed text.
- **The navigation simulator's seta** has a fixed spot in the landing area's south-east corner and only turns with the wind (`SETA` in `js/navigation/view.js`). Like the seta at Boituva, it is a long, low box shaped as an arrow (light grey sides, its top white and orange under the fin), turning on a pole in its middle, with an orange fin standing on its tail end, which keeps it pointing into the wind like a weathervane: a flat panel from 60% of the way from the middle to the tail back to the tail, about as tall as it is long, with a flat top, a vertical back edge and its front top corner cut off (`setaFin`, `SETA.finShape`; in flight, `drawSeta`, a deeper orange on the side away from the sun). Seen from above, on the maps, it is a white arrow whose tail end, where the fin stands, is orange (`setaTop`), with no circle around it, drawn 1.5 times longer than on the ground. The student shows on the maps as a blue location dot, like a phone map's (`YOU`): an arrow there was easy to read as the wind or the landing direction. On the small map in flight the dot has a cone fading ahead of it, for where the canopy faces. A windsock stands between the runway and the landing area, south-west of the seta, and streams downwind, the opposite way (`WINDSOCK`): a 6 m pole with a 3.6 m orange and white sock in flight; on the maps an icon standing on its spot (`windsockIcon`), its pole rising up the map and the sock streaming downwind from its top. When the wind blows up or down the map, the pole leans (up to 30°, for a wind straight up or down; upright for a wind across), away from the side the sock points to, so the sock never hides it. At its real size it would be a pixel or two on screen from the pattern, so in flight it is drawn bigger from afar (`windsockScale`): its sock is never shorter than 4% of the view's width (24 to 34 px), and it is its real size up close. In flight it is 3D, like the buildings: a cone of cloth on a hoop at the top of the pole, sagging a little toward its tail, built from rings and drawn face by face, farthest first, lit by the sun, its inside darker (seen through the mouth or the tail). On the planning map both are drawn bigger than on the ground (`PLAN_MARKS`), so they read on a phone, and no bigger: tests check that, for every wind and both methods, the windsock never covers the seta's ring, and no option badge, placed pin or holding area covers either one (holding areas keep at least 25 m away). The story image frames the seta; the windsock shows there when it falls inside.
- **The landing area holds the whole pattern**: points A, B, C and X lie over it for every seta direction (a 980 m square centered on the target, `LANDING_AREA` in `js/navigation/pattern.js`), so students learn to plan the pattern inside the landing area. The holding areas (the right one and the wrong options) stay at least 60 m outside it, so they never cover the seta: 300 m beyond point A as usual, further out where a corner of the landing area is in the way (diagonal setas). Tests check both.
- **The simulator scene** keeps its own sky colors (`--scene-top`, `--scene-low` in `css/freefall.css`).

## How languages work

- **Each language has its own pages.** The Portuguese site is at the root (`/glossary`, `/sobre`) and the English site under `/en/`, with English page names (`/en/glossary`, `/en/about`; the names are in `js/routes.js`). A page says its language itself and already holds its texts, so Google, link previews and slow phones read each one as it is. Google reads pages as an English browser, so a page that changed language with the browser was only ever seen in English.
- **Nobody is moved by their browser's language.** A visitor whose browser prefers the site's other language gets a small note at the bottom of the screen ("Read this page in English" / "Ler esta página em português"), once. The PT | EN switch in the menu is a link to the same page in the other language; following it (or the note) is remembered on the device, and from then on a link to the other language's page opens in the chosen one (`js/page-lang.js`).
- **The pages at the root are the ones you edit; the pages under `en/` are written by a script.** After changing a page or a text file, run `npm run build` (see "Publishing a change").
- **Search always covers both languages.** A Portuguese reader can type "canopy" and an English reader can type "velame"; both find the same entry.
- **Suggestions show both languages**, the reader's first, each marked with a country flag: "Velame 🇧🇷 | Canopy 🇺🇸". Windows, which has no flag emoji, shows the locale codes instead: "Velame (pt_BR) | Canopy (en_US)". The result card is shown in the reader's language.
- Portuguese names follow Brazilian drop zone jargon (velame, pane, batedores, barrigueira, decolagem) and keep English where Brazilian jumpers use it (cutaway, flare, tracking, slider).
- Accents are optional when searching: "circulo de atencao" finds "Círculo de atenção".

To see the other language, open its page (`/en/…`) or use the PT | EN switch. To see the note that offers the other language, use a private window (nothing remembered) with the browser's preferred language set to the other one.

## Project structure

```
index.html            Welcome page: intro, tool menu, Instagram link, feedback
css/home.css          Styles for the welcome page
js/home.js            Welcome page entry point: text, feedback link, menu, carousel
js/nav.js             The site menu (☰ at the top right of every page): list of pages, Home first
js/locale.js          Which language a page is in (it says so itself), and the visitor's choice from the menu
js/routes.js          Where each page lives in each language: its English name, links between pages, twins
scripts/build-pages.mjs  Writes the texts into every page and the English copies under en/ (npm run build)
en/                   The English pages, written by that script: never edit them by hand
js/carousel.js        Welcome page photo carousel (changes every 6 seconds)
images/carousel/      Carousel photos (1.jpg, 2.jpg, 3.jpg), from the Instagram post
glossary.html         Glossary page; its texts come from the i18n files (data-i18n attributes), written in by npm run build
css/styles.css        Shared styling for all pages, with light and dark themes
data/glossary.json    All glossary entries, with one translation block per locale
i18n/en_US.json       Interface text in English
i18n/pt_BR.json       Interface text in Brazilian Portuguese
js/config.js          Settings: paths, supported locales, default locale, limits
js/i18n.js            Locale detection, loading interface text, translating keys
js/analytics.js       Visitor counter events (GoatCounter): navigation flights and results
js/page-lang.js       Loaded first on every page: takes a visitor who chose the other language to that page,
                      and stops browser translation when the page is already in the visitor's language
                      (keep its list in sync with config.js)
js/data.js            Loads, validates and localizes glossary.json
js/search.js          Search logic across all locales: pure functions, no DOM
js/view.js            View: all DOM rendering and event listening
js/calculators.js     Entry calculators (wing loading): pure functions, no DOM
js/feedback.js        Checks the suggestion/correction form link
js/controller.js      Connects search logic and view, holds UI state
js/main.js            Glossary entry point: detects locale, loads files, starts the app
freefall.html         Freefall body-position simulator page
css/freefall.css      Styles for the simulator (reuses the color tokens in styles.css)
js/freefall/sim.js    Simulator rules: pose in, drift/fall rate/turn out. Pure functions, no DOM
js/freefall/figure.js The SVG jumper: a simple 3D body turned by the heading and drawn from the side or above
js/freefall/air.js    Air dots that flow around the jumper's outline instead of through it. Pure functions, no DOM
js/freefall/view.js   Simulator scene, air dots, compass, readouts and buttons
js/freefall/main.js   Simulator entry point and animation loop
navigation.html       Navigation simulator page ("Landing pattern simulator" in English)
css/navigation.css    Styles for the navigation simulator (its scene colors are tokens on .nav-view)
js/navigation/pattern.js  The two methods (CBPq, USPA), the landing pattern for a seta direction: holding area, A, B, C, planning options. Pure
js/navigation/flight.js   The canopy in flight: glide 3.2:1, 10 km/h wind, held turns, flare, landing. Pure
js/navigation/dropzone.js The drop zone: fields, landing area, runway, roads, landmarks (a town south, a lake east, a forest north), plus trees and buildings with height. Pure data
js/navigation/report.js   Grading after landing, by the flight's method: points ±100 ft, right turns after A, flare, distance to target. Pure
js/navigation/view.js     Planning map, forward view (canvas), small map, digital/analog altimeter, report, the seta and the windsock
js/navigation/main.js     Plan → flight → report, settings, animation loop
js/navigation/story.js    The landing report as an Instagram story (1080 × 1920 canvas): mode, rank, map, badges, site
equipamento.html      3D gear: the rig in 3D, its parts named, its flaps to open
css/gear3d.css        Styles for the 3D gear page
js/gear3d/main.js     3D gear: texts, parts dropdown, info panel and controls; loads the 3D view where WebGL works
js/gear3d/viewer.js   The 3D view: drawing, turning, picking the part under the pointer, highlight, names, flaps
js/gear3d/model.js    The jumper and the rig, built from simple shapes, each piece tagged with its part's id
js/gear3d/parts.js    The rig's parts: list groups, glossary entries, which flap hides which part. Pure data
js/gear3d/three.js    Points the page's code at the pinned Three.js bundle
js/vendor/            Three.js and the add-ons the 3D gear uses, bundled and minified, with its MIT license
scripts/build-three.mjs  Builds that bundle from the npm package (pinned version) with esbuild
materiais-instrucao.html  Training materials, in two tabs: CBPq and USPA
sobre.html            About us: who makes the site
traveling.html        Travel guide: flying with your parachute
wingload.html         Wing load calculator page (js/wingload.js)
css/about.css         Styles for the About us page
css/guide.css         Styles shared by the guides (traveling.html, tres-argolas.html, aad.html, rsl-skyhook.html), with their pills and units switches
tres-argolas.html     3-ring release guide
css/tres-argolas.css  Styles for the 3-ring guide: drawings, calculator, videos
js/tres-argolas.js    3-ring guide: the force at each stage (Booth's 10 x 10 x 2) and its calculator
scripts/draw-tres-argolas.mjs  Draws the 3-ring guide's schematics into tres-argolas.html, and the animation's frames
scripts/animate-tres-argolas.mjs  Makes the assembly animation (GIF) and its still from those frames
images/tres-argolas/  The release animation (Acodered, Wikimedia Commons, CC BY-SA 3.0) and the assembly animation
aad.html              AAD guide ("DAA" in Portuguese)
css/aad.css           Styles for the AAD guide: drawings, bars, chart, modes
js/aad.js             AAD guide: the modes (from the manuals), the AAD's rules, the jump model and the chart
js/units.js           Altitudes and speeds in the texts, in the units the reader picks (feet or meters; km/h, mph or m/s), and the units switches
scripts/draw-aad.mjs  Draws the AAD guide's schematics into aad.html
rsl-skyhook.html      RSL guide ("RSL, Collins e Skyhook")
css/rsl.css           Styles for the RSL guide: the scene, the drawings, the timeline, the strips, the step-by-step cutaway, the tables
js/rsl.js             RSL guide: the rigs, the situations, each cutaway step by step, and the two cutaways side by side
js/rsl-scene.js       RSL guide: draws a moment of a cutaway (the jumper from behind, the main, the RSL, the Collins loop, the Skyhook, the reserve)
scripts/draw-rsl.mjs  Draws the RSL guide's fixed drawings into rsl-skyhook.html
js/checklist.js       Boxes to tick (travel guide), remembered on the device
apostila-aff.html     CBPq AFF handbook, embedded from the CBPq site
revisao-emergencias-aff.html  CBPq AFF emergency review, embedded from the CBPq site
aff-videos.html       YouTube videos of AFF levels I to VII
uspa-update.html      USPA Skydiver Update: the latest issue (from data/uspa-update.json) and a link to all
data/uspa-update.json The latest Skydiver Update issue and its PDF address, updated daily
scripts/update-uspa-newsletter.mjs  Finds the latest issue in USPA's file library and updates the data file
.github/workflows/uspa-newsletter.yml  Runs that script every day and publishes a new issue
js/tabs.js            The CBPq / USPA tabs on the training materials page
js/latest-issue.js    Loads the latest issue onto the newsletter page, named by month
css/materials.css     Styles for the training material pages
js/page.js            Entry point for those pages: text, menu, and the PDF embed when the page has one
js/pdf-embed.js       Frames a PDF from its original site: directly where the browser can show PDFs,
                      through Google's document viewer on Android, which can't (and always for USPA).
                      A link can ask for a page (apostila-aff#page=37): the built-in reader opens
                      there, links to the same PDF too, and a note above it names the page (Google's
                      viewer ignores pages and starts at the beginning)
tests/                Unit tests for search, data validation, i18n and the simulator
sitemap.xml           Every page in both languages, for search engines; written by npm run build (see "Search engines")
favicon.svg           The site icon (tabs, bookmarks, Google's results), with favicon-192.png and favicon.ico
robots.txt            Points search engines to the sitemap; keeps the developer files out of search
```

The layers only talk in one direction: `main` wires everything up, the `controller` asks `search.js` for results and tells `view.js` what to show, and the view reports user actions back through callbacks. `search.js`, `data.js` and `i18n.js` never touch the page, which is what makes them testable in Node.

## Editing glossary entries

Edit `data/glossary.json`. Every entry needs a block for each locale:

```json
{
  "id": "term-canopy",
  "type": "term",
  "translations": {
    "en_US": {
      "term": "Canopy",
      "definition": "The parachute wing. Main canopy is used normally; reserve for emergencies.",
      "aliases": ["Canopy"]
    },
    "pt_BR": {
      "term": "Velame",
      "definition": "A asa do paraquedas. O principal é usado normalmente; o reserva, em emergências.",
      "aliases": ["Velame", "Canopy"]
    }
  }
}
```

- `id` must be unique. Use `acronym-...` or `term-...` plus the English term in lowercase with dashes.
- `type` is `"acronym"` or `"term"`.
- Acronyms also need an `expansion` in every locale (in pt_BR, the English expansion with the Portuguese meaning in parentheses).
- `aliases` lists every spelling people might search for in that language, including local jargon.

## Calculators on entries

An entry can show a calculator under its definition by adding a `calculator` field in `data/glossary.json`. Today the only one is `"wing-loading"`, used by *Wing loading / Carga alar*:

```
wing loading = (body weight kg + equipment weight kg) × 2.2 ÷ canopy size (sq ft)
```

The entry also shows the CBPq limits per category and highlights the lowest category allowed for the user's result. Those limits are defined once, in `WING_LOADING_LIMITS` in `js/calculators.js`; the table and the category match both read from it, so update the numbers there if CBPq changes them.

The math lives in `js/calculators.js` (tested in `tests/calculators.test.js`), the fields are drawn by `view.js`, and all labels and messages are under `calculator.wingLoading` in the i18n files. Numbers accept a comma or a dot as the decimal mark, and the result is shown in the reader's number format.

## Editing interface text

Change the wording in `i18n/en_US.json` or `i18n/pt_BR.json`, then run `npm run build`, which writes the new texts into the pages. Both files must have the same keys. Text can use `{placeholders}`, and counts use `one` / `other` forms, which are picked with `Intl.PluralRules`.

Long texts shown with `data-i18n-rich` (the guides) can also use **bold** as `**text**`, *emphasis* as `*text*` and links as `[link text](https://…)`. Links to other sites open in a new tab. A link can also go to a place on the page (`#section`) or to another page of the site by its Portuguese name, with no `.html` (`[revisão de emergências](revisao-emergencias-aff)`, in the English texts too: the link is written to the English page), which opens in the same tab. Nothing else becomes a link. Texts shown with plain `data-i18n` show those characters as they are.

Altitudes and speeds in rich texts are written between double braces, with the numbers as the source gives them (no thousands separator, a point for decimals): `{{750 ft|225 m}}` (an altitude, in feet and meters, both as the manual says them), `{{840-1100 ft|256-335 m}}` (a range), `{{35 m/s}}` (a speed; km/h and mph are worked out) or `{{46 m/s|102 mph}}` (with the manual's own mph). The page shows them in the reader's units, and a page's units switch (the AAD and RSL guides have one) rewrites them all at once (`js/units.js`; `data-units-kinds="altitude"` on a switch shows only altitudes). A test checks every altitude and speed on those guides is written this way.

## Adding a language

1. Copy `i18n/en_US.json` to `i18n/<locale>.json` (for example `es_ES.json`) and translate it. Add the new language name under `languages` in every i18n file.
2. Add a `<locale>` block to every entry in `data/glossary.json`.
3. Add the locale to `supportedLocales` in `js/config.js`, to `SUPPORTED` in `js/page-lang.js`, to `LANGUAGES` in `js/nav.js` and to `LOCALES` in `js/routes.js` (its folder, and each page's name in it), and to `LOCALES` / `SUPPORTED` in the tests.
4. Run `npm test`; it lists any entry or key that is missing.

## Freefall simulator

`freefall.html`, opened from the menu on the welcome page, shows a cartoon jumper falling belly to earth, seen from the side. Air dots rise past the jumper: the faster they rise, the faster the fall. Toggle buttons change the body position, and a caption explains each effect:

| Button | Effect |
|---|---|
| Stretch legs / Pull arms back | Moves forward |
| Tuck legs / Reach arms forward | Moves backward |
| Arch more | Falls faster |
| De-arch | Falls slower and rocks slightly |
| Turn left / right | Dips that shoulder, rolls toward it and turns that way |

The jumper is a simple 3D body, so turns really rotate it: facing you, you see both arms and legs spread out. The compass in the corner shows the same body from above. There is no speed gauge; the air dots show the fall rate. The scene is seen from a camera falling at the neutral rate, so a jumper falling faster sinks down the window and one falling slower rises, wrapping around at the edges like the forward and backward drift. The dots can't pass through the jumper: they hit the body's outline, slide along it and come off its edges, turning blue for a moment, so you can see which way each body position pushes the air.

On a first visit a tip suggests what to try first. On phones and tablets (below 900px), the caption gives way to a strip under the scene, stuck to the top of the screen with it while the buttons scroll, that explains the latest change (the position just turned on, or the result when it completes a combination) and stays until the next one; its height fits the longest text, so the buttons never move. Above it, the movement readout is a row under the scene, as on bigger screens, with room for two lines. Nothing covers the jumper any more: a 5-second note over the scene used to, and on phones the readout over its corner (the owner's choices on 2026-12-09 and 2026-12-10).

Buttons in the same group are opposites, so only one can be on. Effects add up: stretched legs with arms pulled back moves forward faster, and stretched legs with arms forward cancel out.

The rules live in `js/freefall/sim.js`: `CONTROLS` lists the buttons and `EFFECT` holds the strengths (drift, fall rate change, turn speed), and `SPEED` the scene speeds (sideways drift, up/down movement, and the air, which a test keeps clearly faster than the jumper). Change them there and run `npm test`. Page text is under `freefall` in the i18n files. If the visitor's system asks for reduced motion, the animation starts paused.

## Navigation simulator

`navigation.html` teaches the landing pattern as CBPq does on the Portuguese page, and as the USPA does on the English page (the two methods below). Each run, the seta points one of 8 directions (N, NE, E, SE, S, SW, W or NW) from its fixed spot, and the canopy opens at 3,000 ft somewhere different, close to the holding area. The intro is short: where you are (canopy open and checked, 3,000 ft), what to do, and whose method the pattern follows, linked to its source: in English the USPA Skydiver's Information Manual 2026 at its page 28, the Example Landing Pattern (on uspa.org, in a new tab, with `#page=28`), in Portuguese the CBPq AFF handbook at its page 37, the pattern with points A, B and C (`apostila-aff#page=37`). The controls are explained under the flight buttons, where they are used.

1. **Plan** (looking straight down, paused): pick the holding area, then points A, B and C, from 3 or 4 options each. A wrong option that would land on a point already placed, or on another option, is left out (`OPTION_GAP_M`, 250 m): B's "wrong end" always lands on A, so B offers 3. A wrong pick shows a hint that teaches; the flight only starts when the whole plan is right. The answer (the hint, or why a pick is right) shows right under the map on phones, and beside it on wider screens (48rem and up, with the question, the option buttons and the start button); on a small phone it scrolls into view after each pick, and once the plan is complete the start button scrolls into view and takes the focus. Each step (the flight, the report, the next plan) scrolls to its top when it isn't all on screen.
2. **Fly** (looking forward and down, with a small map): hold **Esquerda** or **Direita** to turn (60° per second, like pulling a toggle; let go to fly straight), plus a **Flare** button that only works while held (press in the method's window and hold until touchdown). On final, callouts appear at the top right, under the small map: **Preparar para o pouso** (150 ft), **Braços altos** (100 ft), **Atenção...** (70 ft), a countdown **3**, **2**, **1** (49, 35, 21 ft) and **FLARE!!!** (10 ft, a little early, to leave time to react); in English, Prepare to land, Toggles up and Wait..., with the countdown at 54, 40 and 26 ft and FLARE!!! at 15 ft. Four flags around the target are the flare reference too: when their tops are level with your feet, flare (the view's eye sits 1.6 m above the feet). They are 8 ft tall in Portuguese and 12 ft in English. They stand 90° apart on the diagonals of the landing direction, so none is ever on the final approach, and their cloth streams downwind. On a keyboard, hold the arrow keys, and Space or F for the flare. The flight runs in real time; a **Velocidade** switch (Normal or Mais rápida, 4×) speeds the clock up at any moment and is remembered for the next flights. Turns feel the same at either speed. The view tilts with altitude: looking down more when high, more ahead near the ground. Trees and buildings near the canopy are drawn standing up, and tall eucalyptus rows (20–25 m) line the landing area: near the ground their tops rise above the horizon, a cue for height. Landmarks help with orientation: a town to the south, a lake to the east and a forest to the north. Points A, B and C show as see-through pillars (as wide as the reach, the area that counts as reaching them; 1,300 / 800 / 500 ft tall, with a brighter band at the ideal height to enter them: 950–1,050 / 550–650 / 280–380 ft, and for the USPA's A, 1,200 ft tall with its band at 850–950 ft), so they can be seen looking ahead; each turns from yellow to green once reached. They can be hidden in **Ajustes**. The view is first person: the canopy overhead, the lines, the hands on the toggles (a held turn pulls that hand down, the flare both) and the boots below. Dragging the view looks around (drag up to look down and check you're over a point; the up/down arrow keys too), and **Olhar para frente** looks ahead again. The altimeter is analog (an Alti-Master style dial), with the altitude in small numbers below it.
3. **Report** after landing, by the run's method: each point reached at its altitude (±100 ft, within 30 m, or 100 ft in English), right turns after point A (a 70°+ turn, or taps adding up to it; small corrections are fine), sharp turns started below 300 ft (45° or more either way, which makes the canopy dive and lose its flare; the turn onto final at point C is the last one, and over C, within 60 m, it may start down to 250 ft; shown in red with the right turns and a released flare), flare timing (the flare held at touchdown must start between 5 and 8 ft, or 9 and 13 ft in English; letting go before touchdown counts as a mistake), and distance to the target (legendary under 5 m, great under 10 m, the goal under 20 m; in English 16, 33 and 65 ft). Distances are graded as they are shown, rounded in their unit. A good landing is praised even when the pattern had mistakes.

The pattern: the holding area is where the seta points (upwind); A (1,000 ft, 900 ft in English) → downwind leg → B (600 ft) → left turn → C (300 ft) → left turn → final into the wind → target. Point positions are computed from the flight model (canopy 32 km/h, glide 3.2:1, wind 10 km/h, in `js/navigation/pattern.js`), so a perfectly flown pattern passes over each point at its altitude. The legs always meet at 90°: the canopy corrects for the drift and holds the line it points along (the wind only speeds it up or slows it down), as students are taught for a crosswind. Setting (remembered on the device): points A, B and C visible or hidden during the flight.

The English texts use the USPA Skydiver's Information Manual's words, since "seta" and "points A, B and C" mean nothing to US jumpers: the seta is the landing direction arrow ("Landing direction" in the map's legend), A is the pattern-entry point, B and C the base and final checkpoints, the legs are downwind, base (also called crosswind) and final approach, every turn to the left makes a left-hand pattern, sharp turns below 300 ft are low turns, and the canopy check is "it's there, it's square and it's steerable". In English the plan leads with the windsock, since US students check it and their drop zones rarely set out a landing arrow: the first message (`navigation.plan.info`) says how to read it, the hints say "opposite to where the windsock points", and the arrow is mentioned as showing the same landing direction; the legend lists the windsock first. The Portuguese leads with the seta, as the CBPq teaches ("siga a seta").

**The two methods** (`METHODS` in `js/navigation/pattern.js`, picked from the page's language by `methodFor`): the run keeps its method, and the flight, the report, the callouts, the flags and the pillars follow it.

| | CBPq (Portuguese) | USPA (English) |
|---|---|---|
| Point A (pattern-entry point) | 1,000 ft | 900 ft (SIM, Category A) |
| Flare | on time from 5 to 8 ft, "about a person's height"; flags 8 ft; FLARE!!! at 10 ft | on time from 9 to 13 ft, "about twice your height" (SIM); flags 12 ft; FLARE!!! at 15 ft |
| Distances | meters: reach 30 m, goal 20 m | feet: reach 100 ft, goal 65 ft (the SIM's figure for 20 m) |

B and C (600 and 300 ft), the holding area and the low turns are the same in both. The USPA's shorter downwind leg puts A closer to the target, but the holding area sits in the same place (it needs the same room around the landing area).

## Visitor counter

Visits are counted with [GoatCounter](https://www.goatcounter.com) (no cookies, so no consent banner). The numbers are on the dashboard at **https://quaseparaquedista.goatcounter.com**.

- **Pages:** every page loads GoatCounter's script at the end of its `<head>`, `async`, so the page never waits for it. It counts each page view, with where the visitor came from, the country and the device. A new page must have the same line (a test checks every page).
- **Navigation simulator:** each flight counts as the event `navegacao/voo`. Its visitors and count give plays per visitor. `navegacao/voos-2-ou-mais` (and 3, 5, 10) count visitors who flew that many times in one visit. Each landing counts its rank, the same one the story shows: `navegacao/resultado-lendario`, `-epico`, `-raro`, `-quase` and `-morridinha`. The events live in `js/analytics.js`.
- **It never breaks the site:** if the script is blocked (ad blockers), slow or offline, those visits just aren't counted.
- **Testing on a computer isn't counted:** GoatCounter ignores `localhost` and `file://` (the browser console says "not counting because of: localhost").
- **Links on Instagram:** add `?ref=` to a link (for example `quaseparaquedista.com.br/?ref=ig-bio`) and the dashboard shows it as the source.

## Suggestions and corrections

The "Suggest an entry or correction" button opens a Google Form in a new tab. Visitors don't need any account, and every response lands in the form's Google Sheet.

To connect your form, paste its link into `feedbackFormUrl` in `js/config.js` (use the link from **Send → link icon**, e.g. `https://forms.gle/...`). While the setting is empty, or isn't a Google Forms link, the button stays hidden. The button text lives under `feedback` in each i18n file.

## Publishing a change

GitHub Pages lets browsers keep each file for up to 10 minutes. Without care, a visitor can get a new page with an old stylesheet, which breaks the layout. To prevent that, every page links its stylesheets and main script with a version, for example `css/home.css?v=2026-10-02`. **When you change any CSS or JavaScript, update that version in every HTML page at the root** (search for `?v=`), so browsers fetch the new files.

`npm run build` also writes into every page the list of its scripts at that same version (an import map), so a page always loads scripts that belong together: a main script imports the others by plain name, and without the list a returning visitor could run a new script with an old one kept from before the update. That happened on 2026-12-13, when a function one script took from another was renamed and the tools stopped loading for a while. A test (`tests/upgrade.test.js`) now fails when an update removes or renames something the published scripts still take from each other: **to remove or rename an exported function, keep the old name for one update** (it can point at the new one) and remove it in the next.

**Titles, descriptions and link previews.** Each page's title and description for search results are in `i18n/*.json` under `seo.<page>` (title up to about 40 characters, since the site's name is added after it; description 50 to 160). From them `npm run build` also writes the tags link previews are made from (WhatsApp, Instagram, iMessage…) and the page's structured data (what it is, its breadcrumbs, and for a guide, the article). The preview picture of each page is `images/share/<page>-<pt|en>.jpg`, drawn by `node scripts/draw-share.mjs` (needs Google Chrome): run it after changing a title or adding a page. WhatsApp and Instagram keep a link's preview for days, so a change shows first on links never shared before.

**Also written by `npm run build`:** `404.html`, the page for an address that doesn't exist (both languages, from the texts under `notFound`); and in `sitemap.xml`, the day each page last changed. That day is kept in `data/page-dates.json` and moves only when what the page shows changes, not when only version numbers do: don't edit that file by hand.

**Not published:** `_config.yml` lists the files that are for working on the site (this README, `tests/`, `scripts/`, `docs/`, `package.json`), which GitHub Pages then leaves out of the site. Anything a page loads must stay out of that list.

**Pictures and videos:** the welcome page uses lighter copies of its pictures (`-web.jpg`, about 800 px wide, made with `sips -Z 1000 -s format jpeg -s formatOptions 62`); keep the originals beside them. The poster also has a phone copy (`-phone.jpg`, 760 px tall), and only the first carousel photo has `src`: the others wait in `data-src` until the page has loaded. Videos show their picture with a play button (`<button data-video="YouTube id">`) and only fetch the YouTube player when pressed (`js/video-embed.js`).

**After changing a page or a text file, run `npm run build`.** It writes each page's texts into the page itself (Portuguese, at the root), writes its English copy under `en/`, and writes `sitemap.xml`. Running it twice changes nothing more. A test fails while a page is out of date, so a commit can't go out with stale pages. The scripts that draw into a page (`scripts/draw-*.mjs`) run it themselves.

**To add a page:** create it at the root with its Portuguese name, give its `<body>` a `data-title-key` (the text key of its title) and a `<link rel="canonical">`, add its English name to `ENGLISH_NAMES` in `js/routes.js`, add it to `MENU` in `js/nav.js` if it belongs in the menu, and run `npm run build`.

## Running locally

Browsers block `fetch()` for files opened directly from disk, so serve the folder instead of double-clicking the HTML files:

```
npm start                     # needs Node.js; opens on http://localhost:8080
# or
python3 -m http.server 8080   # no Node.js needed
```

Links between pages have no `.html` (`navigation`, `glossary`, `./` for Home), as GitHub Pages serves each page without it. `npm start` does the same; the Python server doesn't, so with it, open pages by their full name (`/navigation.html`).

## Tests

```
npm test
```

Uses Node's built-in test runner (Node 18 or newer), so there is nothing to install. The tests check that every entry has both languages, that both i18n files have the same keys, and that search works across languages.

## Checking embedded resources

The training material pages embed resources from other sites: the CBPq PDFs and the YouTube videos, plus the visitor counter's script. If one is moved or removed, its page breaks without any change here, so they are checked online:

```
npm run test:links
```

The checks read the addresses from the HTML pages, and the PDFs linked from texts in the i18n files (the travel guide's AAD cards and manuals, written as `[text](https://….pdf)`), so new resources are covered automatically. Two sites are left out (`NOT_CHECKED` in `tests/links.online.js`): the German association's (DFV) 3-ring PDF, linked from the 3-ring guide, since the owner's network sometimes can't look up its site, which stopped every commit; and the Internet Archive (the RSL guide's copy of the 1998 Collins lanyard bulletin), which limits automated requests ("429 Too Many Requests"). A linked PDF must answer, be served as a PDF and start like one. For each PDF: the address answers, it is served as a PDF and starts like one, and Google's viewer (used on Android) answers for it. For each video: it is public and embedding is allowed.

**Before every commit**, a git hook (`.githooks/pre-commit`) runs `npm test` and then `npm run test:links`; if either fails, the commit stops and lists what failed. The hook is switched on by `npm install` (the `prepare` script runs `git config core.hooksPath .githooks`); in a fresh copy of the repository, run `npm install` once. To commit anyway, for example offline or while a site is briefly down, use `git commit --no-verify`.

## Deploying to GitHub Pages

1. Upload the whole folder to your repository, keeping the structure above (`index.html` at the root).
2. In **Settings → Pages**, deploy from the `main` branch, `/ (root)` folder.
3. Every change you push is republished in a minute or two.

## Search engines

`sitemap.xml` lists every page of the site in both languages, under the address its own links use (`https://quaseparaquedista.com.br/` and `/en/` for the welcome pages, the others without `.html`), and each page names its twin in the other language there and in its own `<head>` (`hreflang`: `pt`, `en`, and `x-default` → English for readers of any other language), which is how Google knows to show the Portuguese page to Portuguese readers and the English one to the rest. `npm run build` writes all of it. `robots.txt` points search engines to it and keeps out the files only developers use (`README.md`, `package.json`, `tests/`, `scripts/`, `docs/`); the scripts, styles, texts and data the pages load stay open, since Google needs them to show the pages. Tests check that the sitemap lists exactly the site's pages and that every page names its twins. Each page also names its own address as its canonical one (`<link rel="canonical">`, checked by a test), so Google shows the https address even where it first found the site through an old `http://` link; GitHub Pages already sends `http://` and `www.` to it. After publishing a new sitemap, you can ask Google to read it in [Google Search Console](https://search.google.com/search-console) (Sitemaps); otherwise it finds it through `robots.txt`.

The site icon, a parachute, is a file every page links (`favicon.svg`, and `favicon-192.png` for browsers without SVG icons), so Google can show it next to the site in its results: it can't use an icon written into the page itself. Google takes an SVG or a square image whose side is a multiple of 48 px; `favicon.ico` (16, 32 and 48 px) is where browsers and other sites look by default. A test checks every page links them. Google updates the icon when it next reads the welcome page.

## Credits

The site icon is the parachute emoji from [Twemoji](https://github.com/jdecked/twemoji), unchanged, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Based on the USPA Instructional Rating Manual 2026, the CBPq AFF student handbook (2023) and general skydiving knowledge.
