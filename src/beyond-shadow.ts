import { Group, MathUtils, Object3D, Vector2 } from 'three'
import type { GlyphAsset } from './glyph'
import { paperMaterial, Ribbon, sculptedPoint } from './ribbon'
import { fixedLight, type Stage } from './stage'
import { DigitalProjection } from './digital-projection'
import type { PointerInput } from './input'
import type { Parameters } from './parameters'
import type { Prototype } from './prototype'

export class BeyondShadow implements Prototype {
  readonly group = new Group()
  status = '影子静止'
  private readonly sculpture = new Group()
  private readonly projection: DigitalProjection
  private readonly origin: Vector2
  private readonly heldAt = new Vector2()
  private readonly focus = new Vector2()
  private readonly focusGoal = new Vector2()
  private readonly displacement = new Vector2()
  private readonly desired = new Vector2()
  private readonly velocity = new Vector2()
  private grabbed = false
  private wasPressed = false
  private wasStirring = false
  private maskReady = false
  private time = 0
  private wake = 0

  constructor(private stage: Stage, asset: GlyphAsset, model: Object3D | null) {
    this.origin = new Vector2(...asset.projection.digital)
    this.projection = new DigitalProjection(asset.paths)
    if (model) {
      model.position.x -= 1.09
      model.position.y += .58
      this.sculpture.add(model)
    } else {
      const material = paperMaterial()
      asset.paths.forEach((stroke, i) => {
        const ribbon = new Ribbon(stroke, material)
        ribbon.shape((s, _i, side, face, point) => {
          const angle = s.t * 8.1 + asset.responses[i].phase
          const depth = 1.59 + .83 * Math.sin(angle) + .13 * i
          sculptedPoint(s, side, face, depth, 1.31 * Math.sin(angle + .41), point)
          point.x += -.84 + .35 * Math.sin(angle) + .29 * s.y
          point.y += .40 + .22 * Math.cos(angle) - .14 * s.x
        })
        this.sculpture.add(ribbon.mesh)
      })
    }
    this.group.add(this.sculpture)
  }

  reset() {
    this.stage.light.position.copy(fixedLight)
    this.stage.light.target.position.set(.64, -.25, 0)
    this.stage.setInk(this.projection.target.texture)
    this.stage.renderer.domElement.removeAttribute('data-grab')
    this.desired.set(0, 0)
    this.displacement.set(0, 0)
    this.velocity.set(0, 0)
    this.focus.copy(this.origin)
    this.focusGoal.copy(this.origin)
    this.sculpture.rotation.set(0, 0, 0)
    this.grabbed = this.wasPressed = this.wasStirring = this.maskReady = false
    this.wake = this.time = 0
    this.projection.reset()
    this.status = '影子静止'
  }

  private pointerDistance(x: number, y: number) {
    const vertices = this.projection.main.positions.array
    let nearest = Infinity
    for (let i = 0; i < vertices.length; i += 6) {
      const dx = x - .5 * (vertices[i] + vertices[i + 3])
      const dy = y - .5 * (vertices[i + 1] + vertices[i + 4])
      nearest = Math.min(nearest, dx * dx + dy * dy)
    }
    return Math.sqrt(nearest)
  }

  update(dt: number, input: PointerInput, p: Parameters) {
    this.stage.configure(p.brightness, p.softness, 1)
    this.time += dt
    const distance = input.active && this.maskReady ? this.pointerDistance(input.wall.x, input.wall.y) : Infinity
    const hovering = distance < .76
    if (!input.pressed) this.grabbed = false
    if (input.pressed && !this.wasPressed && hovering) {
      this.grabbed = true
      this.heldAt.set(input.wall.x, input.wall.y).sub(this.displacement)
      this.focus.set(input.wall.x, input.wall.y)
      this.focusGoal.copy(this.focus)
    }
    this.wasPressed = input.pressed
    this.stage.renderer.domElement.dataset.grab = this.grabbed ? 'active' : hovering ? 'ready' : ''

    this.desired.set(0, 0)
    if (this.grabbed) {
      this.desired.set(input.wall.x, input.wall.y).sub(this.heldAt).multiplyScalar(p.strength).clampLength(0, 2.25)
      this.focusGoal.copy(this.heldAt).addScaledVector(this.displacement, .24)
    } else if (hovering && !input.pressed) {
      this.focusGoal.set(input.wall.x, input.wall.y)
      this.desired.set(input.wall.x - this.origin.x, input.wall.y - this.origin.y)
        .clampLength(0, .33).multiplyScalar((1 - distance / .76) * p.strength)
    }
    this.focus.lerp(this.focusGoal, 1 - Math.exp(-dt * 6.5))

    const steps = Math.max(1, Math.ceil(dt * 155))
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      const spring = this.grabbed ? 62 : 10
      this.velocity.addScaledVector(this.desired, spring * h)
        .addScaledVector(this.displacement, -spring * h)
        .multiplyScalar(Math.exp(-h * (this.grabbed ? 10.5 : 4.08) * p.damping))
      this.displacement.addScaledVector(this.velocity, h).clampLength(0, 2.25)
    }
    const effort = this.grabbed ? Math.min(1, input.velocity.length() / 18) : 0
    this.wake = MathUtils.damp(this.wake, effort, effort > this.wake ? 13 : 1.25, dt)
    const stirring = this.displacement.lengthSq() + this.velocity.lengthSq() > .000003 || this.wake > .004
    if (!stirring) this.displacement.set(0, 0)
    this.sculpture.rotation.x = this.displacement.y * -.017
    this.sculpture.rotation.y = this.displacement.x * .022
    this.status = this.grabbed ? '牵引中' : hovering ? '影子感应中' : stirring ? '影子回归中' : '影子静止'

    const trailStrength = this.maskReady && this.displacement.lengthSq() > .007 ? this.wake * Math.min(1, this.velocity.length() * .43) : 0
    const hasTrail = this.projection.remember(dt, trailStrength, p.damping)
    const needsPaint = stirring || this.wasStirring || this.stage.allowIdle || hasTrail || !this.maskReady
    if (needsPaint) this.paint()
    this.wasStirring = stirring
    return needsPaint
  }

  private paint() {
    const { x: pullX, y: pullY } = this.displacement
    const twist = .23 * (pullX - pullY)
    const t = this.stage.allowIdle ? this.time : 0
    this.projection.samples.forEach((s, i) => {
      const x = s.x * 1.04 + this.origin.x
      const y = s.y * .98 + this.origin.y
      const dx = x - this.focus.x
      const dy = y - this.focus.y
      const local = Math.exp(-(dx * dx + dy * dy) / 2.7)
      const weight = .17 + .83 * local
      const breath = Math.sin(t * 1.27 - s.t * 4.4 + s.x) * Math.sin(Math.PI * s.t) * Math.min(1, t)
      const ripple = this.wake * local * Math.sin(this.time * 5.4 - s.t * 12.8 + i * .027)
      const centerX = x + weight * pullX - twist * dy * local + s.nx * (.085 * breath + .18 * ripple)
      const centerY = y + weight * pullY + twist * dx * local + s.ny * (.085 * breath + .18 * ripple)
      const width = .66 * s.width * (1 + .19 * local * pullX + .25 * ripple)
      const positions = this.projection.main.positions
      positions.setXYZ(i * 2, centerX - s.nx * width, centerY - s.ny * width, 0)
      positions.setXYZ(i * 2 + 1, centerX + s.nx * width, centerY + s.ny * width, 0)
    })
    this.projection.render(this.stage.renderer)
    this.maskReady = true
  }
}
