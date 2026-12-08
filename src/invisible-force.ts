import { Group, MathUtils } from 'three'
import type { GlyphAsset, StrokeResponse, StrokeSample } from './glyph'
import { paperMaterial, Ribbon, sculptedPoint } from './ribbon'
import { fixedLight, type Stage } from './stage'
import type { PointerInput } from './input'
import type { Parameters } from './parameters'
import type { Prototype } from './prototype'

const channels = 4
const limits = [.62, .46, .64, 1.2]

interface Gust {
  x: number
  y: number
  dx: number
  dy: number
  lengthSquared: number
  vx: number
  vy: number
  radius: number
  age: number
}

class FlexibleStroke {
  readonly ribbon: Ribbon
  private readonly position: Float32Array
  private readonly velocity: Float32Array
  private readonly forces: Float32Array

  constructor(
    samples: StrokeSample[],
    private response: StrokeResponse,
    private origin: [number, number],
    material: ReturnType<typeof paperMaterial>,
  ) {
    this.ribbon = new Ribbon(samples, material)
    this.position = new Float32Array(samples.length * channels)
    this.velocity = new Float32Array(this.position.length)
    this.forces = new Float32Array(this.position.length)
    this.shape()
  }

  reset() {
    this.position.fill(0)
    this.velocity.fill(0)
    this.shape()
  }

  step(dt: number, gusts: Gust[], p: Parameters) {
    const points = this.ribbon.samples
    let activity = 0

    points.forEach((s, i) => {
      const k = i * channels
      let windX = 0
      let windY = 0
      for (const gust of gusts) {
        const dx = s.x + this.origin[0] + this.position[k] - gust.x
        const dy = s.y + this.origin[1] + this.position[k + 1] - gust.y
        const t = MathUtils.clamp((dx * gust.dx + dy * gust.dy) / gust.lengthSquared, 0, 1)
        const distance = (dx - t * gust.dx) ** 2 + (dy - t * gust.dy) ** 2
        const falloff = Math.exp(-2 * distance / gust.radius ** 2 - gust.age * 13)
        windX += gust.vx * falloff
        windY += gust.vy * falloff
      }
      const start = MathUtils.smoothstep(s.t, 0, this.response.anchorStart)
      const end = 1 - MathUtils.smoothstep(s.t, this.response.anchorEnd, 1)
      const response = start * end * this.response.flexibility * p.strength * Math.min(1, 65 / Math.hypot(windX, windY))
      const across = windX * s.nx + windY * s.ny
      this.forces[k] = windX * response * 6.8
      this.forces[k + 1] = windY * response * 6
      this.forces[k + 2] = across * response * 9.2
      this.forces[k + 3] = across * response * 24
    })

    // Neighbour springs carry an impulse down each strip. Endpoints stay pinned.
    const steps = Math.max(1, Math.ceil(dt * 180))
    for (let step = 0; step < steps; step++) {
      const h = dt / steps
      for (let k = channels; k < this.position.length - channels; k++) {
        const x = this.position[k]
        const bend = this.position[k - channels] + this.position[k + channels] - 2 * x
        const elastic = (28 / this.response.flexibility) * x
        const drag = (4 / this.response.flexibility) * p.damping * this.velocity[k]
        this.velocity[k] += (this.forces[k] + 2300 * bend - elastic - drag) * h
      }
      for (let k = channels; k < this.position.length - channels; k++) {
        const limit = limits[k % channels] * (.55 + .45 * Math.sin(Math.PI * Math.floor(k / channels) / (points.length - 1)))
        const position = this.position[k] + this.velocity[k] * h
        const constrained = MathUtils.clamp(position, -limit, limit)
        if (position !== constrained) this.velocity[k] *= -.20
        this.position[k] = constrained
        activity = Math.max(activity, Math.abs(this.position[k]), Math.abs(this.velocity[k]) * .1)
      }
    }
    return activity
  }

  shape(time = 0) {
    this.ribbon.shape((s, i, side, face, point) => {
      const phase = this.response.phase
      const breath = Math.sin(time * 1.16 - s.t * 3.4 + phase) * Math.sin(Math.PI * s.t) * Math.min(1, time)
      const depth = 1.04 + .38 * Math.sin(s.t * 7.1 + phase) + .09 * phase + .044 * breath
      const roll = 1.07 * Math.sin(s.t * 7.4 + phase) + .14 + .11 * breath
      const k = i * channels
      sculptedPoint(s, side, face, depth + this.position[k + 2], roll + this.position[k + 3], point)
      point.x += this.origin[0] + this.position[k]
      point.y += this.origin[1] + this.position[k + 1]
    })
  }
}

export class InvisibleForce implements Prototype {
  readonly group = new Group()
  status = '气流静止'
  private readonly strokes: FlexibleStroke[]
  private gusts: Gust[] = []
  private unsettled = false
  private time = 0

  constructor(private stage: Stage, asset: GlyphAsset) {
    const material = paperMaterial()
    this.strokes = asset.paths.map((samples, stroke) => new FlexibleStroke(samples, asset.responses[stroke], asset.projection.force, material))
    this.group.add(...this.strokes.map(s => s.ribbon.mesh))
  }

  reset() {
    this.stage.light.position.copy(fixedLight)
    this.stage.light.target.position.set(.6, -.25, 0)
    this.strokes.forEach(stroke => stroke.reset())
    this.gusts = []
    this.status = '气流静止'
    this.unsettled = false
    this.time = 0
  }

  update(dt: number, input: PointerInput, p: Parameters) {
    this.stage.configure(p.brightness, p.softness, 1)
    this.time += dt
    const idle = this.stage.allowIdle
    const speed = input.velocity.length()
    if (input.moved && speed > .12) {
      const dx = input.wall.x - input.previous.x
      const dy = input.wall.y - input.previous.y
      this.gusts.push({
        x: input.previous.x, y: input.previous.y, dx, dy,
        lengthSquared: Math.max(.000001, dx * dx + dy * dy),
        vx: input.velocity.x, vy: input.velocity.y, radius: .58 + Math.min(speed / 35, 1) * .93, age: 0,
      })
    }
    for (const gust of this.gusts) gust.age += dt
    this.gusts = this.gusts.filter(gust => gust.age < .31).slice(-14)
    if (!this.gusts.length && !this.unsettled) {
      if (idle) this.strokes.forEach(stroke => stroke.shape(this.time))
      return idle
    }
    let energy = 0
    for (const stroke of this.strokes) energy = Math.max(stroke.step(dt, this.gusts, p), energy)
    this.status = energy > .022 ? (input.active && speed > 1 ? '气流作用中' : '笔画回弹中') : '气流静止'
    if (energy > .0008) this.strokes.forEach(stroke => stroke.shape(idle ? this.time : 0))
    else if (this.unsettled) this.strokes.forEach(stroke => stroke.reset())
    const changed = this.unsettled || energy > .0008
    this.unsettled = energy > .0008
    return changed
  }
}
