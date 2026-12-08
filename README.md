# Sortera med Kotten – störst, minst, lika

A Skolappar app for förskolan (3–5 years): compare and sort with Kotten. Plain HTML, CSS and
JavaScript, no build step, no packages, no server. Built on Skolappar's "grund" starter
(`app.js` is its engine, extended with four kinds of play and drag-or-tap; the content is `tasks.js`).

## What the child does
Four pictures on the start screen, each a round of five tasks, then Kotten cheers and asks
"en gång till?":

1. **Störst och minst** – tap the biggest or the smallest stone, apple or pine cone (2–4 of them);
   from level 2 also "two of them are the same size – tap both" (lika).
2. **I ordning** – put three in a row, smallest first: drag them into the slots, or tap them in
   order. Level 1 shows faint outlines in the slots; later the sizes are closer.
3. **Sortera** – two baskets, each with a sign: by colour (balls), by shape (blocks), then by size
   ("alla stora i den här korgen"). Drag a thing into a basket, or tap it and then the basket.
4. **Flest och minst** – two groups of 1–6, laid out like the dots on a die so they can be seen at
   a glance; tap where there are most / fewest. The numbers appear afterwards.

Every instruction is a recorded line (Kotten says it; the speech bubble shows the text for the adult;
🗣️ repeats it). A wrong try: a soft sound, the thing wiggles, a spoken hint. After two tries Kotten
shows the answer. No timer, nothing to lose. Levels 1–3 per activity go up after three right on the
first try in a row and down when Kotten had to show.

## Lpfö 18 (förskolan's curriculum – no centralt innehåll, so `curriculum.json` is `[]`)
- Förskolan ska ge varje barn förutsättningar att utveckla sin förmåga att urskilja, uttrycka,
  undersöka och använda matematiska begrepp och sambanden mellan begreppen – här storlek, form,
  färg, mängd och jämförelse (störst, minst, lika, flest, minst).
- … förståelse för storheter, mängd och antal (sortering, ordning från minst till störst).
- … förmåga att föra och följa resonemang (varför hör den hemma i den här korgen?).

## Files
- `tasks.js` – the tasks (and `SAY`, the text of each line) · `app.js` – the engine · `style.css`
- `ljud/` – 30 recorded lines (Shipholm `speak`, voice `malin`, ElevenLabs), texts in `ljud/lines.json`
- `bilder/` – the pictures: the apple drawn with Shipholm `draw`; stone, pine cone, balls, blocks and
  basket drawn by hand as SVG in the same style
- `kotten/` – Skolappar's official Kotten pictures (skolappar.org/kotten/<mood>.svg)

## Play data
Through Skolappar's snippet (`window.skolappar?.event`): `round_start`, `round_done` (percent right on
the first try), `hint` (every wrong try), `sound_off`, and `level` as one number per activity and
level: störst/minst 1–3, i ordning 4–6, sortera 7–9, flest/minst 10–12.

Nothing is saved except levels, best stars and the sound setting, in `localStorage` on the device.
The voice is credited as "Röst: Malin (ElevenLabs)" in "För vuxna" and under it.
