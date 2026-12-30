<!--
  Generated from docs/ — do not edit here; run `pnpm regen`.
  Canonical: https://cascivo.com/docs/anti-slop-ui.md
  registry v1.16.0 · generated 2026-12-24
-->

# UI that does not look generated

Instructions for an AI agent that designs or changes a user interface. Follow them in order.
The user's brief, brand and existing design system always win over this file.

Works with any stack and any agent. Raw file: <https://cascivo.com/anti-slop-ui.md>. Evidence and
test results: [ANTI-SLOP-UI-RESEARCH.md](/docs/anti-slop-ui-research.md). Short version: the last section.

An interface looks generated when nobody decided: it uses the most probable font, colour, layout
and sentence. Banning a default only moves you to the next most probable one. So do not aim for
"different". Make choices that come from this subject, then commit to them visibly.

## 1. Decide before you write code

1. **Collect facts.** Write 5 to 8 concrete facts: who uses it, where, on what device, how often;
   the objects, documents, places, units and words of that trade; the most important number or
   action. Look in the project and the brief first. If you can ask the user, ask once, briefly.
   If not, assume and mark it.
2. **Name your default.** In one line, describe the page you would make for any similar brief:
   font, palette, layout, first screen. That page is excluded.
3. **Sketch three directions** in one line each. They must differ in layout, not only in colour.
   Rank them by how likely you were to produce them. Drop the most likely one.
4. **Of the rest, choose the one with the most reasons, not the strangest.** Type, colour, layout
   and signature each need a "because" that points to a fact. No fact, no choice.
5. **Swap test.** Put the name of a product from another trade on the design. If it still fits, go
   back to 3.
6. **Record it** as tokens, plus one sentence each for type, colour, layout and motion, where the
   project keeps such things (`DESIGN.md` or a theme file; in a single-file page, `:root` and a
   comment). Later screens follow the record. Do not choose a new look per screen.

For a small change to an existing interface, skip this section: match what is there, then use
sections 3 to 7.

## 2. Commit to one bold thing, keep the rest quiet

- **Keep conventions** where people have habits: navigation, forms, tables, checkout, links,
  buttons, reading order. Character never costs the user a second of thought.
- **Choose one signature** from the subject and give it real size. On a marketing page it belongs in
  the first screen. On a product screen it is the way the main data is shown. Find it by asking:
  - What does this audience already read or handle at work, and could the page be built like it?
  - What relation in the content is worth seeing: a sum, a route, a gap, a limit, a before and after?
  - What can be shown working instead of described?
  - What would this trade print, paint, label or pin to a wall, and why does it look that way?

  If the page has several equal tasks, give the signature to the one that is hardest to explain in
  words, and keep the others as plain, visible links or rows.

- **Volume is not character.** Huge type on a strong full-width colour band, with a bright highlight,
  is the default of an agent told to be bold. If your signature would work with any other words in
  it, it is only loud. A quiet page with a precise idea is better.
- **Pick type with a voice.** Name what the subject should sound like, then find a face for it. Use
  clear jumps in size. One or two families.
- **Thumbnail test.** Shrink the screenshot to 200px wide. Name the signature and name one thing that
  your default page would not have. If you cannot, strengthen the signature; do not add a second one.
- **Plain is a default too.** White page, one sans-serif, thin rules and nothing else means you
  removed the defaults and decided nothing. Go back to the signature.

## 3. The defaults, and how to decide instead

One of these with a reason is fine. Several together are the generated look. A reason names a fact
from section 1; "it looks modern" or "it adds contrast" is not one.

| Area       | You will reach for                                                                                                | Decide by                                                                                               |
| ---------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Type       | Inter, Geist, Space Grotesk; a high-contrast serif with one italic word                                           | The voice you named                                                                                     |
| Colour     | Indigo to violet; cream with terracotta; near-black with one neon accent; a saturated band with yellow highlights | The material, place or brand; the accent marks what the user can act on                                 |
| Layout     | Centred hero, three equal cards, stats band, testimonials, closing call to action                                 | The content's shape: comparison is a table, sequence is steps, one main thing is large                  |
| Containers | A rounded, bordered, shadowed card around everything; cards in cards                                              | Space first, then alignment, then a rule, then a surface; a card only for a movable or clickable object |
| Labels     | Small uppercase line over each heading; pill over the hero; 01 / 02 / 03                                          | Delete, unless it says something the heading does not                                                   |
| Icons      | Icon in a tinted rounded square over each heading; emoji; sparkles                                                | Only where it is recognised faster than the word                                                        |
| Decoration | Gradient text, blobs, glass, glow, coloured left border, pulsing dot                                              | Your signature. Nothing else                                                                            |
| Motion     | Fade and rise on scroll; cards that lift on hover                                                                 | Show what the user's action changed                                                                     |
| Theme      | Dark because it is technical                                                                                      | The light in the room where it is used                                                                  |

## 4. Know which kind of page it is

### Marketing pages: landing, home, product, pricing

A visitor gives this page a few seconds. It must be attractive as well as specific; a precise but
timid page loses to a polished stock page.

- **The headline leads.** Set it at true display size (about 56 to 96px on desktop, 36 to 48px on a
  phone), in a face with character, on two to four well-broken lines. It says what the visitor gets, in
  words this audience would say aloud. It is not a description of the product category.
