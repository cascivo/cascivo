import { SkipNavLink, SkipNavTarget } from '@cascivo/components/skip-nav'
import { CopyButton } from '@cascivo/components/copy-button'
import { Header } from '../../sections/Header'
import { Footer } from '../../sections/Footer'
import { LinkButton } from '../../sections/LinkButton'
import { formatKb } from '../cascivo-sans/data'
import { familyHref, MATH, MATH_SNIPPET } from './families'
import { FORMULAS, type Formula } from './formulas'
import { FAMILY_SIZES } from './sizes.generated'
import '../cascivo-sans/font.css'
import './fonts.css'
import '../../font-faces/math.css'

const WEIGHTS = [100, 300, 400, 600, 700, 900]

const SIGNS = [
  '+ − ± × ÷ ⋅ = ≠ ≈ ≡ ≅ < > ≤ ≥ ≪ ≫ ∝',
  '∈ ∉ ∋ ∪ ∩ ⊂ ⊃ ⊆ ⊇ ∅ ∖ ∀ ∃ ∄ ¬ ∧ ∨ ⊢ ⊨',
  '∑ ∏ ∐ ∫ ∬ ∭ ∮ ⋃ ⋂ ⨁ ⨂ ⨀ ⋀ ⋁ ⨆ ⨄ √ ∂ ∇ ∞ ℏ ℓ ℵ',
  '→ ← ↔ ⇒ ⇐ ⇔ ↦ ⇌ ⟨ ⟩ ⌈ ⌉ ⌊ ⌋ ‖ ℝ ℕ ℤ ℚ ℂ',
  '𝑎𝑏𝑐𝑑𝑒𝑓𝑔ℎ𝑖𝑗𝑘 𝐴𝐵𝐶𝐷𝐸𝐹𝐺 𝛼𝛽𝛾𝛿𝜀𝜃𝜆𝜇𝜋𝜎𝜑𝜓𝜔',
]

/** The markup is a constant of this package (formulas.ts), never user input. */
function MathMarkup({ formula }: { formula: Formula }) {
  // Focusable, because a long formula scrolls inside its card on a phone.
  return (
    <div
      className="cs-formula"
      tabIndex={0}
      role="group"
      aria-label={formula.name}
      dangerouslySetInnerHTML={{ __html: formula.mathml }}
    />
  )
}

/** /cascivo-math: what the font does, shown with MathML the browser lays out. */
export function MathPage() {
  const [first] = FORMULAS
  return (
    <>
      <SkipNavLink />
      <Header />
      <SkipNavTarget>
        <main className="cs-page">
          <section className="proof-hero" aria-labelledby="cs-title">
            <p className="guides-eyebrow">Typeface · {MATH.tagline}</p>
            <h1 id="cs-title" className="cs-hero-title">
              {MATH.name}
            </h1>
            <p className="proof-hero-sub">{MATH.summary}</p>
            <div className="cs-hero-actions">
              <LinkButton href="#cs-get">Download</LinkButton>
              <LinkButton href="/docs/guides/using-cascivo-math" variant="secondary">
                Write formulas
              </LinkButton>
              <LinkButton href="/fonts" variant="secondary">
                All fonts
              </LinkButton>
            </div>
          </section>

          <section className="cs-section" aria-labelledby="cs-why-title">
            <h2 id="cs-why-title">About {MATH.name}</h2>
            <ul className="cs-why">
              {MATH.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>

          <section className="cs-section" aria-labelledby="cs-formulas-title">
            <h2 id="cs-formulas-title">Formulas</h2>
            <ul className="cs-formulas">
              {FORMULAS.map((formula) => (
                <li key={formula.name}>
                  <MathMarkup formula={formula} />
                  <p className="cs-note">{formula.name}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="cs-section" aria-labelledby="cs-weights-title">
            <h2 id="cs-weights-title">Weights</h2>
            <p className="cs-note">
              Every sign takes the weight of the text. Fraction and root bars do so in Chromium;
              Firefox and Safari keep them at the regular thickness for now.
            </p>
            {first ? (
              <ul className="cs-formulas">
                {WEIGHTS.map((weight) => (
                  <li key={weight} style={{ fontWeight: weight }}>
                    <MathMarkup formula={first} />
                    <p className="cs-note">{weight}</p>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="cs-section" aria-labelledby="cs-signs-title">
            <h2 id="cs-signs-title">Signs and letters</h2>
            <div className="cs-charset cs-signs" role="group" aria-label="Signs and italic letters">
              {SIGNS.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </section>

          <section id="cs-get" className="cs-section" aria-labelledby="cs-get-title">
            <h2 id="cs-get-title">Get the font</h2>
            <ul className="cs-downloads">
              {MATH.files.map((file) => {
                const bytes = FAMILY_SIZES[`${MATH.id}/${file.name}`]
                return (
                  <li key={file.name}>
                    <a href={familyHref(MATH, file.name)} download={file.name}>
                      {file.label}
                    </a>
                    <span className="cs-download-meta">
                      {file.kind === 'web' ? 'Web' : 'Desktop'}
                      {bytes === undefined ? '' : ` · ${formatKb(bytes)}`}
                    </span>
                  </li>
                )
              })}
            </ul>
            <p className="cs-note">
              Load it together with <a href="/cascivo-sans">Cascivo Sans</a>, which has the upright
              letters and figures, and add:
            </p>
            <div className="cs-snippet">
              <pre>
                <code>{MATH_SNIPPET}</code>
              </pre>
              <CopyButton className="cs-snippet-copy" value={MATH_SNIPPET} />
            </div>
          </section>
        </main>
      </SkipNavTarget>
      <Footer />
    </>
  )
}
