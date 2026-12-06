"""Build CascivoMono-<version>.zip (ttf/, woff2/, OFL.txt) from fonts/cascivo-mono.

Variable files are always included; static instances (CascivoMono-<Style>.ttf/.woff2, no
axis brackets) are added when fonts/cascivo-mono/fonts holds them. Deterministic: fixed
timestamps, sorted names. Usage: python3 -I scripts/fonts/release-zip.py [outdir]
"""
import sys, zipfile
from pathlib import Path

from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[2] / "fonts" / "cascivo-mono"
src = root / "fonts"
out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "dist"

variable = src / "CascivoMono[opsz,wght].ttf"
if not variable.exists():
    sys.exit(f"missing {variable}: build the family first")
version = TTFont(variable)["name"].getDebugName(5).removeprefix("Version ").split(";")[0].strip()

entries = {"OFL.txt": root / "OFL.txt"}
for p in sorted(src.glob("*.ttf")):
    entries[f"ttf/{p.name}"] = p
for p in sorted(src.glob("*.woff2")):
    entries[f"woff2/{p.name}"] = p

out.mkdir(parents=True, exist_ok=True)
target = out / f"CascivoMono-{version}.zip"
with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
    for name in sorted(entries):
        info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        z.writestr(info, entries[name].read_bytes())
statics = sum(1 for n in entries if "[" not in n and n != "OFL.txt")
print(f"{target} ({len(entries)} files, {statics} static)")
