// THE CONTENT OF THE APP: what the child compares and sorts. app.js is the engine that shows it.
//
// makeRound(activity, level) returns the tasks of one round (APP.roundLength of them). A task is one of:
//   pick    tap the biggest / the smallest / the two that are equal
//           { type, say, hint, items: [{ img, alt, f }], answer: [index, …] }
//   order   put three in a row, smallest first (drag into the slots, or tap them in order)
//           { type, say, hint, items, ghost }   items[i].rank = 0 smallest … 2 biggest
//   sort    put each thing in the right one of two baskets (drag, or tap the thing and then the basket)
//           { type, say, hint, select, baskets: [{ sign: { img, f }, alt }], items: [{ img, alt, f, basket }] }
//   groups  where are there most / fewest? (two groups of 1–6, laid out like the dots on a die)
//           { type, say, hint, groups: [{ n, img, alt }], answer }
// `say` and `hint` are ids of recorded lines (ljud/<id>.mp3); SAY below has their text for the screen.
// `f` is the size of a picture, 1 = the largest. Sizes are the only thing that differs where size is asked.
//
// Levels 1–3 per activity: they go up after three right on the first try in a row, down when Kotten
// had to show the answer.

export const APP = {
  title: 'Sortera med Kotten',
  storageKey: 'sorterakotten', // progress on this device only
  roundLength: 5,
  maxLevel: 3,
};

// The text of every recorded line (the same as ljud/lines.json): shown in Kotten's speech bubble for the adult
export const SAY = {
  hej: 'Hej! Jag är Kotten. Vad vill du göra? Tryck på en bild.',
  'storst-sten': 'Tryck på den största stenen.',
  'minst-sten': 'Tryck på den minsta stenen.',
  'storst-apple': 'Tryck på det största äpplet.',
  'minst-apple': 'Tryck på det minsta äpplet.',
  'storst-kotte': 'Tryck på den största kotten.',
  'minst-kotte': 'Tryck på den minsta kotten.',
  'lika-stora': 'Två av dem är lika stora. Tryck på båda.',
  'hint-storst': 'Nästan! Titta noga. Vilken är allra störst?',
  'hint-minst': 'Nästan! Titta noga. Vilken är allra minst?',
  'hint-lika': 'Nästan! Leta efter två som är precis lika stora.',
  ordning: 'Lägg dem i rad. Den minsta först, sedan den mellanstora, och den största sist.',
  'hint-ordning': 'Nästan! Vilken är minst av dem som är kvar?',
  'sort-farg': 'Sortera efter färg. Lägg varje boll i korgen med samma färg.',
  'sort-form': 'Sortera efter form. Lägg varje kloss i korgen med samma form.',
  'sort-storlek': 'Sortera efter storlek. Alla stora i den här korgen, och alla små i den där.',
  'hint-farg': 'Nästan! Vilken färg har den? Titta på korgarna.',
  'hint-form': 'Nästan! Vilken form har den? Titta på korgarna.',
  'hint-storlek': 'Nästan! Är den stor eller liten?',
  'valj-korg': 'Tryck på korgen där den ska ligga.',
  flest: 'Var är det flest? Tryck där det finns flest.',
  farst: 'Var är det minst? Tryck där det finns minst.',
  'hint-flest': 'Nästan! Vi räknar tillsammans. Peka på varje sak. Var är det flest?',
  'hint-farst': 'Nästan! Vi räknar tillsammans. Peka på varje sak. Var är det minst?',
  'ratt-1': 'Ja! Det stämmer.',
  'ratt-2': 'Bra! Precis så.',
  'ratt-3': 'Snyggt gjort!',
  'ratt-4': 'Ja, rätt!',
  visa: 'Titta, så här blir det. Nu tar vi nästa.',
  klar: 'Hurra! Du klarade alla fem! Vill du spela en gång till?',
};

// The four activities on the start screen (the label is for the adult; the child sees the picture)
export const ACTIVITIES = [
  { id: 'storlek', label: 'Störst och minst' },
  { id: 'ordning', label: 'I ordning' },
  { id: 'sortera', label: 'Sortera' },
  { id: 'flest', label: 'Flest och minst' },
];

