"""What the web file holds. Everything else in a formula comes from Cascivo Sans, the next font in the stack."""

# Every operator, also those Sans has: WebKit draws a minus and anything that stretches (arrows, brackets) from the first font only, and
# where that font lacks one it shows nothing at all. −b became b (PLAN-math.md, phase 0).
OPERATORS = '+−-=×÷±¬<>≤≥≠≈/\\|()[]{}→←↔↑↓√∑,;:.!…·*'

# U+0020 makes a browser take this file for the first font, whose MATH table it then reads
WEB = frozenset(map(ord, OPERATORS)) | {0x20}
