# Plan: "DAA" (AAD guide)

**Status:** built on 2026-12-11, after the owner's answers (section 10), and published (b48be4e; the M2 Multi added in 0ab8ced). Every fact below comes from the sources in section 9, with its page or section. Section 11 says how the built page differs from this plan.

## 1. Goal

A guide page like the 3-ring guide (`tres-argolas.html`), for students and new jumpers, in Portuguese and English:

- what an AAD is;
- why it matters, with data on the lives it saves;
- how it works;
- its modes (Expert/Pro, Student, Tandem, Speed/Xtreme);
- how to use it: switching it on and off, the checks, when to reset it or switch it off;
- what it can't do.

## 2. Proposals to decide

| Topic | Proposal |
|---|---|
| Name and address | "DAA (Dispositivo de Abertura Automático)" / "AAD (automatic activation device)", at `/daa` |
| Menu | **Guias**, after "Sistemas de 3 argolas" |
| Look | Like the 3-ring guide: a summary box, contents, sections, and drawings made by a script (`scripts/draw-daa.mjs`) in the site's drawing style |
| Brands | CYPRES 2 and Vigil Cuatro in detail: the two most used in Brazil (CBPq), with current manuals. MarS M2 named only: the manuals found online are from 2014 and 2017 and give different numbers |
| Units | Altitudes in feet with metres, as Brazilian skydiving speaks; speeds in km/h (pt) or mph (en), with m/s in the modes table |
| Data | USPA's yearly summaries (the only long-running public data found) and the makers' own save counts, each number with its source under it. No Brazilian figures found |
| Interactive part | One: the activation zone chart (section 5), with a mode switch and three jumps. Everything else static, like the 3-ring guide |
| Publishing | In stages: texts, tables and drawings first; the chart second |

## 3. Page layout

Title, intro, a summary box (four points) and contents, then:

1. **O que é** (what it is)
2. **Por que é importante** (why it matters), with the data
3. **Como funciona** (how it works), with the activation zone chart
4. **Os modos** (the modes), a table
5. **Como usar** (how to use it)
6. **O que ele não faz** (its limits) and **cuidados** (care)
7. **Fontes** (sources), then the disclaimer, as on the 3-ring guide

## 4. Content, section by section

### 4.1 What it is

- A small computer in the reserve's part of the container, in three parts (CYPRES guide §1.2):
  - the **control unit**, with its display and button, at the top of the container (on the 3D page: `equipamento#aad`);
  - the **processing unit**, inside, out of sight;
  - the **cutter**, on the reserve's closing loop.
- If you are still falling fast at a low altitude, it cuts the reserve's closing loop, and the reserve's spring-loaded pilot chute does the rest. It does not open the reserve itself (CYPRES guide p. 3; CBPq AFF handbook p. 18).
- **It is only a backup: pulling is always your job** (USPA SIM 4-3 G; CBPq AFF handbook p. 18).
- Brands:
  - CYPRES (Airtec, Germany, since 1991);
  - Vigil (A.A.D., Belgium);
  - M2 (MarS, Czech Republic);
  - older mechanical units (FXC, for example) pulled the reserve's ripcord instead (CBPq page).

### 4.2 Why it matters (the data)

- **Then and now:**
  - In the US, from 1983 to 1987, failing to open, or opening too late, caused **40% of skydiving deaths** (USPA, 2017 summary).
  - AADs and higher opening altitudes have "all but eliminated" these deaths (USPA, 2021 summary):
    - no one died without pulling from 2016 to 2022, seven years in a row (USPA, 2022 summary);
    - in the ten years to 2024, only two died from opening too low (USPA, 2024 summary). The 2024 jumper had no AAD, and USPA says two of that year's deaths "may have had different outcomes" with one.
- **2025:** three jumpers died without opening (USPA, 2025 summary):
  - one had no AAD;
  - one had an AAD whose display was black, so it never fired: damaged, or never switched on;
  - one had an AAD that fired, but the reserve didn't come out until impact.

  USPA: three deaths "might have come out differently with a properly functioning AAD". This is the case for the page's main message: switch it on, and check it's on.