const KINDS = {
  sten: { img: 'bilder/stone.svg', alt: 'sten' },
  apple: { img: 'bilder/apple.svg', alt: 'äpple' },
  kotte: { img: 'bilder/cone.svg', alt: 'kotte' },
};
const BALLS = {
  red: { img: 'bilder/ball-red.svg', alt: 'röd boll' },
  blue: { img: 'bilder/ball-blue.svg', alt: 'blå boll' },
  yellow: { img: 'bilder/ball-yellow.svg', alt: 'gul boll' },
};
const SHAPES = {
  circle: { img: 'bilder/shape-circle.svg', alt: 'rund kloss' },
  square: { img: 'bilder/shape-square.svg', alt: 'fyrkantig kloss' },
  triangle: { img: 'bilder/shape-triangle.svg', alt: 'trekantig kloss' },
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
const kindIds = Object.keys(KINDS);

// ---- störst / minst / lika ----
const PICK_SIZES = {
  1: [[1, 0.5]],
  2: [[1, 0.72, 0.46], [1, 0.7, 0.48]],
  3: [[1, 0.84, 0.68, 0.52], [1, 0.82, 0.64, 0.48]],
};
function pickTask(level, ask, kind) {
  const sizes = shuffle(pick(PICK_SIZES[level]));
  const want = ask === 'storst' ? Math.max(...sizes) : Math.min(...sizes);
  return {
    type: 'pick',
    say: `${ask}-${kind}`,
    hint: `hint-${ask}`,
    items: sizes.map((f) => ({ ...KINDS[kind], f })),
    answer: [sizes.indexOf(want)],
  };
}
function equalTask(level, kind) {
  // three of a kind, two of them the same size; the odd one clearly bigger or smaller
  const same = level >= 3 ? pick([0.62, 0.8]) : pick([0.55, 0.9]);
  const odd = same > 0.7 ? same - (level >= 3 ? 0.26 : 0.38) : same + (level >= 3 ? 0.26 : 0.4);
  const sizes = shuffle([same, same, odd]);
  return {
    type: 'pick',
    say: 'lika-stora',
    hint: 'hint-lika',
    items: sizes.map((f) => ({ ...KINDS[kind], f })),
    answer: sizes.map((f, i) => (f === same ? i : -1)).filter((i) => i >= 0),
  };
}

// ---- i ordning ----
const ORDER_SIZES = { 1: [0.45, 0.72, 1], 2: [0.58, 0.8, 1], 3: [0.68, 0.84, 1] };
function orderTask(level, kind) {
  const items = ORDER_SIZES[level].map((f, rank) => ({ ...KINDS[kind], f, rank }));
  let shuffled = shuffle(items);
  // never already in order
  while (shuffled.every((it, i) => it.rank === i)) shuffled = shuffle(items);
  return { type: 'order', say: 'ordning', hint: 'hint-ordning', items: shuffled, ghost: level === 1 };
}

// ---- sortera: färg, form, storlek ----
function sortTask(level, by) {
  const n = level === 1 ? 4 : 6;
  let pair, make, sign;
  if (by === 'farg' || by === 'form') {
    const set = by === 'farg' ? BALLS : SHAPES;
    pair = shuffle(Object.keys(set)).slice(0, 2);
    // from level 2 the things also differ in size – sort by colour or shape all the same
    const size = () => (level === 1 ? 0.8 : pick([0.6, 0.8, 1]));
    make = (b) => ({ ...set[pair[b]], f: size(), basket: b });
    sign = (b) => ({ sign: { img: set[pair[b]].img, f: 0.9 }, alt: `korgen för ${set[pair[b]].alt}` });
  } else {
    const kind = pick(kindIds);
    const [big, small] = level === 3 ? [0.95, 0.62] : [1, 0.5];
    make = (b) => ({ ...KINDS[kind], alt: `${b === 0 ? 'stor' : 'liten'} ${KINDS[kind].alt}`, f: b === 0 ? big : small, basket: b });
    sign = (b) => ({ sign: { img: KINDS[kind].img, f: b === 0 ? 1 : 0.5 }, alt: b === 0 ? 'korgen för stora' : 'korgen för små' });
  }
  const half = Array.from({ length: n }, (_, i) => i % 2);
  return {
    type: 'sort',
    say: `sort-${by}`,
    hint: `hint-${by}`,
    select: 'valj-korg',
    baskets: [sign(0), sign(1)],
    items: shuffle(half.map(make)),
  };
}

// ---- flest / minst (the id 'farst' is kept: it names the sound file and the saved progress) ----
function groupsTask(level, ask) {
  const gap = level === 1 ? 3 : level === 2 ? 2 : 1;
  let a, b;
  do {
    a = 1 + Math.floor(Math.random() * 6);
    b = 1 + Math.floor(Math.random() * 6);
  } while (Math.abs(a - b) < gap || (level > 1 && Math.abs(a - b) > gap + 1));
  const kind = pick([...kindIds, 'ball']);
  const look = kind === 'ball' ? BALLS[pick(Object.keys(BALLS))] : KINDS[kind];
  const groups = [a, b].map((n) => ({ n, ...look }));
  const answer = ask === 'flest' ? (a > b ? 0 : 1) : (a < b ? 0 : 1);
  return { type: 'groups', say: ask, hint: `hint-${ask}`, groups, answer };
}

export function makeRound(activity, level) {
  const L = Math.max(1, Math.min(APP.maxLevel, level));
  const kinds = shuffle([...kindIds, ...kindIds]);
  if (activity === 'storlek') {
    const asks = shuffle(['storst', 'storst', 'minst', 'minst', pick(['storst', 'minst'])]);
    const tasks = asks.map((ask, i) => pickTask(L, ask, kinds[i]));
    // from level 2: one task asks for the two that are the same size ("lika")
    if (L >= 2) tasks[2 + Math.floor(Math.random() * 3)] = equalTask(L, kinds[5]);
    return tasks;
  }
  if (activity === 'ordning') return Array.from({ length: APP.roundLength }, (_, i) => orderTask(L, kinds[i]));
  if (activity === 'sortera') return ['farg', 'farg', 'form', 'form', 'storlek'].map((by) => sortTask(L, by));
  // flest / minst
  return shuffle(['flest', 'flest', 'farst', 'farst', pick(['flest', 'farst'])]).map((ask) => groupsTask(L, ask));
}
