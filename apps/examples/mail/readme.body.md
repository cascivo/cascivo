A calm mail client in the **graphite** theme (issue #377): a pane with views and labels, an
inbox list with unread dots and no row dividers, a reader card, compose, a ⌘K palette and a
floating keyboard-hint pill. It is built only from cascivo components and shows the theme's
rules in use:

- lime (`--cascivo-color-spark`) only for "new" (`<Status status="new">`) and "act"
  (`<Button variant="accent">`: Compose, Reply, Send), at most one per region;
- the active view is a neutral ink pill (`variant="primary"`), never lime;
- chrome floats over content as glass (`<Button variant="glass">`, `<IconButton variant="glass">`).

```sh
pnpm exec vp dev    # from this directory, http://localhost:4192
pnpm exec vp test
```

Open `?theme=graphite-dark` for the dark half; otherwise it follows the OS scheme. Inter is
not bundled, so the system sans shows unless Inter is installed or loaded.
