// The engine: rounds, feedback, rising difficulty, sound, recorded speech, Kotten's moods, reward and
// progress kept on the device. Built on Skolappar's "grund" starter; extended with four kinds of play
// (pick, order, sort, groups) and drag-or-tap. The content is in tasks.js.
import { APP, SAY, ACTIVITIES, makeRound } from './tasks.js';

const $ = (id) => document.getElementById(id);
const screens = ['start', 'task', 'done'];
const show = (name) => {
  screens.forEach((s) => { $(s).hidden = s !== name; });
  $('home').hidden = name === 'start';
  $('progress').hidden = name === 'start';
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- progress, on this device only (no account, nothing leaves the device) ----
const store = {
  read() {
    try { return JSON.parse(localStorage.getItem(APP.storageKey)) || {}; } catch { return {}; }
  },
  write(patch) {
    try { localStorage.setItem(APP.storageKey, JSON.stringify({ ...this.read(), ...patch })); } catch { /* private mode: play without saving */ }
  },
};

// ---- what the maker learns: anonymous counts through skolappar's snippet (kotten.js), if it is loaded ----
const report = (name, value) => window.skolappar?.event(name, value);

// ---- the revision: from skolappar:version and skolappar:updated in <head>, shown on the start screen ----
(() => {
  const meta = (name) => document.querySelector(`meta[name="skolappar:${name}"]`)?.content?.trim();
  const at = $('version');
  if (at && meta('version')) at.textContent = `Version ${meta('version')}${meta('updated') ? ` · uppdaterad ${meta('updated')}` : ''}`;
})();

// ---- sound effects: made in the browser, so there are no files to load or license ----
let soundOn = store.read().sound !== false;
let audio;
function tone(notes) {
  if (!soundOn) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    let at = audio.currentTime;
    for (const [hz, seconds] of notes) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.12, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
      osc.connect(gain).connect(audio.destination);
      osc.start(at);
      osc.stop(at + seconds);
      at += seconds * 0.8;
    }
  } catch { /* no sound on this device: the app works without it */ }
}
const sounds = {
  pop: () => tone([[520, 0.08], [780, 0.12]]),
  right: () => tone([[660, 0.12], [880, 0.2]]),
  wrong: () => tone([[260, 0.18]]),
  done: () => tone([[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.3]]),
};
function paintSound() {
  $('sound').textContent = soundOn ? '🔊' : '🔇';
  $('sound').setAttribute('aria-pressed', String(soundOn));
  $('sound').setAttribute('aria-label', soundOn ? 'Ljud på' : 'Ljud av');
}

// ---- speech: recorded lines (ljud/<id>.mp3), the same voice on every device and offline too. No browser
// speech, not even as a fallback: without the file the line is simply not heard – Kotten's bubble shows it. ----
// the app's version on every file: a re-recorded line is not played from an old cache
const LINES_V = document.querySelector('meta[name="skolappar:version"]')?.content?.trim() || '';
let playing = null;
let stopPlaying = null;
let current = 'hej';
function speak(id) {
  if (stopPlaying) stopPlaying();
  return new Promise((resolve) => {
    if (!soundOn || !id) { resolve(); return; }
    const line = new Audio(`ljud/${id}.mp3?v=${LINES_V}`);
    playing = line;
    const end = () => {
      if (playing === line) { playing = null; stopPlaying = null; }
      resolve();
    };
    stopPlaying = () => { line.pause(); end(); };
    line.addEventListener('ended', end);
    line.addEventListener('error', end);
    line.play().catch(end);
  });
}
// Kotten says a line: the bubble shows it (for the adult), the recording plays (for the child)
function say(id, mood) {
  current = id;
  $('prompt').textContent = SAY[id] || '';
  if (mood) setMood(mood);
  return speak(id);
}
// wait for a line, but never longer than `ms` (a line that cannot play must not stop the game)
const sayAndWait = (id, mood, ms = 6000) => Promise.race([say(id, mood), wait(ms)]);
function setMood(mood) { $('kotten').src = `kotten/${mood}.svg`; }

// ---- levels, one per activity ----
const levels = { ...(store.read().levels || {}) };
const levelOf = (activity) => Math.min(levels[activity] || 1, APP.maxLevel);
// for the snippet: one number per activity and level (störst/minst 1–3, ordning 4–6, sortera 7–9, flest 10–12)
const levelCode = (activity) => ACTIVITIES.findIndex((a) => a.id === activity) * APP.maxLevel + levelOf(activity);

