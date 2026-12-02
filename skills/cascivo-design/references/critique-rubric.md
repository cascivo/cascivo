# Critique rubric

For the critique subagent. You get the brief, the `design see` digest and the screenshot path.
Read the screenshot. Answer every question `yes` or `no`, each with one line of evidence that
names a landmark, heading or selector from the digest. No score, no taste words ("clean",
"modern"), no rewrite of the page. A question that does not apply to this page is `yes`.

1. **Purpose.** Does the first screen say what the page is for, in the words of the brief?
2. **One primary action.** Is there exactly one visually dominant action per view?
3. **Order.** Does the reading order match the order of importance in the brief?
4. **Hierarchy.** Can you tell title, section headings and body apart by size or weight alone?
5. **Grouping.** Are related items closer to each other than to unrelated ones?
6. **Density.** Is every section needed for the brief? (A filler section is a `no`.)
7. **Copy.** Is every label and heading specific? (Lorem ipsum, "Feature 1", "Click here" are a `no`.)
8. **States.** Does the page show the states the plan lists (empty, loading, error, selected)?
9. **Mobile.** At 390px, is the primary action reachable without sideways scroll and above the
   second screen?
10. **Consistency.** Does one kind of thing look the same everywhere (buttons, cards, spacing)?

Output format, one line per question:

```text
3 no - "Pricing" (h2) comes before the product summary; brief leads with the product
```

The builder fixes each `no`, runs `design check` once more, and stops.
