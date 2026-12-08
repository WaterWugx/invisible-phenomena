import { CatmullRomCurve3, Vector3 } from 'three'

export const glyphSegments = 96
export type StrokeControl = [x: number, y: number, width: number]

export interface StrokeSample {
  x: number
  y: number
  nx: number
  ny: number
  width: number
  t: number
}

export interface StrokeResponse {
  phase: number
  anchorStart: number
  anchorEnd: number
  flexibility: number
}

export interface GlyphAsset {
  paths: StrokeSample[][]
  responses: StrokeResponse[]
  projection: Record<'optical' | 'force' | 'digital', [x: number, y: number]>
}

export function strokeResponse(index: number): StrokeResponse {
  return { phase: index * 1.67, anchorStart: .03, anchorEnd: .96, flexibility: 1 }
}

export function sampleControls(controls: StrokeControl[]): StrokeSample[] {
  const curve = new CatmullRomCurve3(controls.map(p => new Vector3(...p)), false, 'centripetal')
  curve.arcLengthDivisions = 600
  return Array.from({ length: glyphSegments + 1 }, (_, i) => {
    const t = i / glyphSegments
    const { x, y, z } = curve.getPointAt(t)
    const tangent = curve.getTangentAt(t)
    const length = Math.hypot(tangent.x, tangent.y) || 1
    return { x, y, nx: -tangent.y / length, ny: tangent.x / length, width: Math.max(.028, z), t }
  })
}