- **The main action sits next to the headline,** clearly the strongest control on the screen. The
  navigation bar only repeats it. The signature supports the action and never outweighs it. On a phone:
  headline, action, then signature.
- **Use colour with intent across the page:** a background with a tone, one region that changes it, a
  strong accent. Grey text on white in every section reads as a document.
- **Give the sections a rhythm.** Neighbouring sections differ in layout and in density, and one later
  section is as strong as the first. Three short columns or numbered steps are the last resort.
- **Show, large and well lit.** The product view, photograph or drawing is big enough to read and cropped
  to the interesting part.

### Product screens: dashboards, settings, lists, forms

- Write down the question the user opens this screen with. Answer it first, at the largest size.
- Give weight unequally: one primary thing, then support, then the rest dimmed.
- Do not open with a row of equal, unrelated metric cards. Show how the numbers relate, and give each
  one a comparison, a limit or an action.
- Match density to use: an all-day tool is compact; a yearly form is roomy and explains itself.
- Right-align numbers, use tabular figures, real units and sensible precision.
- Colour means status or action. If all is well, the screen is nearly without colour.
- Build the states: empty, loading, error, long text, one item, very many items.

## 5. Words and data

- Say what it is, for whom and what it does, in the user's words. Cut any sentence a competitor
  could use.
- Avoid: "not X, but Y"; three items for rhythm; "seamless", "effortless", "elevate", "unlock",
  "supercharge"; strings of short dramatic fragments; emoji.
- Buttons name the result and keep the name: "Send reminder", then "Reminder sent".
- **Never invent proof:** customers, quotes, logos, ratings, statistics. Leave the section out.
- **Never state an unknown fact as true:** prices, availability, opening hours, contact details, legal
  or medical claims, product features the brief does not mention. Leave unknown facts out. When it is
  something the visitor came for, write a true sentence that leads to an action: "Ask us about NHS
  places", not "Yes, we have places" and not "Status: to be confirmed". Never build the signature on
  an unknown fact. Check public facts at the source; if you cannot, treat them as unknown.
- **The page must look finished.** No visible "to be added", no list of open questions. Values that
  must exist to show the design (a phone number, an address) get an obvious example value, marked in
  the code.
- **Sample data is fine inside a product view** with a short visible label such as "Example data". Make
  it uneven: long names, missing values, odd numbers, different dates. A demo may illustrate how
  the product could work; the page text may promise only what the brief describes.
- **Hand over the gaps.** List every placeholder and assumption in your final message, or in a notes
  file if the reply must be short.

## 6. Finish

An original idea with loose execution loses to a stock page with tight execution. This is where most
of the work goes.

- **Edges.** Pick one grid. Every block starts on one of at most three or four vertical lines. Side by
  side columns share a top edge, and neither ends in a large hole: move, widen or rebalance content.
- **Space.** Use a small scale (for example 4, 8, 16, 24, 48, 96) with clear steps: tight inside a group,
  about double between groups, much larger between sections. Never the same gap everywhere.
- **Type.** At most six sizes (eight on a dense product screen). Running text 16 to 18px with line height 1.5; large headings 1.0 to 1.15 with
  slightly tighter tracking; small text not under 13px. Lines of 45 to 75 characters. Balance
  headings so that no single word is left on the last line.
- **Rows.** In a table or list, values line up on a shared edge or decimal, and a note under a value
  does not push it out of line. Controls in one row share one height.
- **Details.** Two or three text greys, each with a job. One radius logic: inner radius = outer radius
  minus padding. Hover, focus and pressed states. Sentence case, real punctuation.
- **Floor.** Text contrast 4.5:1, visible focus, 44px touch targets, no sideways scroll at 320px,
  reduced motion respected.

## 7. Look at it, then correct

Do this at most twice, then render once more to confirm nothing broke:

1. Render it and look at screenshots at 1440px and 390px. If you cannot render, say so.
2. Fix what is broken: overlap, clipped text, words run together, awkward wraps, empty areas. The
   first screen must say what this is and offer the main action.
3. Look at each section again at full size, as a critic of someone else's work. Find the three weakest
   spots in alignment, spacing or type and fix them.
4. Do the thumbnail test and the swap test on the screenshot, not on your plan.
5. List the defaults from section 3 that are present without a reason. For three or more, change the
   layout, not the paint. Check that you did not only trade violet for cream, black, plain white or a
   loud colour band.
6. Remove one thing that is not the signature and does no work.

## Short version

For an `AGENTS.md`, a `CLAUDE.md` or a prompt, when the whole file is too long:

```text
Before designing UI, read https://cascivo.com/anti-slop-ui.md and follow it. If you cannot fetch it:
1. List 5 to 8 concrete facts about the subject and its users. Every choice of type, colour and
   layout must point to one of them.
2. Write down the page you would make for any similar brief. Do not build that one.
3. Choose one signature that shows this subject's real content or working product. Keep the rest
   conventional. Loud is not character; plain white is not a decision. On a marketing page, a large
   headline with a voice leads, and the main action is beside it.
4. No equal card rows, cards in cards, small caps labels over headings, icon tiles, gradient text,
   scroll fades or pill badges, unless a fact asks for it.
5. Plain, specific words. Never invent customers, numbers, prices or status.
6. Finish: one grid, shared edges, no holes, clear steps in space and type, no visible gaps "to add".
7. Render at 1440px and 390px, look, fix the three weakest spots, remove one thing. Would the design still fit an
   unrelated product? Then it is not done.
```
