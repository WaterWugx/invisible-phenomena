export interface Parameters {
  brightness: number
  strength: number
  damping: number
  softness: number
}

export const tuning = {
  brightness: { label: '光照强度', initial: 1, min: .45, max: 1.7 },
  strength: { label: '形变强度', initial: 1, min: .2, max: 1.6 },
  damping: { label: '阻尼', initial: 1, min: .55, max: 1.7 },
  softness: { label: '投影柔化', initial: 1, min: .12, max: 2.4 },
} satisfies Record<keyof Parameters, { label: string; initial: number; min: number; max: number }>

export function defaultParameters(): Parameters {
  return Object.fromEntries(Object.entries(tuning).map(([key, field]) => [key, field.initial])) as unknown as Parameters
}