// ---- a round ----
let round; // { activity, tasks, index, firstTry, streak }
let task; // the task on the screen; task.tries counts wrong tries, task.shown when Kotten showed the answer
let busy = false;

function paintProgress() {
  const bar = $('progress');
  bar.replaceChildren();
  for (let i = 0; i < APP.roundLength; i++) {
    const pip = document.createElement('span');
    pip.className = i < round.index ? 'pip done' : i === round.index ? 'pip now' : 'pip';
    bar.append(pip);
  }
  bar.setAttribute('aria-valuenow', String(round.index));
  bar.setAttribute('aria-valuemax', String(APP.roundLength));
}

function start(activity) {
  round = { activity, tasks: makeRound(activity, levelOf(activity)), index: 0, firstTry: 0, streak: 0 };
  show('task');
  report('round_start');
  report('level', levelCode(activity));
  nextTask();
}

function nextTask() {
  busy = false;
  task = round.tasks[round.index];
  task.tries = 0;
  paintProgress();
  const stage = $('stage');
  stage.replaceChildren();
  stage.className = `stage ${task.type}`;
  ({ pick: renderPick, order: renderOrder, sort: renderSort, groups: renderGroups })[task.type](stage);
  say(task.say, 'vantar');
}

// a wrong try: a gentle sound, the thing wiggles, Kotten looks encouraging. The caller says the hint or shows.
function wrong(el) {
  task.tries += 1;
  report('hint');
  sounds.wrong();
  setMood('forsok');
  if (el) {
    el.classList.remove('wiggle');
    void el.offsetWidth; // restart the animation
    el.classList.add('wiggle');
  }
}

// Kotten shows the answer (after two tries), then the next task
async function showAnswer(reveal) {
  busy = true;
  task.shown = true;
  setMood('granskar');
  reveal();
  await sayAndWait('visa', 'granskar', 5000);
  await wait(soundOn ? 500 : 2200);
  solved();
}

let praise = 0;
async function solved() {
  busy = true;
  const firstTry = task.tries === 0 && !task.shown;
  if (firstTry) { round.firstTry += 1; round.streak += 1; } else round.streak = 0;
  const { activity } = round;
  // difficulty: up after three right on the first try in a row, down when Kotten had to show the answer
  if (round.streak >= 3 && levelOf(activity) < APP.maxLevel) {
    levels[activity] = levelOf(activity) + 1;
    round.streak = 0;
    report('level', levelCode(activity));
  } else if (task.shown && levelOf(activity) > 1) levels[activity] = levelOf(activity) - 1;
  store.write({ levels });
  round.index += 1;
  paintProgress();
  if (!task.shown) {
    sounds.right();
    praise = (praise % 4) + 1;
    await Promise.all([sayAndWait(`ratt-${praise}`, praise % 2 ? 'godkand' : 'gillar', 3500), wait(1100)]);
  }
  await wait(300);
  if (round.index >= APP.roundLength) finish(); else nextTask();
}

function starCount(n) { return n >= APP.roundLength ? 3 : n >= APP.roundLength * 0.6 ? 2 : 1; }
const starText = (got) => '★'.repeat(got) + '☆'.repeat(3 - got);

function finish() {
  const got = starCount(round.firstTry);
  const best = store.read().best || {};
  best[round.activity] = Math.max(best[round.activity] || 0, got);
  store.write({ best, levels });
  report('round_done', Math.round((round.firstTry / APP.roundLength) * 100));
  $('result').innerHTML = `<span class="big-stars" aria-hidden="true">${starText(got)}</span><span class="small">${round.firstTry} av ${APP.roundLength} på första försöket</span>`;
  const reward = $('reward');
  reward.replaceChildren();
  ['⭐', '🍎', '✨', '🌟', '🎈', '⭐', '✨', '🍂'].forEach((symbol, i, all) => {
    const span = document.createElement('span');
    const angle = (i / all.length) * Math.PI * 2;
    span.textContent = symbol;
    span.style.setProperty('--dx', `${Math.cos(angle) * 4.2}em`);
    span.style.setProperty('--dy', `${Math.sin(angle) * 3.4}em`);
    reward.append(span);
  });
  show('done');
  sounds.done();
  current = 'klar';
  setTimeout(() => speak('klar'), 500);
}

