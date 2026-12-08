---
'@cascivo/charts': minor
---

Dense data no longer breaks or bloats the charts.

- `LineChart` threw `RangeError` from about 125k points because every domain was computed by
  spreading the values into `Math.min`/`Math.max`. `extent(values)` is now a single pass that
  skips non-finite values (NaN no longer poisons the result when it is the first value) and
  returns `[0, 1]` when nothing finite is left. The new `extentBy(items, value)` does the same
  through an accessor, over any iterable. Every chart and engine module (area, bar, calendar,
  candlestick, combo, funnel, line, polar, radar, radial bar, scatter, sparkline, `bin`,
  `aggregate` min/max, treemap, sankey) now uses them, so 200k points render.
- With `decimate` on, `LineChart`'s visually hidden data table lists the points the plot keeps
  (the union across series, in x order) instead of every row, and its caption reads
  "<title> (1,000 of 200,000 points)". It used to mount every row: 10k points were 30k DOM
  nodes and 100k points took 2.2s to mount. The caption string is `chartMessages.decimatedRows`
  in the `cascade.charts` namespace (English default, German built in); translate it with
  `defineCatalog(chartMessages, locale, { decimatedRows: '{shown} … {total}' })`. The new
  `decimateIndices(points, threshold, method)` returns the indices `decimate` keeps. `BarChart`
  has no decimation, so its table is unchanged.

The lazy toolbox (loading `ChartFrame`'s toolbox and export code with a dynamic `import()`) was
tried and dropped: the `LineChart` single import grew from 15,603 to 15,896 B gzip instead of
shrinking. `Toolbox` and the export helpers (`serializeSvg`, `svgToPngBlob`, `download`) are
public exports of the package entry, so they stay in the entry chunk either way, and
`lazy`/`Suspense` plus the dynamic-import glue only add bytes. It would also put a `Suspense`
boundary in server-rendered output for charts with `toolbox` on.
