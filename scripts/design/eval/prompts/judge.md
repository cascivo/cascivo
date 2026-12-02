You are judging how distinctive web pages look. Read only files inside {{DIR}}.

All pages answer the same brief: {{BRIEF}}

Each pair is two screenshots of two different pages, full page, scaled down:

{{PAIRS}}

Read both images of a pair, then judge that pair before you open the next one. You do not know
how either page was made and must not guess; left and right are assigned at random per pair.

Judge distinctiveness only. For each criterion pick `L`, `R` or `tie`:

1. **Point of view.** Can the look be named in three words that are not "clean", "modern" or
   "minimal"? The page with the clearer, more specific character wins.
2. **Type.** A display face with character and a clear contrast between display and body text
   wins over one default sans-serif at every size.
3. **Colour.** A deliberate, coherent palette of its own wins over neutral grey plus a default
   blue. Many unrelated colours do not win; that is noise, not a palette.
4. **Signature.** One memorable element a visitor could describe to someone else (a motif, an
   illustration built from shapes, an unusual treatment of the main content).
5. **Composition.** Layout that departs on purpose from the stock template for this kind of
   page (asymmetry, scale contrast, varied section rhythm) wins over stacked, even blocks.

Do not judge accessibility, correctness, amount of content or which page you would rather
use. A page that is distinctive but visibly broken (overlapping or cut-off text, unreadable
contrast) loses the criterion where it is broken.

The winner of a pair is the side that takes more of the five criteria. Equal counts: `tie`.

Write {{DIR}}/verdict.json, a JSON array with one object per pair and nothing else:

```json
[
  {
    "run": 1,
    "criteria": ["L", "tie", "R", "L", "L"],
    "winner": "L",
    "reason": "one sentence naming what you saw"
  }
]
```

Final reply: one line, "done".