// ---- pictures ----
function picture(item, cls = 'thing') {
  const img = document.createElement('img');
  img.src = item.img;
  img.alt = item.alt;
  img.className = cls;
  img.draggable = false;
  img.style.setProperty('--f', item.f ?? 1);
  return img;
}
function tick(el) {
  const mark = document.createElement('span');
  mark.className = 'tick';
  mark.textContent = '✓';
  mark.setAttribute('aria-hidden', 'true');
  el.append(mark);
}

// ---- drag OR tap: pointer events, so a finger, a pen and a mouse all work. A short press is a tap. ----
function dragOrTap(el, { onTap, onDrop, targets }) {
  el.addEventListener('click', (e) => { if (e.detail === 0 && !busy && !el.dataset.done) onTap(); }); // keyboard
  el.addEventListener('pointerdown', (e) => {
    if (busy || el.dataset.done || e.button > 0) return;
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    let dragging = false;
    let over = null;
    try { el.setPointerCapture(e.pointerId); } catch { /* fine */ }
    const under = (x, y) => targets().find((t) => {
      const r = t.getBoundingClientRect();
      return x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 12 && y <= r.bottom + 12;
    }) || null;
    const move = (ev) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!dragging && Math.hypot(dx, dy) > 12) { dragging = true; el.classList.add('dragging'); }
      if (!dragging) return;
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      const now = under(ev.clientX, ev.clientY);
      if (now !== over) { over?.classList.remove('over'); now?.classList.add('over'); over = now; }
    };
    const end = (ev, cancelled) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      over?.classList.remove('over');
      el.classList.remove('dragging');
      if (!dragging) { el.style.transform = ''; if (!cancelled && !busy) onTap(); return; }
      const target = cancelled ? null : under(ev.clientX, ev.clientY);
      const ok = target && !busy ? onDrop(target) : false;
      el.style.transform = '';
      if (!ok) { el.classList.add('back'); setTimeout(() => el.classList.remove('back'), 300); }
    };
    const up = (ev) => end(ev, false);
    const cancel = (ev) => end(ev, true);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
  });
}

// ---- pick: tap the biggest / the smallest / the two that are the same size ----
function renderPick(stage) {
  const row = document.createElement('div');
  row.className = 'row';
  task.got = 0;
  task.items.forEach((item, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'item';
    b.setAttribute('aria-label', `${item.alt} ${i + 1}`);
    b.append(picture(item));
    b.addEventListener('click', () => onPick(b, i));
    row.append(b);
  });
  stage.append(row);
}
function onPick(b, i) {
  if (busy || b.classList.contains('chosen')) return;
  if (task.answer.includes(i)) {
    b.classList.add('chosen');
    tick(b);
    task.got += 1;
    if (task.got >= task.answer.length) solved(); else { sounds.pop(); setMood('gillar'); }
    return;
  }
  wrong(b);
  if (task.tries >= 2) {
    showAnswer(() => {
      [...$('stage').querySelectorAll('.item')].forEach((el, k) => {
        if (task.answer.includes(k) && !el.classList.contains('chosen')) { el.classList.add('shown'); tick(el); }
      });
    });
  } else say(task.hint, 'forsok');
}

