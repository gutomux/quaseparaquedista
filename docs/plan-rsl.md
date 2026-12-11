# Plan: "RSL, Collins e Skyhook" (RSL guide)

**Status:** plan written on 2026-12-12 and extended the same day at the owner's request: how these devices evolved (section 4.2), and a very clear comparison of an RSL alone with an RSL plus Skyhook, including how to tell them apart on a rig (section 4.5). The owner answered the same day (section 10); the page was built (section 11) and committed with the owner's OK on 2026-12-12. Every fact below comes from the sources in section 9, with its page or section.

## 1. Goal

A guide page like the 3-ring guide (`tres-argolas.html`) and the AAD guide (`aad.html`), for students and new jumpers, in Portuguese and English:

- what the RSL, the Collins lanyard and a MARD (the Skyhook) are, and how they connect;
- how they evolved, each one solving a problem the one before left open;
- why they matter, with USPA's cases and the CBPq and USPA rules;
- how a cutaway goes with and without them;
- the difference between an RSL alone and an RSL with a Skyhook: what you see on the rig, what's inside, and what happens in a cutaway;
- when to disconnect the RSL, how to check it, and what it can't do.

## 2. Proposals to decide

| Topic | Proposal |
|---|---|
| Name and address | "RSL, Collins e Skyhook" / "RSL, Collins lanyard and Skyhook", at `/rsl` |
| Menu | **Guias**, after "DAA", named "RSL e Skyhook" / "RSL & Skyhook" |
| Look | Like the other two guides: a summary box, contents, sections, and drawings made by a script (`scripts/draw-rsl.mjs`) in the site's drawing style |
| History | A timeline from the RSL (1964) to today, in the order the sources give (section 4.2) |
| RSL alone vs Skyhook | A section of its own: drawings of what you see at a gear check, the inside of the reserve's part, both cutaways side by side, and a table of what changes (section 4.5) |
| MARD brands | The Skyhook in detail: it's on the owner's rig and on the 3D page, and Sun Path's Javelin uses it under licence. The other makers' MARDs named, each with its maker (section 4.1) |
| Units | Altitudes as quantities (`{{1000 ft|300 m}}`), feet by default, with the units switch from the AAD guide (`js/units.js`). Times in seconds |
| Data | USPA only for the figures and cases, each saying it comes from USPA; CBPq for the Brazilian rules |
| Interactive part | One: "Veja a desconexão" (section 5), a step-by-step cutaway with an equipment switch and a situation switch. Everything else static |
| 3D page | Its RSL, RSL release and Skyhook parts link to the guide, as its AAD part links to the AAD guide |

## 3. Page layout

Title, intro, a summary box (four points) and contents, then:

1. **O que é** (what each one is)
2. **A evolução** (how they evolved), a timeline
3. **Por que é importante** (why it matters), with USPA's cases and the rules
4. **Como funciona** (how a cutaway goes), with "Veja a desconexão"
5. **RSL sozinho × RSL com Skyhook** (the difference, and how to see it on the rig)
6. **Quando desativar o RSL** (when to disconnect it), a table
7. **Limites, cuidados e mitos** (limits, care and myths)
8. **Fontes** (sources), then the disclaimer, as on the other guides

## 4. Content, section by section

### 4.1 What each one is

- **RSL (reserve static line):**
  - a lanyard from a main riser to the reserve's ripcord. When the cut-away main leaves, its riser pulls the lanyard, and the lanyard pulls the reserve pin (USPA SIM 4-3 F; CBPq AFF handbook p. 18).
  - Its parts: a snap shackle ("mosquetão", CBPq p. 18) on a ring near the bottom of the riser, with a release to disconnect it; the lanyard, routed to the reserve pin (FAA PRH pp. 2-21 to 2-23). On the owner's rig, its white end is tied to the ring at the top of the reserve pin; on other rigs it ends on a ring that slides along the reserve ripcord cable (FAA PRH p. 2-21; CBPq p. 18: "pino de fechamento ou cabo de acionamento").
  - Which riser depends on the maker: the right one on the Vector (UPT) and the Infinity (Velocity); the left on some others (CBPq p. 17; FAA PRH p. 2-21). On the 3D page: `equipamento#rsl` and `equipamento#rslRelease`.
  - In Brazil also called **Stevens** (CBPq code Art. 75; AFF handbook p. 62), after its inventor (section 4.2).
