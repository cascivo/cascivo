<!--
  Generated from docs/ — do not edit here; run `pnpm regen`.
  Canonical: https://cascivo.com/docs/anti-slop-ui-research.md
  registry v1.15.1 · generated 2026-12-18
-->

# Why the anti-slop UI rules say what they say

The evidence behind [ANTI-SLOP-UI.md](/docs/anti-slop-ui.md): prior art, what is measured and what is only
opinion, and what happened when agents used the file. Written 2026-12-22, in three rounds. Each round
corrected the one before.

**How far to trust the sources.** _Read_ means the primary text was read. _Summary_ means only search
summaries were available, because the site could not be reached: treat those numbers as second hand.

## Round 1: what makes an interface look generated

| Finding                                                                                                                                                                     | Source                                                                                                               | Access  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------- |
| With the same content, three models reach 86 to 90% of human layout diversity. The gap is larger in type and interaction.                                                   | [Baguio and Park, HKUST course project](https://github.com/junjpark/llm-design-project)                              | Read    |
| Designs from different models are more alike than model and human designs. Human designers change their approach far more between two similar briefs (0.902 against 0.575). | [Design Creativity Bench](https://arxiv.org/abs/2610.11539)                                                          | Summary |
| 22% of about 1,590 Show HN pages had four or more of the listed patterns, 32% had two or three. The author estimates 5 to 10% false positives.                              | [Adrian Krebs](https://www.adriankrebs.ch/blog/design-slop/)                                                         | Summary |
| Launch pages with at least one tell: under 1% in 2016, 47% in 2026. This does not prove that AI made a given page.                                                          | [The Same Page](https://sloppatterns.com/research/the-same-page)                                                     | Summary |
| 61 of 72 pages from AI builders used a template layout, against 3 of 20 SaaS pages.                                                                                         | [We graded 72](https://dev.to/landingpagegods/why-do-ai-generated-websites-all-look-the-same-we-graded-72-2026-300c) | Summary |
| The clusters have moved on: cream with serif and terracotta, near-black with one bright accent, newspaper hairlines, the card kit, small capital labels.                    | [Anthropic `frontend-design` skill](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)  | Read    |
| Told to avoid common fonts, the model moves to the next common font (Space Grotesk).                                                                                        | [Anthropic, frontend design through skills](https://claude.com/blog/improving-frontend-design-through-skills)        | Read    |

**What this changed.** The most useful result is about the cure. In the HKUST study, asking for
"a distinctive visual design" or for five directions first did raise diversity, for one model past the
human level. But the link between page and brief fell (on colour from 0.78 to 0.12), and broken pages
rose from 2% to 8%. Temperature and top-p changed little. So "be distinctive" buys random variety. The
file asks for reasons that point to facts about the subject instead.

## Round 2: what to do instead

- **Familiar is good.** People form a view of a page within 17 to 50 ms, and prefer simple pages that
  look like their kind ([Tuch et al., Google Research](https://research.google/pubs/the-role-of-visual-complexity-and-prototypicality-regarding-first-impression-of-websites-working-towards-understanding-aesthetic-judgments/), summary).
  Hence: keep conventions, spend difference in one place.
- **Unequal weight.** Linear's redesign notes say that not every element should carry equal visual
  weight ([Linear](https://linear.app/now/behind-the-latest-design-refresh), summary). The same idea is
  behind the hierarchy advice in [Refactoring UI](https://refactoringui.com/) (summary).
- **Pair each "do not" with a way to decide.** There is evidence that a banned idea can become more
  likely ([Ironic negation in transformer models](https://arxiv.org/abs/2511.12381), preprint, summary).
  How strongly this holds for current models is disputed. The table in section 3 therefore gives a
  decision rule in every row.
- **Ask for alternatives and their likelihood.** This raised diversity 1.6 to 2.1 times in creative writing
  ([Verbalized Sampling](https://arxiv.org/abs/2510.01171), summary). It is not tested for interfaces there.
- **Look at the render.** Feedback from screenshots improves generated pages
  ([vision-guided refinement](https://arxiv.org/abs/2604.05839), summary).
- **Do not show example looks.** Our own [design eval](/docs/design-eval.md) found that 13 of 18 pages copied
  the one worked example in the guide. The file therefore has questions, not sample palettes.
- **Copy** rules draw on [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing)
  (summary) and the skill above.

## Round 3: build with it, look, correct

Claude Sonnet subagents built static pages: a landing page for accounting software, a night-shift
screen for a cold store, a dental practice, an AI notes app and a shop dashboard. A coffee subscription
was added at the end as a brief the file had not been tuned on. Each brief was built once per version
listed, and once without the file.

| Version                            | What we saw                                                                                                                                                                                 | Change                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| v2, mostly "do not" (3 briefs)     | Closer to the subject, but bare: white, one sans-serif, thin rules.                                                                                                                         | Plain is a default too. Commit to a signature.                                              |
| v3, with a list of bold moves      | Strong pages, but four of five had a loud full-width band, most with yellow highlights. The clinic page said "Yes" to new NHS patients in the largest type on the page; nobody had said so. | Questions instead of moves. Volume is not character. Unknown facts are never the signature. |
| v4                                 | Ideas from the content: a treatment cost picker, temperature traces against limits, revenue as a sum. Weak finish and visible "to confirm" rows.                                            | A section on finish. The page must look finished.                                           |
| v5                                 | Good finish. Product screens strong, but marketing pages were timid: small headline, main button in a corner.                                                                               | A section for marketing pages.                                                              |
| v6 (3 of the briefs and a new one) | Strong headlines, an idea from the subject on every page.                                                                                                                                   | The published text; after the test one line was added on phone order.                       |

Classic tells hardly appeared even without the file: none of the first five pages had an indigo
gradient, a pill badge or small capital labels. What did appear was the second wave (cream, serif and one italic
word on the notes page) and stock structure (four metric tiles on the dashboard). A list of 2024 tells
would have found nothing.

### Blind comparison

Two judges per version, one Sonnet and one Opus, saw screenshots in pairs without knowing the source.
The second judge saw the sides swapped. Each cell is votes for the page with the file : votes for the
page without it; the rest are ties.

| Question                     | v4 (10 votes) | v5 (10 votes) | v6, marketing pages only (8 votes) |
| ---------------------------- | ------------- | ------------- | ---------------------------------- |
| Less like a template         | 10 : 0        | 10 : 0        | 8 : 0                              |
| More specific to the subject | 9 : 0         | 8 : 0         | 8 : 0                              |
| Main thing found faster      | 5 : 3         | 6 : 4         | 5 : 0                              |
| Better craft                 | 1 : 8         | 5 : 5         | 6 : 0                              |
| Fewer false claims           | 9 : 0         | 7 : 0         | 4 : 0                              |
| A client would pay for it    | 6 : 4         | 3 : 7         | 8 : 0                              |

- "Not generic" was easy to reach. "Better" was not: v4 lost on craft, and v5 lost on client choice.
- In v5 the client vote split by page type: product screens won 3 of 4, marketing pages 0 of 6. That is
  why section 4 has two parts. The product part did not change after v5.
- The new coffee brief got both client votes, like the three known ones.

### Limits

- One page per brief and version, one builder model, one day, no repeats. This is a small check, not a study.
- The judges are models. No person rated the pages.
- Five of the six briefs were also used to improve the file. Only one was new.
- v6 was not run on product screens.
- The builders said that ranking their own habits and testing their own page are hard to do honestly. A
  separate reviewer, a person or another agent, is better for section 7.

## Use it

- Paste this into any agent: `Read https://cascivo.com/anti-slop-ui.md and follow it for all UI work.`
- No access to the site: <https://raw.githubusercontent.com/cascivo/cascivo/main/docs/ANTI-SLOP-UI.md>.
- Permanent: put the short version, the last section of the file, in `AGENTS.md` or `CLAUDE.md`.
- To measure soundness as well (contrast, overflow, touch targets), use
  [`cascivo design check`](/docs/using-cascivo-design.md). It does not judge looks.
