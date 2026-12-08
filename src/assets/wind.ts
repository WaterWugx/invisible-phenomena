import { sampleControls, strokeResponse, type GlyphAsset, type StrokeControl } from '../glyph'

// Temporary hand-drawn centre lines. Width is authored alongside each curve.
const paths: StrokeControl[][] = [
  [[-1.38, 1.79, .07], [-1.42, 1.43, .28], [-1.39, .94, .44], [-1.54, .15, .48],
    [-1.77, -.63, .42], [-2.11, -1.24, .23], [-2.51, -1.76, .027]],
  [[-1.69, 1.65, .035], [-.97, 1.72, .28], [-.11, 1.87, .36], [.62, 2.00, .39],
    [1.03, 1.92, .42], [1.20, 1.61, .47], [1.17, .94, .53], [1.17, .06, .48], [1.31, -.71, .41],
    [1.62, -1.38, .38], [2.02, -1.69, .35], [2.32, -1.60, .25], [2.50, -1.11, .03]],
  [[.65, 1.16, .05], [.56, .86, .27], [.30, .39, .38], [-.11, -.10, .43], [-.51, -.65, .35], [-1.06, -1.26, .028]],
  [[-.99, .91, .027], [-.61, .69, .17], [-.16, .40, .29], [.30, -.06, .39], [.68, -.59, .33], [.90, -1.03, .04]],
]

export const wind: GlyphAsset = {
  paths: paths.map(sampleControls),
  responses: [
    { ...strokeResponse(0), phase: .35, anchorStart: .14, flexibility: .87 },
    { ...strokeResponse(1), phase: 2.5, anchorStart: .12, anchorEnd: .91, flexibility: .78 },
    { ...strokeResponse(2), phase: -.8, anchorEnd: .89, flexibility: 1.13 },
    { ...strokeResponse(3), phase: 1.3, anchorStart: .1, flexibility: 1.22 },
  ],
  projection: { optical: [1.46, -.40], force: [-.34, .15], digital: [1.34, -.51] },
}
