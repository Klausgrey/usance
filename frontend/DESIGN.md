# Usance design direction

One line: **it works like the calendar you already use, and payments are the only colour on it.**

## The idea

The page is white and quiet. Colour belongs to payment blocks, and each colour is a state. So when
something is colourful, it is telling you something. The app (week, demo) behaves like Google
Calendar because people already know it. The landing page is where the coloured blocks get to play.

## Colour (tokens in `src/styles/base.css`)

| Token | Meaning |
|---|---|
| `--planned` yellow | written, needs your OK. Dark text |
| `--approved` blue | approved. White text. Also the main button, because pressing it turns a block blue |
| `--paid` green | paid. White text |
| `--failed` red | not paid. White text |
| `--ink`, `--muted`, `--line`, `--quiet`, `--page` | everything else |
| `--logo` burnt orange | **the logo only.** Never on buttons, headings, backgrounds or blocks |

Colour never carries meaning alone: a word or icon always says it too. Don't use Google's exact
colours, logo or artwork.

## Type

Familjen Grotesk (`--display`) for headings, dates and amounts. Atkinson Hyperlegible Next
(`--body`) for the rest. Sizes and spaces come from the tokens.

## Shape

`--radius-block` (6px) for payment blocks and fields, `--radius` (10px) for buttons and panels. Nothing is a pill
except "Today" and the round date, as in a calendar. Flat colour. A shadow only on something that
really floats above the page, such as the open payment on top of the calendar.

## Motion

Tokens: `--ease-out`, `--ease-in-out`, `--ease-settle`. Only `transform`, `opacity` and `clip-path`.
- **Landing** has the delight budget: blocks drop, slide and click into the grid in their colours.
- **In the app** motion only shows a change: a panel opens from the block, a block fills as it is
  approved or paid. Under 300ms, except the paid moment, which may take 700ms.
- Nothing loops for ever, nothing moves while someone is reading it, and sections don't fade up on scroll.
- Reduced motion: show the final state, with at most a short fade. `(hover: hover)` gates hover movement.

## Words

Sentence case, short sentences, plain English, no crypto slang. Say what happens, with the number.

## Things that make a site look AI-made. None may ship

1. Purple, indigo or pastel gradients, glows, blobs, glass blur, gradient text
2. A centred hero with a headline, one grey line and two buttons side by side
3. Three equal cards in a row, bento grids, icon plus heading plus text repeated
4. 1, 2, 3 in circles as decoration
5. A floating pill menu, a badge or small label above the headline, chips
6. Everything rounded and shadowed the same way. Cards inside cards. Coloured left borders
7. Fade-up on scroll for every section, hover lift on every card, endless pulsing
8. Hand-drawn arrows and scribbled notes, emoji or sparkle icons, stock illustration
9. Every section the same height, width and rhythm, all centred
10. Slogans in threes, "not just X but Y", "seamless", "effortless", "unlock", em dashes
11. Made-up numbers, testimonials, logos of customers, or a control that does nothing
12. Default fonts, light grey text that is hard to read, text over 75 characters wide
13. Missing states: no focus ring, no loading, empty, error or phone layout
