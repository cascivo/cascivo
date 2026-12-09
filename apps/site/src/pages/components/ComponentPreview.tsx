import { demos } from '../../demos'
import { chartDemos } from '../../chart-demos'

/**
 * The live preview of a registry entry. Its own lazy chunk: the demo map imports every
 * component (data table, charts, steps …), which would otherwise weigh on every component page
 * before its text renders.
 */
export function ComponentPreview({ name }: { name: string }) {
  // Chart slugs carry a `chart/` prefix (e.g. `chart/line-chart`); their live
  // previews live in a separate module keyed by the bare name.
  const Demo = name.startsWith('chart/') ? chartDemos[name.slice('chart/'.length)] : demos[name]
  return Demo ? <Demo /> : <span class="muted">No live preview.</span>
}