- **Lives saved in a year, in the US alone** (USPA, non-fatal summaries):
  - in 2021, at least 10;
  - in 2022, 26 AAD activations were reported, and 14 likely saved the jumper's life.
- **Worldwide, by the makers' own counts:**
  - CYPRES: more than 5,400 lives since April 1991 (Airtec);
  - Vigil: 625 recorded saves (Vigil, undated).
- **In Brazil:**
  - The AAD is mandatory for every category, switched on and serviced on the maker's schedule. The only exception is swoop training jumps from 5,000 ft at most (CBPq sporting code 2025, Art. 76).
  - An AAD firing through negligence means a 30-day suspension and retraining (Art. 76-A).
  - Student and tandem rigs must have an AAD made for that use (Arts. 104 and 218).
- **Visual:** two bars, "1983–1987: 4 in 10 deaths" against "today: almost none", and the two save counts.

  No year-by-year chart: the yearly counts aren't published in one consistent series. USPA's categories changed names over the years (no-pull, low-pull, low main deployment), and its 2017 summary counts one no-pull that later summaries leave out.

### 4.3 How it works

- It measures the air pressure, which gives your altitude, and from its change works out how fast you are falling. The Vigil measures 8 times a second (Vigil §4).
- Switched on on the ground, it takes that place as zero (CYPRES §4.3; Vigil §3.5).
- It fires only when both conditions hold:
  - you are **below its activation altitude**;
  - you are falling **faster than its activation speed**.

  For a CYPRES Expert that is 750 ft (225 m) and 35 m/s (126 km/h). A normal freefall is about 50 m/s (180 km/h), so 35 m/s is about 70% of it (CYPRES §2.1, §2.4).
- Under a normal open canopy you fall far slower, so it doesn't fire. It can fire if you dive the canopy hard below its altitude (CYPRES §2.1).
- Very low, it stops working, because opening there would no longer help: a CYPRES below about 130 ft (40 m), a Vigil below 150 ft (46 m) (CYPRES §2.1; Vigil §3.3).
- Face to earth, the sensor sits in the low pressure behind your body and reads a little high. The Vigil makes up for it, so it fires between 840 and 1,100 ft depending on how you fall (Vigil §3.4).

### 4.4 The modes (table)

| Mode | For | CYPRES 2 | Vigil Cuatro |
|---|---|---|---|
| Expert (CYPRES) / Pro (Vigil) | licensed jumpers | 750 ft (225 m), above 35 m/s; red button | 840–1,100 ft (256–335 m), above 35 m/s |
| Student | students | above 13 m/s: at 750 ft in freefall, at 1,000 ft (300 m) when slower, as with a partial malfunction or after a cutaway; raises to 20 m/s under a good canopy; yellow button | 1,040–1,300 ft (317–396 m), above 20 m/s |
| Tandem | tandem | 1,900 ft (580 m), above 35 m/s; blue button | 2,040–2,300 ft (622–701 m), above 35 m/s |
| Speed (CYPRES) / Xtreme (Vigil) | high-performance canopy pilots (swoop) | below 750 ft, above 46 m/s; stops below 330 ft (100 m); red button marked "Speed" | 840–1,100 ft, above 43 m/s; stops below 300 ft (91 m) |

Sources: CYPRES §2.1–2.5 and Vigil §3.3.

- **Changeable-mode units:** the CYPRES with the magenta button, and every Vigil Cuatro (mode chosen in its SETUP menu). Check the mode at every gear check. CYPRES: the wrong mode "is most likely to injure or kill you or others".
- **Student mode fires in a descending plane:** a plane coming down can fall faster than 13 m/s, so switch it off before landing with the plane, or have the pilot descend slowly (CYPRES §2.3; Vigil §4; CBPq AFF handbook p. 39).

### 4.5 How to use it

- **When to switch it on:** at the drop zone, on the ground, on the day of the jump, just before putting the rig on. **Never in the plane** (CYPRES §4.3; Vigil, opening warnings on PDF p. 8, and §3.5; CBPq AFF handbook p. 18).
- **Switching it on** (one strip of small drawings per brand):
  - **CYPRES 2:** four clicks. Click once, then each time the red light comes on, click again at once, three times in all. The self-test takes about 10 seconds and ends on "0". It then works for 14 hours (CYPRES §4.2).
  - **Vigil Cuatro:** four presses of the orange button, each right after the red light flashes. It shows "Cuatro", "Vigil", then its self-tests ("BAT OK"), and works for 14 hours (Vigil §3.5.2).