// ---- order: three in a row, smallest first ----
function renderOrder(stage) {
  const tray = document.createElement('div');
  tray.className = 'row tray';
  const slots = document.createElement('div');
  slots.className = 'row slots';
  task.placed = 0;
  const slotEls = [0, 1, 2].map((k) => {
    const s = document.createElement('div');
    s.className = 'slot';
    s.dataset.slot = String(k);
    if (task.ghost) {
      const ghost = picture({ ...task.items.find((it) => it.rank === k), alt: '' }, 'thing ghost');
      ghost.setAttribute('aria-hidden', 'true');
      s.append(ghost);
    }
    slots.append(s);
    return s;
  });
  const steps = document.createElement('div');
  steps.className = 'steps';
  steps.setAttribute('aria-hidden', 'true');
  steps.innerHTML = '<svg viewBox="0 0 300 30" preserveAspectRatio="none"><path d="M6 24 L294 4 L294 26 L6 26 Z" fill="#c9b99a"/></svg>';
  task.items.forEach((item) => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'item';
    b.setAttribute('aria-label', item.alt);
    b.append(picture(item));
    dragOrTap(b, {
      targets: () => slotEls.filter((s) => !s.querySelector('.item')),
      onTap: () => {
        // a tap puts it in the next free slot – if it is the smallest of those left
        if (item.rank === task.placed) place(b, slotEls[item.rank]);
        else orderWrong(b, slotEls);
      },
      onDrop: (slot) => {
        if (Number(slot.dataset.slot) === item.rank) { place(b, slot); return true; }
        orderWrong(b, slotEls);
        return false;
      },
    });
    item.el = b;
    cell.append(b);
    tray.append(cell);
  });
  stage.append(tray, slots, steps);
}
function place(b, slot) {
  slot.querySelector('.ghost')?.remove();
  slot.append(b);
  b.dataset.done = '1';
  b.classList.add('placed');
  task.placed += 1;
  if (task.placed >= 3) solved(); else { sounds.pop(); setMood('gillar'); }
}
function orderWrong(b, slotEls) {
  wrong(b);
  if (task.tries >= 2) {
    showAnswer(() => {
      for (const item of task.items) {
        if (item.el.dataset.done) continue;
        const slot = slotEls[item.rank];
        slot.querySelector('.ghost')?.remove();
        slot.append(item.el);
        item.el.dataset.done = '1';
        item.el.classList.add('placed', 'shown');
      }
    });
  } else say(task.hint, 'forsok');
}

// ---- sort: two baskets ----
function renderSort(stage) {
  const tray = document.createElement('div');
  tray.className = `tray sort-tray n${task.items.length}`;
  const baskets = document.createElement('div');
  baskets.className = 'row baskets';
  task.left = task.items.length;
  task.selected = null;
  const basketEls = task.baskets.map((basket, k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'basket';
    b.dataset.basket = String(k);
    b.setAttribute('aria-label', basket.alt);
    const sign = document.createElement('span');
    sign.className = 'sign';
    sign.append(picture({ ...basket.sign, alt: '' }));
    const pile = document.createElement('span');
    pile.className = 'pile';
    const body = document.createElement('span');
    body.className = 'basket-body';
    body.append(pile, picture({ img: 'bilder/basket.svg', alt: '', f: 1 }, 'basket-img'));
    b.append(sign, body);
    b.addEventListener('click', () => {
      if (busy) return;
      if (task.selected) drop(task.selected, k);
      else say(task.say, 'vantar');
    });
    baskets.append(b);
    return b;
  });
  task.items.forEach((item) => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'item';
    b.setAttribute('aria-label', item.alt);
    b.append(picture(item));
    item.el = b;
    item.tries = 0;
    dragOrTap(b, {
      targets: () => basketEls,
      onTap: () => select(item),
      onDrop: (basket) => drop(item, Number(basket.dataset.basket)),
    });
    cell.append(b);
    tray.append(cell);
  });
  task.basketEls = basketEls;
  stage.append(tray, baskets);
}
function select(item) {
  const was = task.selected;
  was?.el.classList.remove('selected');
  task.selected = was === item ? null : item;
  if (!task.selected) return;
  item.el.classList.add('selected');
  sounds.pop();
  for (const b of task.basketEls) b.classList.add('ready');
  if (!task.selectSaid) { task.selectSaid = true; say(task.select, 'vantar'); }
}
function drop(item, k) {
  item.el.classList.remove('selected');
  task.selected = null;
  for (const b of task.basketEls) b.classList.remove('ready');
  if (item.basket === k) { putInBasket(item); return true; }
  item.tries += 1;
  wrong(item.el);
  if (item.tries >= 2) {
    // Kotten shows where this one goes, and the child goes on with the rest
    setMood('granskar');
    item.el.classList.add('shown');
    task.basketEls[item.basket].classList.add('shown');
    busy = true;
    setTimeout(() => {
      task.basketEls[item.basket].classList.remove('shown');
      busy = false;
      putInBasket(item, true);
    }, 1400);
  } else say(task.hint, 'forsok');
  return false;
}
function putInBasket(item, shown) {
  item.el.dataset.done = '1';
  item.el.classList.add('gone');
  item.el.disabled = true;
  const pile = task.basketEls[item.basket].querySelector('.pile');
  pile.append(picture({ ...item, f: Math.max(0.55, item.f) }, 'mini'));
  task.left -= 1;
  if (task.left <= 0) solved();
  else { sounds.pop(); if (!shown) setMood('gillar'); }
}

