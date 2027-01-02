"""What the web file holds. Everything else in a formula comes from Cascivo Sans, the next font in the stack."""

# Every operator, also those Sans has: WebKit draws a minus and anything that stretches (arrows, brackets) from the first font only, and
# where that font lacks one it shows nothing at all. −b became b (PLAN-math.md, phase 0).
OPERATORS = '+−-=×÷±¬<>≤≥≠≈/\\|()[]{}→←↔↑↓√∑,;:.!?%…·*\'′″‴^~_¯ˆ˜ˇ˘´`˙¨‾∞⏞⏟'

CORE = (
    '∂∇√∛∜∏∐∫∬∭∮∀∃∄∅∈∉∋∌∧∨∩∪⊂⊃⊆⊇⊄⊅⊈⊉⊊⊋∓∘∙⋅∗∖⊕⊖⊗⊙∼≃≅≡≢≪≫∝∥∣∴∵⊢⊨⊥⊤⟂'
    '⇒⇐⇔⟶⟵⟹⟸⟺↦↗↘↙↖⇌⟨⟩⌈⌉⌊⌋‖⋯⋮⋱ℓℏℵ∠△□ℝℕℤℚℂ⋃⋂≔≜ϵϑϕϱϖ'
    # round 29: orders, lattices, boxes, categories and semantics
    '⊏⊐⊑⊒⊓⊔⊎⊘⊞⊟⊠⊡⊣⊩∦≺≻≼≽≲≳⩽⩾≐≕∶∷⋄◇⋆⋈⊲⊳⇀⇁⇋⟷⟦⟧↩↪'
    # round 30: large operators
    '⨁⨂⨀⋀⋁⨆⨄'
)
# Not ⁺⁻⁼⁽⁾ⁿ₊₋₌₍₎ (since round 30): MathML writes <msup>, and Sans, the next font in the stack, has all eleven. They were 612 bytes here

# The letters an <mi> shows: U+1D434 on. Not ϴ (U+1D6F3) and ϰ (U+1D718), which Cascivo does not draw
ITALIC = {0x210E, 0x1D6A4, 0x1D6A5} | (set(range(0x1D434, 0x1D468)) - {0x1D455}) | (set(range(0x1D6E2, 0x1D71C)) - {0x1D6F3, 0x1D718})

# Function application, invisible times and the like, and the selector that asks for a sign instead of an emoji: converters write them, and a
# browser would look for another font that has them (Firefox took ⊗ from one)
INVISIBLE = {0x2061, 0x2062, 0x2063, 0x2064, 0xFE0E}

# U+0020 makes a browser take this file for the first font, whose MATH table it then reads
WEB = frozenset(map(ord, OPERATORS + CORE)) | ITALIC | INVISIBLE | {0x20}