- **The gear check:** "DAA ligado e no modo certo" (USPA SIM, Category D: "AAD on and set to correct mode"). A black display means it's off: don't jump (CBPq page; the 2025 case).
- **Switch it off and on again (reset) when** (CYPRES §4.3; USPA SIM, night jumps):
  - you landed more than 30 ft (10 m) higher or lower than the drop zone;
  - the rig left the drop zone by car and came back;
  - the flight took more than an hour and a half;
  - you're about to make a night jump, so its 14 hours cover it;
  - you're in doubt.
- **Landing area at another height:** set the offset, up to ±3,000 ft on a CYPRES (CYPRES §4.4.1).
- **Landing with the plane:** switch it off (CBPq AFF handbook p. 39), above all in Student mode.
- **Switching it off:** the same four clicks, or it switches itself off after 14 hours (CYPRES §4.2; Vigil §3.5.9). Switch a Vigil off before travelling in a closed vehicle (Vigil §4).
- **Service and life** (CBPq Art. 76; FAA 105.43; CYPRES §14.1; Vigil §1 and §5.2):
  - CYPRES 2 made from 2017: optional service at 5 and 10 years, and a life of 15.5 years;
  - Vigil Cuatro: a battery change between 8 and 12 years, and a life of 20 years;
  - after a firing: a new cutter, and a rigger repacks the reserve.

### 4.6 What it can't do, and care

- **It's no reason to pull later.** Leave it room: the main fully open about 1,000 ft above its activation altitude (Vigil §3.3; Airtec, quoted by USPA 2018).
- **It can fire under an open main** if you dive the canopy hard below its altitude, giving two canopies out. Swoopers use Speed or Xtreme (CYPRES §2.1, §2.4; USPA SIM 4-3 G and 4-1).
- **Wingsuit and flat spins:** it may not fire, because you fall too slowly (CYPRES §2.4; USPA 2025).
- **Sometimes it fires too low:** in at least nine fatal accidents the AAD fired, but the reserve didn't open in time. Some jumpers raise its activation altitude: a CYPRES 2 up to 1,650 ft, a Vigil semi-permanently (USPA 2018).

## 5. Drawings and the chart

- **Drawings, made by a script** like `scripts/draw-tres-argolas.mjs`:
  - where its three parts sit in the rig, with a link to the 3D page for the control unit;
  - the cutter and the loop, before and after;
  - the control unit's display: "0" when it's on, black when it's off;
  - the four-click switching on.
- **The activation zone chart:** altitude (up) against speed of fall (across), with the zone where it fires shaded for the chosen mode. Three jumps drawn as paths over it:
  1. a normal jump, opening at 5,000 ft: slow long before the zone, so no firing;
  2. no pull: it reaches the zone and fires;
  3. a main still opening as it passes the activation altitude: it fires, giving two canopies out.

  A dot can run along each path. With reduced motion, the paths stand still. One data module feeds both the chart and the modes table, so their numbers can't drift apart.

## 6. Names (pt / en), to review

| Portuguese | English | Glossary |
|---|---|---|
| DAA (Dispositivo de Abertura Automático) | AAD (automatic activation device) | DAA (exists) |
| Unidade de controle (display e botão) | Control unit (display and button) | new |
| Unidade de processamento | Processing unit | new |
| Cortador | Cutter | new |
| Loop de fechamento do reserva | Reserve closing loop | Loop de fechamento (exists) |
| Altitude de disparo | Activation altitude | Altitude de disparo (exists) |
| Velocidade de disparo | Activation speed | new |
| Offset (correção de altitude) | Dropzone offset (altitude correction) | new |
| Modos: Expert/Pro, Student, Tandem, Speed/Xtreme | Modes | new (one entry, or one per mode) |

