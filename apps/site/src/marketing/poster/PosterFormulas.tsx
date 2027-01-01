import { LANDING_FORMULAS, type Formula } from '../pages/fonts/formulas'
import '../font-faces/formulas.css'

const { lead, grid, weights } = LANDING_FORMULAS

/** The markup is a constant of this package (formulas.ts). Focusable: a long formula scrolls in its cell. */
function Rendered({ formula, label = formula.name }: { formula: Formula; label?: string }) {
  return (
    <div
      className="pg-formula"
      tabIndex={0}
      role="group"
      aria-label={label}
      dangerouslySetInnerHTML={{ __html: formula.mathml }}
    />
  )
}

/** Cascivo Math at work. Below the fold, so the fonts load only when the section comes near. */
export function PosterFormulas() {
  return (
    <section className="pg-section" id="formulas" aria-label="Formulas in Cascivo Math">
      <div className="pg-pad pg-head">
        <h2 className="pg-display pg-display--section">Formulas that match the type</h2>
        <p className="pg-eyebrow">cascivo math</p>
      </div>
      <div className="pg-cols pg-cols--5-7 pg-formulas">
        <div className="pg-pad pg-acid pg-formulas-lead">
          <Rendered formula={lead} />
          <p className="pg-body">
            Cascivo Math sets MathML in the look of Cascivo Sans. Everything here is live text that
            you can select and copy: roots and brackets grow with their content, and the browser
            does the layout without a script.
          </p>
          <a className="pg-formulas-link" href="/cascivo-math">
            See the font and download it →
          </a>
        </div>
        <div className="pg-tiles">
          {grid.map((f) => (
            <div key={f.name} className="pg-pad pg-formula-cell">
              <Rendered formula={f} />
              <p className="pg-mono">{f.name}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="pg-tiles pg-tiles--4 pg-formulas-weights">
        {weights.steps.map((w) => (
          <div key={w} className="pg-pad pg-formula-cell" style={{ fontWeight: w }}>
            <Rendered
              formula={weights.formula}
              label={`${weights.formula.name}, weight ${String(w)}`}
            />
            <p className="pg-mono">{w}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
