/**
 * The parts of the 3D rig (equipamento.html), as data: the 3D model (model.js) tags each piece with
 * its part's id, and the page builds the parts list and the info panel from here.
 *
 * Each part has an id (its texts are gear3d.parts.<id>.name and .text in the i18n files), a group
 * in the parts list and, when the glossary has it, the id of its entry (data/glossary.json), linked
 * as glossary#<id>. A flap hides other parts until it's opened, as in a gear check. The rig is a
 * student rig, like the UPT Vector SE and the rigs in the CBPq AFF handbook.
 */

/** The parts list's groups, in order (texts: gear3d.groups.<id>). */
export const GROUPS = Object.freeze(['container', 'harness', 'handles', 'main', 'reserve', 'safety', 'jumper']);

export const PARTS = Object.freeze([
  { id: 'container', group: 'container', glossary: 'term-container' },
  { id: 'reservePinFlap', group: 'container', flap: ['reservePin', 'reserveLoop', 'seal', 'skyhook'] },
  { id: 'mainPinFlap', group: 'container', flap: ['mainPin', 'mainLoop', 'bridle'] },
  { id: 'riserCovers', group: 'container', flap: ['risers'] },
  { id: 'boc', group: 'container' },

  { id: 'harness', group: 'harness', glossary: 'term-harness' },
  { id: 'threeRings', group: 'harness', glossary: 'term-three-ring-release', page: 'tres-argolas' },
  { id: 'chestStrap', group: 'harness', glossary: 'term-chest-strap' },
  { id: 'legStraps', group: 'harness', glossary: 'term-leg-straps' },
  { id: 'mlwAdjusters', group: 'harness' },

  { id: 'mainHandle', group: 'handles', glossary: 'term-hand-deploy-pilot-chute' },
  { id: 'cutawayHandle', group: 'handles', glossary: 'term-cutaway-handle' },
  { id: 'reserveHandle', group: 'handles', glossary: 'term-reserve-handle' },

  { id: 'mainPin', group: 'main', glossary: 'term-closing-pin' },
  { id: 'mainLoop', group: 'main', glossary: 'term-closing-loop' },
  { id: 'bridle', group: 'main', glossary: 'term-bridle' },
  { id: 'risers', group: 'main', glossary: 'term-risers' },

  { id: 'reservePin', group: 'reserve', glossary: 'term-closing-pin' },
  { id: 'reserveLoop', group: 'reserve', glossary: 'term-closing-loop' },
  { id: 'seal', group: 'reserve' },

  { id: 'aad', group: 'safety', glossary: 'acronym-aad', page: 'aad' },
  { id: 'rsl', group: 'safety', glossary: 'acronym-rsl', page: 'rsl-skyhook' },
  { id: 'rslRelease', group: 'safety', glossary: 'acronym-rsl', page: 'rsl-skyhook' },
  { id: 'skyhook', group: 'safety', glossary: 'term-skyhook', page: 'rsl-skyhook' },

  // What the student wears besides the rig; the helmet, its radio and the goggles are mandatory for students.
  { id: 'helmet', group: 'jumper' },
  { id: 'radio', group: 'jumper', glossary: 'term-radio' },
  { id: 'goggles', group: 'jumper' },
  { id: 'altimeter', group: 'jumper', glossary: 'term-altimeter' },
]);

const BY_ID = new Map(PARTS.map((part) => [part.id, part]));

/** A part by its id (undefined if there's none). */
export const partById = (id) => BY_ID.get(id);

/** The flap that hides a part until it's opened, or null. (The RSL also shows at the front, by the 3 rings.) */
export function flapOf(id) {
  return PARTS.find((part) => part.flap?.includes(id))?.id ?? null;
}

/** The address of a part's glossary entry, or null when the glossary hasn't got it. */
export const glossaryLink = (part) => (part.glossary ? `glossary#${part.glossary}` : null);