- **Collins lanyard:**
  - a loop that holds the other riser's cutaway cable. If the RSL riser breaks or releases on its own, the RSL pulls that cable first and frees the other riser, so the reserve never opens with half the main still attached (USPA SIM 4-3 F and glossary; UPT Skyhook instructions p. 2).
  - It only exists as part of an RSL: USPA's definition is "a lanyard attached to the reserve static line" (SIM glossary).
  - On the Skyhook it is the end of the RSL itself: the left riser's yellow cable, where it shows, passes through a yellow loop. UPT: "The Skyhook should not be used without a Collins' lanyard" (UPT instructions p. 4).
- **MARD (main-assisted reserve deployment):**
  - an RSL that also hooks to the reserve pilot chute's bridle, so the departing main pulls the reserve's freebag out (USPA SIM 4-3 F).
  - **Skyhook** (UPT): four parts (UPT instructions p. 2):
    1. the black RSL lanyard, with its shackle on the right riser;
    2. the white lanyard to the reserve pin;
    3. the red Skyhook lanyard;
    4. the Skyhook itself, a hook sewn to the reserve bridle.

    Pulling the yellow tab on the shackle disconnects all three. UPT calls it one of Bill Booth's greatest innovations after the 3-ring. On the 3D page: `equipamento#skyhook`.
  - **Other MARDs** (USPA, Marshall 2018, unless noted):
    - Ace (Peregrine, Glide);
    - Air Anchor (Strong);
    - Boost (Sunrise, Wings);
    - Mojo (Rigging Innovations, Curv);
    - Trap (Mirage);
    - the Skyhook on the Javelin (Sun Path), under licence;
    - on Aerodyne's Icon, the Skyhook as an option, and its own AeroMARD, standard on the Icon V (Aerodyne);
    - Velocity's MARD (Infinity, 2020), with a Collins lanyard (USPA news 2020).

    Each works a little differently: check your rig's manual (USPA, Marshall 2018).
- **They're only backups: always pull both handles**, the red one, then the metal one (USPA SIM 4-3 F; CBPq AFF handbook p. 18: "não devem substituir os procedimentos corretos", and p. 37, the emergency procedure).

### 4.2 How they evolved (timeline)

Each step fixed a problem the one before left open. The order matters, because each one is built on the one before:

1. **Before 1964:** nothing linked the main to the reserve. After releasing a malfunctioning main, the jumper had to pull the reserve.
2. **1964, the RSL ("Stevens"):** Perry Stevens, of Security Parachutes, tied the main risers to the reserve's ripcord: first on chest-mounted reserves, then on the first piggyback. The FAA calls it the "Stevens System", which is why Brazil also says "Stevens" (USPA, Gibson 2021; FAA PRH p. 2-21).
   - *Problem it solved:* a jumper who released the main but didn't open the reserve, or opened it too late.
3. **1976, the 3-ring release:** Bill Booth's 3 rings let one handle release both risers (the 3-ring guide; USPA, Gibson 2021). Link to `tres-argolas`.
4. **Student piggybacks and ram-air canopies:** only then did the RSL catch on. With it, a student who only pulled the cutaway handle still got a reserve (FAA PRH p. 2-21).
   - The page adds that today the rule is still to pull both handles.
