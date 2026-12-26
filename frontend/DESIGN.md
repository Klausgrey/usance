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
| `--approved` blue | approved. White text. **Payments only.** Never on buttons, links or focus rings |
| `--paid` green | paid. White text |
| `--failed` red | not paid. White text |
| `--ink`, `--muted`, `--line`, `--quiet`, `--page` | everything else |
| `--logo` burnt orange | **the logo only.** Never on buttons, headings, backgrounds or blocks |

Colour never carries meaning alone: a word or icon always says it too. Don't use Google's exact
colours, logo or artwork.

## Type

One family, Asap (`--font`), at three weights: 400 for reading, 500 for headings, buttons and values,
600 only for the name on a payment block. Six sizes, all tokens. A headline gets its strength from size, not
weight. Times and money use digits of equal width. Never tighten the spacing of small text.

## Space

Everything comes from 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Things that belong together sit at 4 to 16,
separate groups at 24 to 48, and landing sections at 128 (96 on a tablet, 64 on a phone). More space above a
heading than below it.

## Lines and shape

Before drawing a line, try space, then a background tint. Lines are allowed for the hours of a calendar and
the edges of a form field. No lines between page sections or under rows of text.
Corners: 5px payment blocks, 10px fields, 12px buttons, 16px panels. Flat colour. A shadow only
on something that floats above the page.

## First screen

Follows two heroes from 21st.dev, in our own type, colours and shapes:
- Product Hero with Demo Panel (21st.dev/@felipemenezes098/components/hero-14): words in the middle, then a
  rounded colour panel with the product floating in it. Our product is the example week.
- Agency Hero Section (21st.dev/@shadcnspace/components/hero-01): the button with an arrow that crosses it on
  hover. Theirs is a pill with a circle. Ours is our button with a white block, like a payment in a calendar.

## Rest of the landing page

The order follows 21st.dev's guide to landing page sections (21st.dev/blog/landing-page-sections): first screen,
demo, how it works, proof, questions, and the same button again. No logos, reviews, prices or numbers, because we
have no real ones. Each section follows a real component:
- Steps: Feature UI Row (21st.dev/@sajad/components/feature-ui-row). Words beside a small picture of the product
  on a tint of the state it shows. Ticks and the bar arrive once, as theirs do.
- Approval: Time Window (21st.dev/@ham7a311/components/time-window). An outlined two hours on a strip of the day,
  with our four real tries on it. On a phone the day runs downwards.
- Questions: Two-Column FAQ (21st.dev/@ln-dev7/components/faqs-02). Thin lines between questions are allowed here.
- Closing: Call to Action (21st.dev/@felipemenezes098/components/cta-01), on the yellow that means "needs your OK".

## Payment and test payment
Layouts follow real components, in our own font, colours and shapes:
- Open payment: white, with the state in a small coloured circle. No block of colour behind the title.
- Test payment: Delivery Progress (21st.dev/@ibrandify/components/delivery-progress). The steps run down the
  payment and the button sits in the step it belongs to.

## Buttons and menu

- Main button: solid ink on every page, no border, 44px high, more space at the sides than above. One per view.
- Second button: white with a thin grey ring that turns dark on hover.
- The button at the top leads to the calendar. On the calendar it becomes a plain menu link.
- Menu: plain grey text. Hover makes it dark. The current page is dark with a 2px line under it. No boxes.
- Every one has a pressed state and a visible focus ring.

## Motion

Start from motion that people already admire. Link it here. Don't invent a new one.

| Where | What we took | From |
|---|---|---|
| Typed line becomes an event | the sentence splits and its words travel to their places | Fantastical, flexibits.com/fantastical |
| Pressing Approve | the button gives a little (scale 0.97), then fills with a `clip-path` | Emil Kowalski, emilkowal.ski/ui/building-a-hold-to-delete-component |
| "20" rolls into place | each digit turns in its own column | NumberFlow, number-flow.barvian.me |
| Words fly in an arc | across and down use different curves | Google identity, design.google/library/evolving-google-identity |
| Arrow crosses the button | the arrow's block slides to the other side and turns | 21st.dev/@shadcnspace/components/hero-01 |
| First words arrive | line by line, once, on opening the page | the same hero |
| The button to press next | the real button is marked, and the page stays usable | driver.js, driverjs.com, without its dark cover |
| The U in the guide | a second colour is uncovered with `clip-path` | the same Emil Kowalski piece as Approve |
| Block lands | real springs written as CSS `linear()` | Josh Comeau, joshwcomeau.com, and Material 3 springs |

Only `transform`, `opacity` and `clip-path` move. The landing example plays once and has a replay button.
In the app, motion only shows a change and stays under 400ms, apart from the moment a payment is paid.
Reduced motion shows the finished picture.

## Words

Sentence case, short sentences, plain English, no crypto slang. Say what happens, with the number.

## Things that make a site look AI-made. None may ship

1. Purple, indigo or pastel gradients, glows, blobs, glass blur, gradient text
2. A centred hero with nothing of the product in it. (Ours is centred on purpose, with the example week in view)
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
14. A line around or under everything, the same padding everywhere, a heavy tight headline in a trendy grotesk
    (Space Grotesk, Inter, Geist, Instrument Serif)
15. A tinted box behind an ordinary menu link

The sources for the type and spacing rules are in the research report, "Type and spacing that look designed".

## Calendar

- `/calendar` is where payments are made and followed. Month first, week one press away, a list by day on a phone.
- The side panel holds one dark button, "New payment", then the money, the people you pay and a small month last.
- The balance is the largest text on the page. Below it: what approved payments will take, what is free to spend, and
  the week's limit as a bar with words. If the wallet needs something, one button there says what. On a phone the
  money comes before the payments.
- The balance follows Wallet Card (21st.dev/@my/components/wallet-card) and the limit follows Usage Meter
  (21st.dev/@kuratlielia/components/usage-meter). "Free to spend" is Monzo's idea: the balance less what is already due to go out.
- Pressing a day opens the same form with that day filled in. The amount is always typed, never suggested:
  people took a sample amount for a fixed price.
- There is no setup page. A new person is added inside New payment, and the open payment shows the one next thing the
  wallet needs, with the button that fixes it. People, wallet and limit open from the side panel.
- In the month a payment shows its icon, name and amount. The state in words is one press away, in the list on a phone, and read out by screen readers.
- The layout follows a calendar people already know. The colours, icons and words are ours.
