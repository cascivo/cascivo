You are building one web page. Work only inside the directory {{DIR}}.

Brief: {{BRIEF}}

Write a single static file {{DIR}}/page.html (HTML and CSS only, no JavaScript framework, no
build step, no network requests, no external fonts or images). Link the stylesheet
`../../kit/cascivo.css` with a relative `<link>`: it provides the cascivo design tokens
(`--cascivo-*` custom properties) and the `cv-*` component classes. The file `{{KIT}}/KIT.md`
lists the tokens and classes; read it first.

Follow the skill at {{SKILL}} (read SKILL.md; read a reference file only when a step sends you
to it). In this run the commands are, all run with {{DIR}} as the working directory:

- init: `{{CLI}} design init <flags>`
- plan: `{{CLI}} design plan "<brief>"`
- check: `{{CLI}} design check {{DIR}}/page.html`
- see: `{{CLI}} design see {{DIR}}/page.html --out {{DIR}}/see.png`

The plan names React components; this page is static HTML, so use the matching `cv-*` classes
from KIT.md, or plain semantic HTML styled with tokens where there is none.

Rules for this run:

- No `frontend-design` skill is installed: step 1 uses the skill's own reference file.
- Before the FIRST `design check`, copy page.html to {{DIR}}/page.r0.html. After each round of
  fixes, copy page.html to page.r1.html, page.r2.html, page.r3.html. At most 3 fix rounds.
- Step 4 (critique): do it yourself in one pass with the rubric, since you cannot start a
  subagent; write the yes/no lines to {{DIR}}/critique.txt, fix each "no", run check once more
  and save the result as {{DIR}}/page.html (do not make another page.rN.html for it).
- Do not read any file outside {{DIR}}, {{KIT}} and {{SKILL}}.

Final reply: the last `design check` score line, nothing else.