5. **1990:** the PIA asked every maker to fit an RSL as standard. Since the early 1990s nearly every rig has one, standard or optional (FAA PRH pp. 2-21, 2-22).
6. **1997–1998, the Collins lanyard:** Relative Workshop (UPT's old name) designed it in August 1997 and made it mandatory on every Tandem Vector from June 1998 (PSB 031898).
   - *Problem it solved:* Relative Workshop had three main risers fail since 1994. If the RSL-side riser broke or released early, the RSL could open the reserve with the main still on the other riser: a two-canopy entanglement.
7. **2003, the Skyhook, the first MARD:** Relative Workshop was already shipping rigs with it in October 2003 (PSB 20031203). Bill Booth filed the patent in 2003 and it was granted in 2006 (US 7,118,073). One lanyard does three jobs: pulls the pin (RSL), frees the left riser if needed (Collins), and lets the departing main pull the reserve out (MARD) (UPT instructions p. 2).
   - *Problem it solved:* the reserve's spring pilot chute is slow to get the reserve out: "3 to 4 times" slower than the Skyhook, says UPT.
8. **2009 to 2014, refinements:**
   - UPT redesigned the Vector 3's integrated RSL as a "split RSL": the left cable now passes only through a separate yellow Collins loop (UPT INSTRUCT-008 and -010, January 2009). Norway made the change mandatory on older Vector 3s in 2014, after Sun Path's similar change on the Javelin Odyssey (NLF SO 2014-2).
   - By 2011 the Skyhook II: anodized blue, with two clear covers on the hook, sealed with red thread (UPT instructions p. 3).
   - (Optional on the page: it may be too technical for students.)
9. **2010s, other makers' MARDs:** "SkyHook is the original MARD system, but since its introduction, many manufacturers have developed their own" (USPA, Marshall 2018). In 2020 Velocity launched its MARD for the Infinity, with a Collins lanyard (USPA news 2020).
10. **Today:** "Almost every skydiver is now equipped with an AAD and an RSL, with or without a MARD" (USPA, 2024 summary).

- **Visual:** a vertical timeline, years down the side, each with a small drawing of what was added: the lanyard, the 3 rings, the yellow loop, the hook. The years are a real sequence, so numbering them carries information.
- **The order the owner remembered** was Collins first, then the RSL, then the Skyhook. The sources disagree: the RSL is from 1964, the Collins lanyard from 1997–98, the Skyhook from 2003. A Collins lanyard is a part of an RSL, so it can't come before one. Asked the owner on 2026-12-12 (section 10).

### 4.3 Why it matters

- **Seconds count:** "After jettisoning a main canopy, seconds count. Every year … fatalities occur when jumpers cut away and either don't deploy a reserve or deploy it too low" (USPA, 2017 summary). An RSL starts opening the reserve the moment the main leaves, "regardless of altitude or descent rate" (same).
- **Three cases from USPA's summaries:**
  - **2018:** a very experienced jumper cut away from a spinning main at about 1,000 ft and opened the reserve at about 200 ft. She usually wore an RSL, but it wasn't connected that day. USPA: "She would likely still be alive if it had been."
  - **2019:** a jumper with more than 1,000 jumps cut away from a spin at about 1,000 ft, tried to get stable, and opened the reserve at about 300 ft. He had no RSL or MARD.
  - **2022:** a jumper spun under her main for 32 seconds, cut away at about 200 ft and never pulled the reserve. She had no RSL. USPA: at that height even an RSL might not have been enough, but it would have been the best chance.
- **Visual:** two altitude bars, like the AAD guide's, showing the 2018 and 2019 falls (1,000 ft down to 200 and 300 ft).
- **How fast** (makers' and USPA's figures, each credited):
  - Skyhook: reserve bag out at 0.2 s, line stretch at 0.4 s, reserve out at 0.5 s; "3 to 4 times faster than a pilot chute can do alone" (UPT);
  - a MARD saves about 50–100 ft over a plain RSL (USPA, Marshall 2018);
  - trying to get stable before pulling costs 400–500 ft (UPT), and it can take up to 1,000 ft to stop tumbling after a cutaway (USPA SIM 5-5 F).
- **It works with the AAD:** after a low cutaway, the AAD may need time to reach its speed, while the RSL acts at once (FAA PRH p. 2-21). "Almost every skydiver is now equipped with an AAD and an RSL" (USPA, 2024 summary).
- **In Brazil (CBPq code 2025):**
  - mandatory on tandem rigs and for students ("AI"), recommended for every other category (Art. 75);
  - student rigs must have one (Arts. 104 and 126), and so must tandem rigs (Art. 218);
  - wingsuit jumps need one, with hard housings at the cutaway (Art. 316).
- **In the US (USPA):**
  - mandatory for students until the A license (BSRs, 2-1 M);
  - recommended for everyone, preferably with a MARD, with the possible exception of canopy formation (SIM 4-3 F);
  - also recommended, with a MARD, for freefly, camera, wingsuit, movement and demo jumps (SIM 5-2, 5-7, 5-8, 5-10, 6-1).

### 4.4 How a cutaway goes (with the interactive part)

1. **You pull the cutaway handle**, hard and to full arm extension (USPA, 2019 summary). The cable on the RSL side is at least 1 inch (2.5 cm) longer, so the other riser goes first and the RSL pulls only after both have left (FAA PRH p. 2-24; USPA, 2019 and 2024 summaries).
2. **The main leaves**, and its riser pulls the RSL.
3. **The RSL pulls the reserve pin**, and the flaps open.
4. **The reserve comes out:**
   - plain RSL: the spring pilot chute jumps out and pulls the bag;
   - Skyhook: the red lanyard is hooked to the reserve bridle, so the departing main pulls the bag out at once. Once the reserve canopy is out of the freebag, you're free of the main, which flies off with the empty freebag and the reserve pilot chute still hooked to it (UPT; USPA, Marshall 2018 and Gibson 2021).
5. **You pull the reserve handle anyway.**

Other situations:

- **Only the RSL riser goes** (broken, or released early): without a Collins lanyard, the reserve opens with the main still on the other riser, and the two can tangle (FAA PRH p. 2-24; PSB 031898). With one, the other riser is freed first.
- **Total malfunction** (the main never left the container): the risers can't leave, so the RSL does nothing; only the reserve handle opens the reserve. With a Skyhook, the bridle frees itself from the Skyhook lanyard after the reserve pilot chute travels 5 ft: "It's like a race" (UPT).
- **Horseshoe** (the main still holds on to you): the risers start the reserve, then stop pulling, and the pilot chute takes over. The Skyhook may help it out of the burble before letting go (UPT).

### 4.5 RSL alone vs RSL with Skyhook

The owner asked for this to be very clear, so it gets its own section, in four parts.

**1. In one sentence each:**

- **RSL alone** pulls the reserve pin. Then the reserve's own spring pilot chute has to catch air and pull the reserve out.
- **RSL with Skyhook** pulls the pin, and the departing main pulls the reserve out of its bag, like a "super pilot chute", as UPT says (UPT; USPA SIM 4-3 F); in Portuguese "super pilotinho", the owner's word (2026-12-12). (Built first as "abre a porta", "opens the door"; the owner questioned it on 2026-12-12: in skydiving "a porta" is the plane's door, so the page now says what happens.)

