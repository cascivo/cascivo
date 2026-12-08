#!/usr/bin/env bash
# First crates.io publish of a brand-new crate. Trusted publishing cannot create a crate, so
# `rust-release.yml` fails on a new name ("Trusted Publishing tokens do not support creating new
# crates"). Publish that one version by hand, then hand the crate over to the workflow.
#
# Usage: CARGO_REGISTRY_TOKEN=<publish-new token> scripts/rust-release/first-publish.sh <crate> [<git-ref>]
#   <git-ref>: commit the release run built (default origin/main). Use the failed run's head SHA.
# Needs git, cargo, jq, curl; on Linux also the system libs CI installs (pkg-config, libfontconfig1-dev).
set -euo pipefail

CRATE=${1:?usage: first-publish.sh <crate> [<git-ref>]}
REF=${2:-origin/main}
: "${CARGO_REGISTRY_TOKEN:?set CARGO_REGISTRY_TOKEN (crates.io token, scope publish-new)}"

# Clean clone: never publish from a working tree with local edits.
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
git clone --quiet --filter=blob:none https://github.com/cascivo/cascivo.git "$WORK/cascivo"
cd "$WORK/cascivo"
git checkout --quiet "$REF"

VERSION=$(cargo metadata --no-deps --format-version 1 |
  jq -r --arg c "$CRATE" '.packages[] | select(.name == $c) | .version')
[ -n "$VERSION" ] || { echo "no crate $CRATE at $REF"; exit 1; }
[ "$VERSION" != 0.0.0 ] || { echo "$CRATE is a 0.0.0 placeholder at $REF; merge its Version PR first"; exit 1; }

if curl -fsS -o /dev/null -A "cascivo-release" "https://crates.io/api/v1/crates/$CRATE/$VERSION"; then
  echo "$CRATE $VERSION is already on crates.io; nothing to do."
  exit 0
fi

cargo publish -p "$CRATE" --locked --dry-run
read -r -p "Dry run OK. Publish $CRATE $VERSION ($(git rev-parse --short HEAD)) to crates.io? [y/N] " ok
[ "$ok" = y ] || { echo "aborted"; exit 1; }
cargo publish -p "$CRATE" --locked

cat <<EOF

Published $CRATE $VERSION. Next:
1. https://crates.io/crates/$CRATE/settings -> Trusted Publishing -> add GitHub:
   owner cascivo, repository cascivo, workflow rust-release.yml, environment crates-io
2. Revoke the token: https://crates.io/settings/tokens
3. Re-run ALL jobs of the failed Rust release run (not only failed ones: the publish job
   reuses the old plan and would re-publish crates that are already up):
   gh run rerun <run-id> --repo cascivo/cascivo
EOF
