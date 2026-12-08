---
'cascivo-web': patch
'cascivo-html': patch
'cascivo-html-cli': patch
---

Document the public API (`missing_docs` is now a workspace lint), declare an MSRV of 1.88, and build release binaries with thin LTO, one codegen unit and stripped symbols (about 26% smaller).
