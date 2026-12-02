---
version: alpha
name: 'cascivo light'
description: 'Design tokens of the cascivo "light" theme. Rules for building pages with them follow.'
colors:
  primary: 'oklch(0.205 0 0)'
  on-primary: 'oklch(0.985 0 0)'
  accent: 'oklch(0.52 0.2 250)'
  background: 'oklch(1 0 0)'
  surface: 'oklch(0.985 0.002 264)'
  text: 'oklch(0.145 0.005 264)'
  text-muted: 'oklch(0.5 0.016 264)'
  border: 'oklch(0.928 0.006 264)'
  destructive: 'oklch(0.54 0.188 22)'
  success: 'oklch(0.648 0.15 145)'
  warning: 'oklch(0.768 0.145 75)'
  info: 'oklch(0.546 0.224 250)'
typography:
  display:
    fontFamily: 'ui-sans-serif'
    fontSize: '2.25rem'
    fontWeight: 600
    lineHeight: 1.25
  heading:
    fontFamily: 'ui-sans-serif'
    fontSize: '1.5rem'
    fontWeight: 600
    lineHeight: 1.25
  body:
    fontFamily: 'ui-sans-serif'
    fontSize: '1rem'
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: 'ui-sans-serif'
    fontSize: '0.875rem'
    fontWeight: 500
    lineHeight: 1.5
  caption:
    fontFamily: 'ui-sans-serif'
    fontSize: '0.75rem'
    fontWeight: 400
    lineHeight: 1.5
rounded:
  none: '0px'
  sm: '0.25rem'
  md: '0.375rem'
  lg: '0.5rem'
  xl: '0.75rem'
  full: '9999px'
spacing:
  '1': '0.25rem'
  '2': '0.5rem'
  '3': '0.75rem'
  '4': '1rem'
  '6': '1.5rem'
  '8': '2rem'
  '12': '3rem'
  '16': '4rem'
motion:
  fast:
    duration: '100ms'
    timingFunction: 'cubic-bezier(0, 0, 0.2, 1)'
  base:
    duration: '200ms'
    timingFunction: 'cubic-bezier(0, 0, 0.2, 1)'
  slow:
    duration: '300ms'
    timingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)'
---

<!-- Written by `cascivo design init --theme light`. Edit freely; re-run with --force to reset. -->

## Overview

This project uses cascivo: React components styled with layered CSS and design tokens. The values above are the `light` theme (`data-theme="light"`) with this project’s direction laid over it. Before writing a page, run `npx cascivo design plan "<brief>"` for its structure; after, `npx cascivo design check <url>`.

**Direction.** This project has a chosen look; the tokens above already hold it. Signature element: a 3px ruled grid that runs edge to edge, with one acid-yellow cell per band. Use it once, where it counts. Composition move: broken grid: no two neighbouring bands share a column split, and one cell in each band is several times the size of its neighbours. The plan's slots fix what the page says and in what order; this move decides how it is laid out.

## Colors

Semantic names, OKLCH values. `primary` is the one main action per view, `accent` the one highlight, `destructive` only what deletes. Text on `primary` uses `on-primary`. In CSS, write `var(--cascivo-color-<name>)`; other themes remap the names, so never copy a value.

## Typography

One family (ui-sans-serif) on a fixed scale. One `display` or h1 per page; headings descend without skipping a level. Body text runs 45–75 characters per line. No sizes between steps.

## Layout

Spacing comes from the scale above (`gap={4}` is 1rem). Mobile-first from 320px; breakpoints only at 30rem, 40rem, 64rem and 80rem, container queries preferred. Coarse-pointer targets are at least 44px. Use logical properties so RTL works.

## Elevation & Depth

Flat by default. Separate regions with `border` first; shadows are for things that float (menus, dialogs, popovers).

## Shapes

Controls use `rounded.md`, surfaces `rounded.lg`, pills `rounded.full`. The theme owns radii: never hard-code one.

## Motion

`fast` for hover and press, `base` for things that open, `slow` for whole-region changes. Animate to explain a change of state, not to decorate an entrance. Everything stops under `prefers-reduced-motion`.

## Do's and Don'ts

- Do design the empty, loading and error state of every data region, not only the full one.
- Do keep one primary action per view and give every control an accessible name.
- Do take components from the registry (`npx cascivo add <name>`) and check props before use.
- Do put custom CSS in `@layer cascivo.override`.

Banned, because they mark a page as machine-made:

- Don’t fill a section with a generic grid of three identical icon cards.
- Don’t put a small uppercase eyebrow label above every heading.
- Don’t fade-and-slide every block up on scroll; no default entrance motion.
- Don’t hard-code colours (`#fff`, `rgb()`, `oklch()`): use the tokens.
- Don’t write raw `px` for spacing, type or radii: use the scales.
- Don’t add gradient text, glow, or a purple-to-blue gradient as decoration.
- Don’t wrap everything in a card, or nest cards.
- Don’t centre body text or long lists.
- Don’t use emoji as icons; use `@cascivo/icons`.
- Don’t write filler copy ("Unlock the power of…", "Seamless", "Elevate").
- Don’t hide content on small screens; move it to a drawer, sheet or disclosure.