// ---- groups: where are there most / fewest? ----
const DIE = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function renderGroups(stage) {
  const row = document.createElement('div');
  row.className = 'row';
  task.groups.forEach((group, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'plate';
    b.setAttribute('aria-label', `${i === 0 ? 'Vänstra' : 'Högra'} gruppen`);
    const grid = document.createElement('span');
    grid.className = 'die';
    for (let c = 0; c < 9; c++) {
      const spot = document.createElement('span');
      if (DIE[group.n].includes(c)) spot.append(picture({ ...group, f: 0.9 }, 'dot-thing'));
      grid.append(spot);
    }
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = String(group.n);
    b.append(grid, count);
    b.addEventListener('click', () => onGroup(b, i));
    row.append(b);
  });
  stage.append(row);
}
function onGroup(b, i) {
  if (busy) return;
  const plates = [...$('stage').querySelectorAll('.plate')];
  if (i === task.answer) {
    b.classList.add('chosen');
    tick(b);
    plates.forEach((p) => p.classList.add('counted'));
    solved();
    return;
  }
  wrong(b);
  if (task.tries >= 2) {
    showAnswer(() => {
      plates[task.answer].classList.add('shown');
      tick(plates[task.answer]);
      plates.forEach((p) => p.classList.add('counted'));
    });
  } else say(task.hint, 'forsok');
}

// ---- the start screen: four pictures ----
function cardPicture(id) {
  const pic = document.createElement('span');
  pic.className = `pic pic-${id}`;
  const add = (img, f, cls = 'thing') => pic.append(picture({ img, alt: '', f }, cls));
  if (id === 'storlek') { add('bilder/apple.svg', 1); add('bilder/apple.svg', 0.5); }
  if (id === 'ordning') { add('bilder/stone.svg', 0.45); add('bilder/stone.svg', 0.72); add('bilder/stone.svg', 1); }
  if (id === 'sortera') { add('bilder/ball-red.svg', 0.45, 'thing ball'); add('bilder/basket.svg', 1, 'thing basket-pic'); add('bilder/ball-blue.svg', 0.45, 'thing ball'); }
  if (id === 'flest') {
    for (const n of [5, 2]) {
      const grid = document.createElement('span');
      grid.className = 'die mini-die';
      for (let c = 0; c < 9; c++) {
        const spot = document.createElement('span');
        if (DIE[n].includes(c)) spot.append(picture({ img: 'bilder/cone.svg', alt: '', f: 0.9 }, 'dot-thing'));
        grid.append(spot);
      }
      pic.append(grid);
    }
  }
  return pic;
}
function paintMenu() {
  const menu = $('menu');
  menu.replaceChildren();
  const best = store.read().best || {};
  for (const a of ACTIVITIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'card';
    b.dataset.activity = a.id;
    b.setAttribute('aria-label', a.label);
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = a.label;
    const stars = document.createElement('span');
    stars.className = 'card-stars';
    stars.setAttribute('aria-hidden', 'true');
    stars.textContent = best[a.id] ? starText(best[a.id]) : '';
    b.append(cardPicture(a.id), label, stars);
    b.addEventListener('click', () => start(a.id));
    menu.append(b);
  }
}

function home() {
  if (stopPlaying) stopPlaying();
  busy = false;
  current = 'hej';
  paintMenu();
  show('start');
}

// ---- wiring ----
paintSound();
paintMenu();
show('start');
$('hello').addEventListener('click', () => { current = 'hej'; speak('hej'); });
$('home').addEventListener('click', home);
$('back').addEventListener('click', home);
$('again').addEventListener('click', () => start(round.activity));
$('speak').addEventListener('click', () => {
  if (!$('task').hidden && task) say(current, null);
  else speak(current);
});
$('sound').addEventListener('click', () => {
  soundOn = !soundOn;
  store.write({ sound: soundOn });
  if (!soundOn && stopPlaying) stopPlaying();
  if (!soundOn) report('sound_off');
  paintSound();
});
