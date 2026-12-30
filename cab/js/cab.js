// The reportable parts of one side of a maimai cab. models/cab.glb names its meshes the same way.
export const PARTS = [
  ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => [{ id: `button ${n}` }, ...['A', 'D', 'E', 'B'].map((ring) => ({ id: `sensor ${ring}${n}` }))]),
  { id: 'sensor C1' }, { id: 'sensor C2' },
];

// one of each on the whole cab, so their report names carry no side
export const SHARED = ['camera', 'card reader', 'timezone reader'];

export const EXTRAS = ['screen', 'camera', 'speaker', 'headphone jack', 'card reader', 'timezone reader', 'blue arrow', 'red arrow'];

// what can be wrong, by kind of part; supabase/schema.sql accepts the same labels
const WRONG = {
  sensor: ['Too sensitive', 'Unresponsive (Doesn’t register)'],
  button: ['Not responding', 'Stuck down', 'Presses by itself', 'Broken or loose cap'],
  arrow: ['Not responding', 'Stuck down', 'Presses by itself'],
  'headphone jack': ['No sound', 'Loose or broken jack'],
  camera: ['Black or no image'],
  'card reader': ['Card not read'],
  'timezone reader': ['Card not read', 'Swipe not working', 'Screen or light off', 'Cracked or damaged'],
  screen: ['Dimmer or discoloured', 'Flickering or lines', 'Cracked or scratched', 'Dirty or smudged'],
  speaker: ['No sound', 'Crackling'],
};
/** The choices for a full part name such as "1P button 3". */
export function problemsFor(part) {
  const id = part.replace(/^(1P|2P) /, '');
  const kind = id.startsWith('sensor') ? 'sensor' : id.startsWith('button') ? 'button' : id.endsWith('arrow') ? 'arrow' : id;
  return [...(WRONG[kind] ?? []), 'Something else'];
}