The CBPq calls it "Disparador de Abertura Automática". The site says "Dispositivo de Abertura Automático", the owner's choice. The glossary's DAA entry gives "Vigil, Cypres, FXC, Astra" as examples; FXC and Astra are no longer made, so they could give way to "M2" (the owner's call).

## 7. Tests

- every text on the page, in both languages;
- the modes table and the chart drawn from the same data;
- the page in the menu, the sitemap, with its canonical address and the site icon (the existing tests catch these);
- the online link checker covers the new sources.

## 8. Build order

Each stage is shown locally before anything is committed.

1. The owner reviews this plan: names, brands, data, sections.
2. Texts (pt/en), the modes table, sources, new glossary entries.
3. Drawings.
4. The activation zone chart.

## 9. Sources

- Airtec, [CYPRES 2 User's Guide](https://www.cypres.aero/wp-content/uploads/2025/09/991002_cypres_2_user_guide-en.pdf) (English, 2025): §1.2 parts; §2.1–2.5 modes; §4.2 switching on and off; §4.3 when to switch on or reset; §4.4.1 dropzone offset; §7 and §14.1 service and life.
- A.A.D., [Vigil Cuatro User's Manual](https://www.vigil.aero/_files/ugd/ac507a_8280b8209b27422ba54730e8efa91960.pdf) (US v2022.01): opening warnings (PDF p. 8); §1 life; §3.3 modes; §3.4 activation altitude; §3.5.2 starting up; §3.5.9 switching off; §4 landing with the plane and travelling; §5.2 battery.
- CBPq, [Código Esportivo 2025](https://old.cbpq.org.br/site/download/i/ged/documentos/2025/09/369.pdf) (updated 22 Feb 2025): Arts. 76 and 76-A (PDF p. 14), Art. 104 (PDF p. 18), Art. 218.
- CBPq, AFF handbook (document 668, as on the site's Apostila AFF page): p. 18 (PDF p. 20) the DAA; p. 39 (PDF p. 41) landing with the plane, DAA off.
- CBPq, [Disparador Automático do Paraquedas](https://www.cbpq.org.br/disparador-automatico/).
- USPA, [Skydiver's Information Manual 2026](https://www.uspa.org/LinkClick.aspx?fileticket=KMkbZSbEhtQ%3d&portalid=0) (the same link as on the 3D page): Section 4-3 G (PDF p. 150); ISP Categories C and D (PDF pp. 48, 54–55); BSRs, student equipment (PDF p. 113); recommendations for everyone (PDF p. 156).
- USPA, fatality summaries:
  - [2017](https://www.uspa.org/malfunction-malfunction-malfunctionthe-2017-fatality-summary): 40% in 1983–1987; "you must use it";
  - [2021](https://www.uspa.org/a-positive-directionthe-2021-fatality-summary): no no-pull or low-pull deaths for six and seven years;
  - [2022](https://www.uspa.org/about-uspa/uspa-news/a-step-backwardthe-2022-fatality-summary): the seventh year with no no-pull death;
  - [2024](https://www.uspa.org/a-milestone-in-safetythe-2024-fatality-summary): a record low of 9; the second low-deployment death in a decade, without an AAD;
  - [2025](https://www.uspa.org/uspa-news/a-need-for-vigilance-the-2025-fatality-summary): three no-pulls and their AADs.
- USPA, non-fatal incident summaries:
  - [2021](https://www.uspa.org/about-uspa/uspa-news/the-2021-non-fatal-incident-summary): at least 10 lives saved by AADs;
  - [2022, part two](https://www.uspa.org/the-2022-non-fatal-incident-summarypart-two-non-landing-incidents): 26 activations, 14 likely saves.
- USPA, [Should I consider adjusting the activation altitude of my AAD?](https://www.uspa.org/Information/News/should-i-consider-adjusting-the-activation-altitude-of-my-automatic-activation-device) (2018).
- Airtec, [CYPRES saves](https://www.cypres.aero/blog/saves): more than 5,400.
- A.A.D., [Vigil activation reports](https://www.vigil.aero/submit-life-saving-report): 625 recorded saves.

## 10. Open questions for the owner (answered 2026-12-11)

1. **Brands:** CYPRES 2 and Vigil in detail, M2 only named. Is that right, or do your students also meet M2s?
2. **Name, address and menu:** "DAA" at `/daa`, under Guias?
3. **Data:** US data and the makers' own counts, each with its source. Is that enough, or do you know of Brazilian figures (the CBPq's incident reports, for example)?
4. **The chart:** build it, or keep the page static like the 3-ring guide?
5. **Units:** feet with metres, and km/h for speeds in Portuguese?

Answers:

1. CYPRES and Vigil are enough; M2 is named as another brand, with no details.
2. "DAA" in Portuguese, "AAD" in English (menu, title); the page file is `aad.html`, at `/aad`, under Guias.
3. US figures are enough; say the data comes from USPA.
4. Build the chart.
5. Feet and km/h by default, with a switch for the reader to choose.

## 11. As built (2026-12-11)

- **Address and names:** `/aad`; "DAA (Dispositivo de Abertura Automático)" / "AAD (automatic activation device)" as the title; "DAA" / "AAD" in the menu, after "Sistemas de 3 argolas". The 3D gear's AAD part links to it ("Ver o guia do DAA").
- **Units:** a switch under the contents and another under the chart: altitude in feet or meters, speed in km/h, mph or m/s; feet and km/h by default, the choice remembered on the device. Every altitude and speed in the texts is written as a quantity (`{{750 ft|225 m}}`, `{{35 m/s}}`) and rewritten by the switch (`js/units.js`).
- **Data:** USPA only for the figures, each saying so: the share of US deaths from not opening (40% in 1983–1987, from the 2017 summary; 4.9% in 2006–2025, from the 2025 summary, which also says the last such death before 2025 was in 2015), the lives saved in 2021 (at least 10) and 2022 (14 of 26 activations), and the three no-pull deaths of 2025. The makers' own worldwide counts (CYPRES 5,400+, Vigil 625) stay in one small line under them, credited to the makers; easy to drop.
- **The chart:** speed of fall against altitude over the last 3,000 ft, read like a timeline: altitude across (3,000 ft on the left, the ground on the right), speed up the side; at the owner's request (2026-12-11), so a jump never slides sideways and slowing down is the line dropping. The jumps start at 6,000 ft, above the AFF pull at 5,500 ft. Under the chart, two lights ("Abaixo de …", "Mais rápido que …") light up as the jump flies and stop on the moment that decided it; each part of the line is named. The chosen brand and mode's box is in red, with five jumps instead of three: normal, no pull, partial malfunction (fires only in Student modes), low pull (two canopies out) and low turn (fires except in Speed and Xtreme). The Vigil's range by body position is hatched; the CYPRES Student's higher activation when slower than freefall is hatched and fades out toward freefall speed, where the manual gives no number; its switch to 20 m/s after 10 s under a good canopy greys out that strip as the jump passes it.
- **Drawings** (`scripts/draw-aad.mjs`): the reserve's part of the container, cut through, closed, cut and open; and the control unit on and off. Not drawn: the four clicks (a numbered list instead).
- **Added on 2026-12-11, from the owner's coach-course tables (checked against the manuals):** the M2 Multi as a third brand, in the modes table (a column, and a row for its Intermediate mode) and in the chart (M2 Multi manual, MarS, 2017); when each AAD becomes ready, only after the plane climbs (CYPRES §8.1: 1,500 ft, Tandem 3,000; Vigil §3.1: 1,000 ft; M2 §3.2: 1,475 ft, Tandem 2,950); the cutters' lives (CYPRES 16.5 years, Vigil 20, M2 16); and the rule for older Vigil batteries (installed before October 2018: 10 years at most). Where those tables differ from the manuals, the page follows the manuals: the older M2's Tandem (2,330 ft in the table, 2,000 ft in both MarS manuals) and Student (two thresholds in the 2014 manual), and the Vigil's "revisão 5 anos/2.000 saltos, 10 anos max.", which is its battery's life (Vigil states no scheduled maintenance).
- **Not done:** glossary entries for the new names (section 6), until the owner reviews them; the glossary's DAA entry still gives "Vigil, Cypres, FXC, Astra" as examples (the owner's wording).
