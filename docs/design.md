# How Atlas looks

One person opens this many times a day, often one-handed, tired, at night or in a gym. They want to see where they stand
and log something in two taps. It should feel like their own notebook crossed with a game: quiet, sharp, a little anime.
Swords and chess, never cute stickers.

## The rules

1. **One focal thing on each page.** It leads by size and gets the one cut corner (`<Card className="cut-card">`). Nothing
   else on the page gets a cut corner, and nothing else competes with it.
2. **A list looks like what it holds.** Money by day with an icon tile. Journals by date with the day as the marker. Notes
   as cards with their first line. Lists as covers. Things you tick, with a ring. Never a box around every row.
   **Each section of a page is its own solid panel** with a border and its title on a band across the top, so you can see
   where one ends. Put `panels space-y-4` on the element that holds the sections, and open each `<section>` with
   `CardHeader`. Rows sit inside with lines between them. No panel inside a panel, and a page with one section needs none.
3. **A chart opens with what it found,** in words, then shows it. One colour, the section's own. The bar or day that
   matters is at full strength and the rest is quiet. You can drag along it to read any point. Never a pie: `Bars`,
   `Trend`, a calendar grid or simple bars with their names on.
4. **Numbers are the loudest thing.** Display face, tabular. No ".00". Say what a number means beside it ("₹8,394 less than
   by this day last month"). Never a grid of big numbers with small labels.
5. **Two typefaces.** Chakra Petch (`font-display`) for headings and big numbers. Figtree for everything else. Sizes in use:
   12 and 13 for details, 15 for rows and text, 16 for section headings, 20 to 28 for titles, 36 and up for the one number.
   Two weights a page do the work: 400 or 500, and 600 or 700.
6. **Colour is from Sanzo Wada's book** (see the top of `globals.css`). Use the tokens and never a hex in a component.
   Section colours mark the section, the accent marks what you can do, gold (`spark`) is only for streaks and finishing.
7. **One kind of each control.** A choice of a few is `.segs`. A set of filters is `chip()`. Buttons are `Button`. One
   primary button on a page.
8. **Space is uneven on purpose.** Related things 4 to 8 px apart, panels 16 px apart, groups inside one 24 px.
9. **Detail lines carry one fact, two at most.** Not three joined with dots.
10. **Movement answers something you did.** 100 to 300 ms, ease-out, only transform and opacity. Nothing loops. Nothing
    animates on every visit to a page you open ten times a day. The one exception is a full-screen moment
   (`src/components/moments`): a few seconds, once, for something earned over days. A tap ends it, and its last frame stands on its own for less motion.
11. **An empty page shows its icon, one sentence and one button** (`EmptyState` with `icon` and `family`).

## The floor

Anything you tap is at least 44 px, 8 px from the next. Nothing scrolls sideways at 320 px. Text is 4.5:1 on its ground.
Colour is never the only sign: there is always a word or an icon. Charts read out as words. Everything works with no
internet. The look changes with the story (`data-tale`) and with light and dark, so test both.

## Words

Plain, short and in sentence case. No em dashes. A button says what it does and keeps that name all the way through. An
error says what happened and what to do. Goals and challenges keep the way they work.

## The pieces

`ui/rows.tsx`: `Rows`, `Row`, `Tile`, `DayMark`, `DayDots`, `Meter`, `tint`. `ui/charts.tsx`: `Trend`, `Bars`.
`ui/card.tsx`: `Card`, `CardHeader`, `EmptyState`. `ui/button.tsx`, `ui/chip.ts`, `.segs` and `.cut-card` in `globals.css`.
