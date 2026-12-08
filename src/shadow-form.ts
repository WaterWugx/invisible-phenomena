import { Group, MathUtils, Vector3 } from 'three'
import type { GlyphAsset } from './glyph'
import { paperMaterial, Ribbon } from './ribbon'
import { referenceLight, type Stage } from './stage'
import type { PointerInput } from './input'
import type { Parameters } from './parameters'
import type { Prototype } from './prototype'

export class ShadowForm implements Prototype {
  readonly group = new Group()
  status = '基准光位'
  private readonly target: Vector3
  private readonly desired = new Vector3()
  private distance = 1
  private actualDistance = 1
  private tracking = false
  private time = 0

  constructor(private stage: Stage, asset: GlyphAsset) {
    this.target = new Vector3(...asset.projection.optical, 0)
    const material = paperMaterial()
    asset.paths.forEach((samples, stroke) => {
      const ribbon = new Ribbon(samples, material)
      ribbon.shape((s, _i, side, face, point) => {
        const style = asset.responses[stroke]
        const flatWidth = side * s.width * .55
        const wave = s.t * (6.1 + 1.25 * style.flexibility) + style.phase
        const depth = 1.56 + .92 * Math.sin(wave) + .16 * Math.sin(wave * 1.84 + .5)
        const taper = MathUtils.smoothstep(s.width, .025, .28)
        const fold = taper * (side * (.18 + .36 * Math.sin(wave * .75)) + .12 * (1 - side * side)) + face * .009
        const alongRay = (depth + fold) / referenceLight.z
        // Intersecting each vertex's light ray with z=0 recovers its authored glyph coordinate.
        point.set(s.x + this.target.x + flatWidth * s.nx, s.y + this.target.y + flatWidth * s.ny, 0)
          .lerp(referenceLight, alongRay)
      })
      this.group.add(ribbon.mesh)
    })
  }

  zoom(delta: number) {
    this.distance = MathUtils.clamp(this.distance - delta * .0007, .73, 1.60)
  }

  reset() {
    this.distance = this.actualDistance = 1
    this.stage.light.position.copy(referenceLight)
    this.stage.light.target.position.copy(this.target)
    this.tracking = false
    this.time = 0
    this.status = '基准光位'
  }

  update(dt: number, input: PointerInput, p: Parameters) {
    if (input.moved) this.tracking = true
    this.time += dt
    this.actualDistance = MathUtils.damp(this.actualDistance, this.distance, 10, dt)
    this.desired.copy(referenceLight).sub(this.target).multiplyScalar(this.actualDistance).add(this.target)
    if (this.tracking && input.active) {
      const deadzone = (value: number) => Math.sign(value) * Math.max(0, (Math.abs(value) - .045) / .955)
      this.desired.x += deadzone(input.ndc.x) * 5.45 * p.strength
      this.desired.y += deadzone(input.ndc.y) * 4.3 * p.strength
      this.desired.x += input.velocity.x * .013
      this.desired.y += input.velocity.y * .013
    } else if (this.stage.allowIdle) {
      const envelope = Math.min(1, this.time * .28)
      this.desired.x += .093 * Math.sin(this.time * .73) * envelope
      this.desired.y += .067 * Math.sin(this.time * .62) * envelope
    }
    const light = this.stage.light
    const changed = light.position.distanceToSquared(this.desired) > .000002
    if (changed) light.position.lerp(this.desired, 1 - Math.exp(-dt * 12 * p.damping))
    this.stage.configure(p.brightness, p.softness, this.actualDistance)
    this.status = light.position.distanceToSquared(referenceLight) < .075 ? '基准光位' : '光位偏移'
    return changed
  }
}
