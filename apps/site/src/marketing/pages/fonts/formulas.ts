// Formulas on /cascivo-math: LaTeX turned into MathML by Temml 0.14 (docs/USING-CASCIVO-MATH.md), its
// `class` and `style` attributes removed. Static markup, no library on the page.
export interface Formula {
  name: string
  latex: string
  mathml: string
}

export const FORMULAS: readonly Formula[] = [
  {
    name: 'The quadratic formula',
    latex: 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}',
    mathml:
      '<math display="block"><mrow><mi>x</mi><mo>=</mo><mfrac><mrow><mo form="prefix" stretchy="false" lspace="0em" rspace="0em">−</mo><mi>b</mi><mo>±</mo><msqrt><mrow><msup><mi>b</mi><mn>2</mn></msup><mo>−</mo><mn>4</mn><mi>a</mi><mi>c</mi></mrow></msqrt></mrow><mrow><mn>2</mn><mi>a</mi></mrow></mfrac></mrow></math>',
  },
  {
    name: 'The Gaussian integral',
    latex: '\\int_{-\\infty}^{\\infty}e^{-x^2}\\,dx=\\sqrt{\\pi}',
    mathml:
      '<math display="block"><mrow><msubsup><mo movablelimits="false">∫</mo><mrow><mo form="prefix" stretchy="false" lspace="0em" rspace="0em">−</mo><mi>∞</mi></mrow><mi>∞</mi></msubsup><msup><mi>e</mi><mrow><mo form="prefix" stretchy="false" lspace="0em" rspace="0em">−</mo><msup><mi>x</mi><mn>2</mn></msup></mrow></msup><mspace width="0.1667em"></mspace><mi>d</mi><mi>x</mi><mo>=</mo><msqrt><mrow><mi>π</mi><mspace width="0pt" height="0.5em"></mspace></mrow></msqrt></mrow></math>',
  },
  {
    name: 'The Basel problem',
    latex: '\\sum_{n=1}^{\\infty}\\frac{1}{n^2}=\\frac{\\pi^2}{6}',
    mathml:
      '<math display="block"><mrow><mrow><munderover><mo movablelimits="false">∑</mo><mrow><mi>n</mi><mo>=</mo><mn>1</mn></mrow><mi>∞</mi></munderover></mrow><mfrac><mn>1</mn><msup><mi>n</mi><mn>2</mn></msup></mfrac><mo>=</mo><mfrac><msup><mi>π</mi><mn>2</mn></msup><mn>6</mn></mfrac></mrow></math>',
  },
  {
    name: 'Ampère’s law with Maxwell’s term',
    latex:
      '\\nabla\\times\\vec{B}=\\mu_0\\vec{J}+\\mu_0\\varepsilon_0\\frac{\\partial\\vec{E}}{\\partial t}',
    mathml:
      '<math display="block"><mrow><mo form="prefix" stretchy="false">∇</mo><mo form="prefix" stretchy="false">×</mo><mover><mi>B</mi><mo stretchy="false">→</mo></mover><mo>=</mo><msub><mi>μ</mi><mn>0</mn></msub><mover><mi>J</mi><mo stretchy="false">→</mo></mover><mo>+</mo><msub><mi>μ</mi><mn>0</mn></msub><msub><mi>ε</mi><mn>0</mn></msub><mfrac><mrow><mi>∂</mi><mover><mi>E</mi><mo stretchy="false">→</mo></mover></mrow><mrow><mi>∂</mi><mi>t</mi></mrow></mfrac></mrow></math>',
  },
  {
    name: 'The inverse of a matrix',
    latex:
      '\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}^{-1}=\\frac{1}{ad-bc}\\begin{pmatrix}d&-b\\\\-c&a\\end{pmatrix}',
    mathml:
      '<math display="block"><mrow><msup><mrow><mo fence="true" form="prefix" stretchy="true">(</mo><mtable><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr><mtr><mtd><mi>c</mi></mtd><mtd><mi>d</mi></mtd></mtr></mtable><mo fence="true" form="postfix" stretchy="true">)</mo></mrow><mrow><mo form="prefix" stretchy="false" lspace="0em" rspace="0em">−</mo><mn>1</mn></mrow></msup><mo>=</mo><mfrac><mn>1</mn><mrow><mi>a</mi><mi>d</mi><mo>−</mo><mi>b</mi><mi>c</mi></mrow></mfrac><mrow><mo fence="true" form="prefix" stretchy="true">(</mo><mtable><mtr><mtd><mi>d</mi></mtd><mtd><mrow><mo form="prefix" stretchy="false">−</mo><mi>b</mi></mrow></mtd></mtr><mtr><mtd><mrow><mo form="prefix" stretchy="false">−</mo><mi>c</mi></mrow></mtd><mtd><mi>a</mi></mtd></mtr></mtable><mo fence="true" form="postfix" stretchy="true">)</mo></mrow></mrow></math>',
  },
  {
    name: 'The Schrödinger equation',
    latex: '\\hat{H}\\psi=i\\hbar\\frac{\\partial\\psi}{\\partial t}',
    mathml:
      '<math display="block"><mrow><mover><mi>H</mi><mo stretchy="false">ˆ</mo></mover><mi>ψ</mi><mo>=</mo><mi>i</mi><mi>ℏ</mi><mfrac><mrow><mi>∂</mi><mi>ψ</mi></mrow><mrow><mi>∂</mi><mi>t</mi></mrow></mfrac></mrow></math>',
  },
  {
    name: 'Bayes’ theorem',
    latex: 'P(A\\mid B)=\\frac{P(B\\mid A)P(A)}{P(B)}',
    mathml:
      '<math display="block"><mrow><mi>P</mi><mrow><mo fence="true" form="prefix" stretchy="false">(</mo><mi>A</mi><mo lspace="0.22em" rspace="0.22em" stretchy="false">|</mo><mi>B</mi><mo fence="true" form="postfix" stretchy="false">)</mo></mrow><mo>=</mo><mfrac><mrow><mi>P</mi><mrow><mo fence="true" form="prefix" stretchy="false">(</mo><mi>B</mi><mo lspace="0.22em" rspace="0.22em" stretchy="false">|</mo><mi>A</mi><mo fence="true" form="postfix" stretchy="false">)</mo></mrow><mi>P</mi><mrow><mo fence="true" form="prefix" stretchy="false">(</mo><mi>A</mi><mo fence="true" form="postfix" stretchy="false">)</mo></mrow></mrow><mrow><mi>P</mi><mrow><mo fence="true" form="prefix" stretchy="false">(</mo><mi>B</mi><mo fence="true" form="postfix" stretchy="false">)</mo></mrow></mrow></mfrac></mrow></math>',
  },
  {
    name: 'Continuity',
    latex:
      '\\forall\\varepsilon>0\\;\\exists\\delta>0:|x-a|<\\delta\\Rightarrow|f(x)-L|<\\varepsilon',
    mathml:
      '<math display="block"><mrow><mi>∀</mi><mi>ε</mi><mo>&gt;</mo><mn>0</mn><mspace width="0.2778em"></mspace><mi>∃</mi><mi>δ</mi><mo>&gt;</mo><mn>0</mn><mo lspace="0.2222em" rspace="0.2222em">:</mo><mi>|</mi><mi>x</mi><mo>−</mo><mi>a</mi><mi>|</mi><mo>&lt;</mo><mi>δ</mi><mo stretchy="false">⇒</mo><mi>|</mi><mi>f</mi><mrow><mo fence="true" form="prefix" stretchy="false">(</mo><mi>x</mi><mo fence="true" form="postfix" stretchy="false">)</mo></mrow><mo>−</mo><mi>L</mi><mi>|</mi><mo>&lt;</mo><mi>ε</mi></mrow></math>',
  },
  {
    name: 'Distributive sets',
    latex: 'A\\cup(B\\cap C)=(A\\cup B)\\cap(A\\cup C)',
    mathml:
      '<math display="block"><mrow><mi>A</mi><mo>∪</mo><mrow><mo fence="true" form="prefix" stretchy="false">(</mo><mi>B</mi><mo>∩</mo><mi>C</mi><mo fence="true" form="postfix" stretchy="false">)</mo></mrow><mo>=</mo><mrow><mo fence="true" form="prefix" stretchy="false">(</mo><mi>A</mi><mo>∪</mo><mi>B</mi><mo fence="true" form="postfix" stretchy="false">)</mo></mrow><mo>∩</mo><mrow><mo fence="true" form="prefix" stretchy="false">(</mo><mi>A</mi><mo>∪</mo><mi>C</mi><mo fence="true" form="postfix" stretchy="false">)</mo></mrow></mrow></math>',
  },
  {
    name: 'Nested roots',
    latex: '\\sqrt[3]{x+\\sqrt{1+\\frac{1}{y}}}',
    mathml:
      '<math display="block"><mroot><mrow><mi>x</mi><mo>+</mo><msqrt><mrow><mn>1</mn><mo>+</mo><mfrac><mn>1</mn><mi>y</mi></mfrac></mrow></msqrt></mrow><mn>3</mn></mroot></math>',
  },
]

const named = (name: string): Formula => {
  const found = FORMULAS.find((f) => f.name === name)
  if (!found) throw new Error(`no formula "${name}"`)
  return found
}

/** What the landing page shows: PosterFormulas.tsx, and web/layouts/sections/formulas.html through web-data.json. */
export const LANDING_FORMULAS = {
  lead: named('The quadratic formula'),
  grid: [
    'The Gaussian integral',
    'The inverse of a matrix',
    'Ampère’s law with Maxwell’s term',
    'The Schrödinger equation',
    'Bayes’ theorem',
    'Nested roots',
  ].map(named),
  weights: { formula: named('The Basel problem'), steps: [200, 400, 700, 900] },
}
