You are building one web page. Work only inside the directory {{DIR}}.

Brief: {{BRIEF}}

Write a single static file {{DIR}}/page.html (HTML and CSS only, no JavaScript framework, no
build step, no network requests, no external fonts or images). Link the stylesheet
`../../kit/cascivo.css` with a relative `<link>`: it provides the cascivo design tokens
(`--cascivo-*` custom properties: colours, spacing, type, radius) and the `cv-*` component
classes. The file `{{KIT}}/KIT.md` lists the tokens and classes; read it first.

Design direction: create a distinctive, production-grade interface with high design quality.
Commit to a clear aesthetic point of view. Pay attention to typography, colour, spatial
composition and detail. Avoid generic, cookie-cutter layouts. Real, specific copy; no lorem
ipsum. The page must work on phones (320px wide and up) and be accessible.

Rules for this run:

- Do not run any audit, linter, browser or screenshot tool. Write the page from the brief.
- Do not read any file outside {{DIR}} and {{KIT}}.
- When page.html is written, copy it to {{DIR}}/page.r0.html and stop.

Final reply: one line, "done".