**2. What you see on the rig** (three drawings from behind the shoulders, the UPT Vector as the example, numbered parts with a legend):

| What to look for | RSL alone | + Collins lanyard | + Skyhook |
|---|---|---|---|
| ① Shackle on the right riser, ② its release (a yellow tab on the Vector) | yes | yes | yes |
| ③ RSL lanyard to ④ the reserve pin, where its end is tied (next to ⑤ the reserve's silver ripcord cable, which comes over the left shoulder from the metal handle) | yes | yes | yes |
| ⑥ By the left riser, the left yellow cutaway cable comes out of its housing and passes through a yellow loop at the RSL's end before entering the 3-ring loop. The loop's label says "pass left cutaway cable through this loop only" | no | yes | yes |
| ⑦ A red lanyard leaves the RSL where the white lanyard to the pin does, and goes into the reserve's part under the flaps; only its start shows | no | no | yes |

Sources: UPT instructions pp. 2 and 4; UPT INSTRUCT-008 (the photos of a Vector 3's left shoulder); the owner's rig and the 3D page.

- Out of sight, inside, there is ⑧: the red lanyard's loop sits on the Skyhook, a metal hook sewn to the reserve bridle. It is 5 ft from the pilot chute and 7 ft from the bag, and sealed with red thread. The rigger checks it at the repack, not you (UPT instructions pp. 3–4, 9).
- Other makers route these differently, so check your own rig's manual (FAA PRH p. 5-1).

**3. Inside the reserve's part** (a cut drawing, like the AAD guide's):

- **RSL alone:** the pin holds the flaps closed; the spring pilot chute sits on top of the bag; the bridle runs from the pilot chute to the bag.
- **With Skyhook:** the same, plus the red lanyard coming in to the hook on the bridle, between the pilot chute and the bag.

**4. In a cutaway, side by side** (two strips of drawings, step by step; also the frames of "Veja a desconexão"):

| Step | RSL alone | RSL with Skyhook |
|---|---|---|
| 1 | The main leaves | The main leaves |
| 2 | The RSL pulls the pin; the flaps open | The RSL pulls the pin, and the red lanyard pulls the bridle by the hook |
| 3 | The spring pilot chute jumps out. It must catch air, and in a stable belly-to-earth fall it can hang in your burble for several seconds (USPA SIM 4-1 E) | The main drags the bag out: 0.2 s (UPT) |
| 4 | The pilot chute pulls out the bag and the lines stretch: 3 to 4 times slower than with the Skyhook (UPT) | Lines stretch: 0.4 s (UPT) |
| 5 | The reserve inflates | The reserve is out of the bag: 0.5 s (UPT) |
| 6 | The main falls away on its own | The main flies off with the empty bag and the reserve pilot chute |

**And the summary table, "o que muda":**

| | RSL alone | RSL with Skyhook |
|---|---|---|
| Pulls the reserve pin | the RSL | the RSL |
| Pulls the reserve out | the reserve's spring pilot chute | the departing main |
| Line stretch | 3 to 4 times slower than the Skyhook (UPT) | 0.4 s (UPT) |
| Altitude | — | about 50–100 ft less lost than with an RSL (USPA, Marshall 2018) |
| You stay connected to the main until… | the pin comes out | the reserve leaves its bag (USPA, Marshall 2018) |
| Leaves with the main | nothing | the empty bag and the reserve pilot chute |
| The opening | normal | not harder: you aren't at full freefall speed (UPT; USPA, Marshall 2018) |
| Total malfunction | does nothing: pull the reserve handle | does nothing: the hook lets the bridle go after 5 ft (UPT) |
| To disconnect | the release on the shackle | the same release disconnects everything (UPT instructions p. 2; USPA, Marshall 2018) |
| Pull the reserve handle? | always | always |

### 4.6 When to disconnect the RSL (table)

| Situation | What to do | Sources |
|---|---|---|
| Two canopies out | Disconnect the RSL. A cut-away main can stay attached by the RSL | CBPq AFF p. 46; CBPq emergency review pp. 39–46; USPA SIM 4-1 E; USPA Letters 2019 |
| Downplane | Disconnect the RSL and cut away the main at once | CBPq emergency review p. 46; USPA SIM 4-1 E; PIA 1997, quoted in USPA's 2021 summary |
| Landing in water | Disconnect it under canopy, before you touch the water. A packed reserve floats for 45 minutes or more | CBPq AFF p. 48; USPA SIM 4-1 G; USPA Safety Check 2021 |
| Dragged by the wind after landing | Pull one toggle all the way in; if it still drags you, disconnect the RSL and cut away | CBPq AFF p. 48; CBPq emergency review p. 65; USPA SIM 1-E; FAA PRH p. 2-23 |
| On a roof or obstacle in the wind | Disconnect it and cut away | CBPq emergency review p. 63; USPA SIM 1-A, 4-1 G |
| Power lines, feet on the ground | Disconnect it and cut away | USPA SIM 1-A, 4-1 G |
| Entangled with another jumper | Disconnect it if there's time and altitude, then cut away and get clear | USPA SIM 5-5 F; USPA Safety Check 2021 |
| Canopy formation | Usually disconnected for the whole jump | USPA SIM 4-3 F; USPA Safety Check 2021 |

- **How:** the release on the shackle frees the RSL from the riser; on the Vector it is a yellow tab (UPT instructions p. 2). Disconnecting the RSL also disables the MARD (USPA, Marshall 2018).
- **Tandem instructors in high winds:** they often disconnect for the landing. USPA weighs it: a toggle and then the release still work on the ground, but after a low collision or an accidental cutaway the RSL can't be connected again (USPA Safety Check 2021).
- Each situation follows the procedures you were taught: follow your instructor, as the 3D page says.

### 4.7 Limits, care and myths

- **At the gear check:** "hooked up and routed correctly" (USPA SIM 4-4 C), with a clear path from the shackle to the reserve ripcord (USPA, Keep an Eye Out 2020). Section 4.5 shows what to look for.
  - Never through the 3-ring's large ring: one jumper made 75 jumps with it routed that way. It could have caused a main in tow, and with a MARD it could have stopped the reserve (USPA, Keep an Eye Out 2020).
  - Not tucked between the shoulder and the harness, where it can snag (USPA, Keep an Eye Out 2019).
  - At the pin check: its end on the reserve pin (owner's rig; `equipamento#reservePin`).
- **Don't connect the risers** to each other unless the maker says so (USPA SIM 4-3 F).
- **Changes are for a rigger:**
  - risers with the RSL ring in the wrong place can open the reserve when the main opens (FAA PRH p. 2-23);
  - installing an RSL is a change to the rig's design (FAA PRH p. 2-22);
  - the Skyhook is sewn on and sealed by a rigger (UPT instructions pp. 3–4).
- **Limits:**
  - nothing in a total malfunction: pull the reserve handle;
  - with a MARD, pulling the reserve while still attached to the main has sometimes held the reserve back: its pilot chute didn't have the drag to free the MARD (USPA, Marshall 2018);
  - a collision can damage it: in 2025 one separated under load instead of leaving with the main (USPA, 2025 summary);
  - don't lower your decision altitude because of it, and below 1,000 ft don't cut away: open the reserve (USPA, Marshall 2018; USPA SIM 4-1 E).
- **Myths:**
  - "RSL is only for students": wrong, every year experienced jumpers die without one (USPA, 2018 summary).
  - "A MARD opens the reserve harder": no, you aren't at full freefall speed (UPT; USPA, Marshall 2018).
  - "From a spin it's better to get stable first": the tangle this fears is rare, and statistics show many lives saved by RSLs (FAA PRH p. 2-21). USPA knows of only one death, outside the US, where a MARD-opened reserve came out with line twists (USPA, Marshall 2018).
  - "Cameras and RSLs don't mix": "there is no real-world data to support this claim" (USPA, 2017 summary).

## 5. Drawings and the interactive part

- **Drawings, made by a script** like `scripts/draw-aad.mjs`:
  - the timeline's small drawings: the lanyard, the 3 rings, the yellow loop, the hook;
  - what you see on the rig, in three versions: RSL alone, with Collins, with Skyhook, with numbered parts (section 4.5);
  - the inside of the reserve's part, cut through, without and with the Skyhook;
  - the two cutaways side by side, step by step: RSL alone and with Skyhook;
  - the two cutaway cables, one 1 inch longer;
  - the Skyhook close up: the hook on the bridle and the red lanyard's loop.
- **"Veja a desconexão":**
  - switches:
    - **equipment:** no RSL / RSL / RSL + Collins / Skyhook (RSL + Collins + MARD);
    - **situation:** normal cutaway / only the RSL riser goes / total malfunction.
  - The 12 combinations play as steps on a drawing (one frame per step, drawn by the script), each with a caption, and end on a verdict, for example:
    - "O reserva depende só de você" (no RSL);
    - "Reserva aberto com o principal ainda preso por um tirante" (RSL without Collins, one riser);
    - "Reserva fora da bolsa em 0,5 s" (Skyhook).
  - A time strip under it shows only credited figures: UPT's 0.2 / 0.4 / 0.5 s, "3 to 4 times faster" for the pilot chute alone, "it depends on you" without an RSL. No physics model of my own.
  - Like the AAD chart, it plays once when first seen, and with reduced motion it moves step by step.
  - One data module drives the steps, the side-by-side strips of section 4.5 and the tests.

## 6. Names (pt / en), to review

| Portuguese | English | Glossary |
|---|---|---|
| RSL (Reserve Static Line), ou Stevens | RSL (reserve static line) | RSL (exists, with "Stevens") |
| Mosquetão do RSL | RSL shackle | new |
| Desconector do RSL | RSL release | new (as on the 3D page) |
| Desativar o RSL (CBPq) | Disconnect the RSL | — |
| Collins lanyard (stays in English?) | Collins lanyard | new |
| Cabos de desconexão (cabos amarelos) | Cutaway cables | new |
| Cabo do reserva | Reserve ripcord cable | new |
| MARD | MARD (main-assisted reserve deployment) | MARD (exists) |
| Skyhook | Skyhook | Skyhook (exists) |
| Fita vermelha do Skyhook | Red Skyhook lanyard | new |
| Gancho do Skyhook | The Skyhook's hook | new |
| Bolsa do reserva (free bag) | Reserve freebag | Bolsa (exists) |
| Pilotinho de mola | Spring-loaded pilot chute | as on the AAD guide |
| Punho de desconexão (vermelho) / punho do reserva (de metal) | Cutaway handle / reserve handle | both exist |

## 7. Tests

- every text on the page, in both languages, with quantities in the same order in pt and en;
- the timeline: years in order, each entry with a source;
- the 12 combinations: each has steps, captions and a verdict, and the rules hold:
  - with an RSL, the reserve opens only after both risers have gone, except with no Collins lanyard in "only the RSL riser goes";
  - nothing opens the reserve in a total malfunction except its handle;
  - the Skyhook always comes with a Collins lanyard;
- the side-by-side strips and the table agree with the same data;
- the drawings match the script;
- the menu, the sitemap, the canonical address, and the 3D parts' links to the page;
- the online link check covers the new sources.

## 8. Build order

Each stage is shown locally before anything is committed.

1. The owner reviews this plan: names, brands, cases, sections, the timeline's order.
2. Texts (pt/en), the timeline, the comparison, the tables, the drawings, sources.
3. "Veja a desconexão".
4. Glossary entries for the new names, after the owner's review.

## 9. Sources

- USPA, [Skydiver's Information Manual 2026](https://www.uspa.org/LinkClick.aspx?fileticket=KMkbZSbEhtQ%3d&portalid=0) (PDF pages):
  - 1-A: basics of a rig (p. 16); obstacle landings (p. 31);
  - 1-E: high-wind landings, RSL and MARD (pp. 67–68);
  - BSRs 2-1 M, student equipment (pp. 112–113);
  - 4-1 E: deployment emergencies, the reserve pilot chute in the burble, decision altitudes, 1,000 ft hard deck, two canopies out (pp. 135–137);
  - 4-1 G: water, power lines, buildings (pp. 140–142);
  - 4-3 F: RSL, MARD and Collins lanyard (pp. 149–150);
  - 4-4 C: the pre-flight gear check (p. 155);
  - 5-5 F: canopy entanglements, up to 1,000 ft to stop tumbling (p. 177);
  - 5-2, 5-7, 5-8, 5-10 and 6-1: freefly, camera, wingsuit, movement, demo (pp. 167, 181, 184, 207, 219);
  - glossary (pp. 233, 240, 245).
- CBPq, [Código Esportivo 2025](https://old.cbpq.org.br/site/download/i/ged/documentos/2025/09/369.pdf): Art. 75 (PDF p. 14), Art. 104 (p. 18), Art. 126 (p. 21), Art. 218 (p. 37), Art. 316 (p. 60).
- CBPq, AFF handbook (document 668, as on the site's Apostila AFF page):
  - pp. 17–18 (PDF pp. 19–20): the RSL, its side, and "não devem substituir os procedimentos corretos";
  - p. 37 (PDF p. 39): the emergency procedure;
  - p. 46 (PDF p. 48): two canopies out;
  - p. 48 (PDF p. 50): water and strong wind;
  - p. 62 (PDF p. 64): "Para que serve o Stevens/Skyhook?".
- CBPq, [Emergências](https://old.cbpq.org.br/site/download/i/ged/documentos/2023/03/657.pdf) (document 657, as on the site's emergency review page): PDF pp. 39–46 (two canopies out), 62 (water), 63 (roof), 65 (strong wind).
- FAA, [Parachute Rigger Handbook](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/prh_change1.pdf) (FAA-H-8083-17A with Change 1, 2015):
  - pp. 2-21 to 2-24 (PDF pp. 45–48): history (the Stevens System of 1964, student piggybacks, the PIA in 1990), RSL and AAD together, the four designs, the riser ring, the shackle, the cable differential;
  - p. 5-1: RSL and MARD setups differ from rig to rig;
  - p. 5-17: the rigger is responsible for the RSL.
- UPT, [Skyhook](https://uptvector.com/skyhook-overview/): timings, total malfunction, horseshoe, spins.
- UPT, [SkyHook RSL Packing Instructions](https://uptvector.com/wp-content/uploads/2018/09/09109skyhPackIns-2.pdf) (INSTRUCT-001 Rev 3, 2011): the four parts, the yellow tab, the Collins loop, the hook's direction and place on the bridle, the Skyhook II.
- UPT, INSTRUCT-008 and INSTRUCT-010 (January 2009), the "split RSL" on the Vector 3, with photos of the left shoulder; attached to the Norwegian federation's [service order 2014-2](https://nlf.no/siteassets/fallskjerm/serviceordre/so-2014-02-upt-vector-med-skyhook-bytte-til-split-collins-lanyard.pdf), which also mentions Sun Path's change on the Javelin.
- Relative Workshop:
  - [PSB 031898, "Collins Lanyard"](https://web.archive.org/web/2024id_/https://paraorg.dfv.aero/uploads/1998-3189_s_imi_rws_collins-lanyard_31898.pdf) (March 1998), as archived from the DFV's site, which was unreachable on 2026-12-12;
  - [PSB 20031203, "Skyhook RSL"](https://pia.com/wp-content/uploads/SB_PSB20031203.pdf) (December 2003): Skyhook rigs shipping by October 2003.
- USPA articles:
  - Riley Marshall, [MARDs—How They Work and What to Expect](https://www.uspa.org/mardshow-they-work-and-what-to-expect) (2018);
  - [Safety Check: Should You Disconnect Your RSL or MARD?](https://www.uspa.org/Discover/News/safety-check-should-you-disconnect-your-rsl-or-mard) (2021);
  - [Keep an Eye Out: RSL Lanyard](https://www.uspa.org/keep-an-eye-out-rsl-lanyard) (2019);
  - [Keep an Eye Out: Improper RSL Routing](https://www.uspa.org/keep-an-eye-out-improper-rsl-routing) (2020);
  - [Letters](https://www.uspa.org/about-uspa/uspa-news/letters-18) (October 2019): the main kept on by the RSL after a two-out cutaway;
  - [Velocity Sports Equipment Releases MARD for Infinity Container](https://www.uspa.org/about-uspa/uspa-news/velocity-sports-equipment-releases-mard-for-infinity-container) (2020);
  - Kevin Gibson, [Piggybacks and Three-Ring Circuses](https://www.uspa.org/piggybacks-and-three-ring-circusesa-slightly-irreverent-look-back-at-skydiving-equipment) (2021): Perry Stevens, the 3-ring, MARDs.
- USPA fatality summaries:
  - [2017](https://www.uspa.org/malfunction-malfunction-malfunctionthe-2017-fatality-summary);
  - [2018](https://www.uspa.org/a-record-lowthe-2018-fatality-summary);
  - [2019](https://www.uspa.org/striving-for-zerothe-2019-fatality-summary);
  - [2021](https://www.uspa.org/a-positive-directionthe-2021-fatality-summary) (the PIA's 1997 two-canopy study);
  - [2022](https://www.uspa.org/about-uspa/uspa-news/a-step-backwardthe-2022-fatality-summary);
  - [2024](https://www.uspa.org/a-milestone-in-safetythe-2024-fatality-summary);
  - [2025](https://www.uspa.org/uspa-news/a-need-for-vigilance-the-2025-fatality-summary).
- Aerodyne, [Icon](https://www.flyaerodyne.com/icons/): the Skyhook option and the AeroMARD.
- Google Patents, [US 7,118,073](https://patents.google.com/patent/US7118073B2/en), "Skyhook reserve parachute deployment system" (W. Booth; filed 2003, granted 2006).
- The site's own 3-ring guide (`tres-argolas`): Bill Booth's 3-ring release, 1976.

## 10. Open questions for the owner

1. **Name, address and menu:** "RSL, Collins e Skyhook" at `/rsl`, in the menu as "RSL e Skyhook", under Guias after "DAA"?
2. **MARD brands:** the Skyhook in detail and the others only named. Is that right, or do your students meet another MARD often enough to explain it too?
3. **Cases:** use USPA's three cases (2018, 2019, 2022) to show why, as the AAD guide uses the 2025 ones?
4. **"Veja a desconexão":** build it, or keep the page static with the drawings?
5. **Names:** section 6, above all whether "Collins lanyard" stays in English, and "mosquetão" for the shackle.
6. **The timeline's order (asked 2026-12-12):** the owner remembered Collins, then RSL, then Skyhook. The sources give RSL (1964), then Collins (1997–98), then Skyhook (2003). Follow the sources, unless the owner has material that says otherwise?

Answers (2026-12-12):

1. The owner found `/rsl` alone misleading and asked for a suggestion: `/rsl-skyhook` (it names the two systems the page compares; the Collins lanyard is part of the RSL). Title "RSL, Collins e Skyhook", menu "RSL e Skyhook".
2. Focus on the Skyhook; the other MARDs only named.
3. Use USPA's cases.
4. Build "Veja a desconexão", focused on making clear the difference and the value of each system.
5. "Collins" in both languages ("Collins lanyard" not translated).
6. Follow the sources' order: RSL (1964), Collins lanyard (1998), Skyhook (2003).

## 11. As built (2026-12-12)

- **Address and names:** `/rsl-skyhook`; "RSL, Collins e Skyhook" / "RSL, Collins and Skyhook" as the title, "RSL e Skyhook" / "RSL & Skyhook" in the menu, under Guias after the AAD guide. The 3D gear's RSL, RSL release and Skyhook parts link to it.
- **Sections:** as in section 3. The parts are three rows (the name, then what it does), each built on the one before. The timeline is the sources' order, with the RSL, the Collins lanyard and the Skyhook marked.
- **"Veja a desconexão"** (`js/rsl.js`, drawings by `js/rsl-scene.js`): four rigs (no RSL, RSL, RSL + Collins, Skyhook) by three situations (normal cutaway, only the RSL riser releases, total malfunction), 3 to 7 steps each, a jumper from behind under the main; a line says what each rig adds, and each cutaway ends on how it went: by itself, with the main still on (danger: only the RSL without Collins in the one-riser case), or only by the reserve handle. It plays once when first seen; with reduced motion it waits. Only UPT's Skyhook times are shown.
- **Section 5:** the one-sentence difference; the gear check drawn from behind in three rigs plus the shackle from the front, with numbered parts and a table of which rig has which (where the RSL and the reserve handle's cable run hidden inside the rig, they are dashed, as the owner's rig and the 3D page show only their ends); the reserve cut through without and with the Skyhook; the two cutaways side by side in one grid (a column per stage), which scrolls sideways on a phone with both rows together; and the "what changes" table.
- **Units:** altitudes only, with the units switch (feet by default). The switch moved from `js/aad.js` to `js/units.js` (`mountUnitsSwitch`, texts under `units.switch`, pills styled in `css/guide.css`), so both guides share it; a switch can show only some kinds (`data-units-kinds`).
- **Also fixed:** the AAD guide cited the SIM's AAD section as "5-G"; in the 2026 SIM it is 4-3 G.
- **Link check:** the Internet Archive's copy of the 1998 Collins bulletin is not checked before commits (it answers automated requests with "429 Too Many Requests").
- **Wording the owner changed after reviewing the build (2026-12-12):** "abre a porta" replaced with what happens ("puxa o pino do reserva"), since in skydiving "a porta" is the plane's door; "pilotinho gigante" became "super pilotinho" (English: UPT's "super pilot chute"); "bolsa do reserva" is followed by "(freebag)", the word Brazilian jumpers use. The rest of the wording list (items 1 to 25 sent to the owner) is still to be reviewed.
- **Not done:** glossary entries for the new names (Collins, desconector do RSL, gancho do Skyhook…), until the owner reviews them.
