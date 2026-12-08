import { Group } from 'three'
import type { PointerInput } from './input'
import type { Parameters } from './parameters'

export interface Prototype {
  group: Group
  status: string
  update(dt: number, pointer: PointerInput, parameters: Parameters): boolean
  reset(): void
}
