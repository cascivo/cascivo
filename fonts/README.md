# Cascivo fonts

One parametric engine (`cascivo-sans/src`), four families. Siblings load through
`cascivo-sans/src/family.py`; see [PLAN-families.md](./PLAN-families.md). All four are variable
(`wght` 100-900, `opsz` 8-48) and under the SIL OFL 1.1; none is on npm.

| Family            | Dir                  | Styles             | Site page            | History and scores                                                             |
| ----------------- | -------------------- | ------------------ | -------------------- | ------------------------------------------------------------------------------ |
| Cascivo Sans      | `cascivo-sans/`      | upright and italic | `/cascivo-sans`      | [CHANGELOG](./cascivo-sans/CHANGELOG.md), [JUDGING](./cascivo-sans/JUDGING.md) |
| Cascivo Mono      | `cascivo-mono/`      | upright and italic | `/cascivo-mono`      | [NOTES](./cascivo-mono/NOTES.md)                                               |
| Cascivo Serif     | `cascivo-serif/`     | upright and italic | `/cascivo-serif`     | [NOTES](./cascivo-serif/NOTES.md)                                              |
| Cascivo Condensed | `cascivo-condensed/` | upright and italic | `/cascivo-condensed` | [NOTES](./cascivo-condensed/NOTES.md)                                          |

To use Cascivo Mono as a terminal font, see
[Using Cascivo Mono in the terminal](../docs/USING-CASCIVO-MONO-IN-THE-TERMINAL.md).

Cascivo Math (`cascivo-math/`), Sans with the signs of formulas, is in progress and not shipped: [PLAN-math.md](./PLAN-math.md).

`/fonts` on the site lists all four, and the header "Aa" menu sets any of them site-wide.

## Build and test

```sh
pip install -r fonts/cascivo-sans/requirements.txt
cd fonts/cascivo-sans
python3 -I src/build.py                          # Sans
CASCIVO_FAMILY=mono python3 -I src/build.py      # or serif, condensed
```

Tests run from a family's directory: `python3 -I -m unittest discover -s src`.

The built files in `fonts/*/fonts/` are committed. CI (`.github/workflows/fonts.yml`) rebuilds all
four families, fails if the result differs from the committed files, and runs each family's tests
and Font Bakery (Sans also runs `src/lint.py`).

The site serves copies from `apps/site/public/fonts/`. After a build, run `pnpm fonts:site:sync`
(part of `pnpm regen`); `scripts/checks/font-site-sync.test.ts` fails on a stale copy.
