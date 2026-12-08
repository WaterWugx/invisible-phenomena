import {
  BufferAttribute, BufferGeometry, Group, LineSegments, LineBasicMaterial, Mesh, Raycaster, Vector2, Vector3,
  type Object3D,
} from 'three'
import { sculptedPoint } from '../ribbon'
import type { PointerInput } from '../input'
import type { GlyphAsset, StrokeSample } from '../glyph'
import { keyPosition } from './lighting'
import { nearestStroke, Relief } from './modeling'
import { projection } from './projection'
import { Exposures, exposureLifetime, exposureLimit } from './history'
import type { Layer } from './stage'

export interface Frame {
  input: PointerInput
  dt: number
  time: number
}

export interface Study {
  group: Group
  strength: number
  reset(): void
  layer(layer: Layer): void
  tap(x: number, y: number, time: number): void
  update(frame: Frame): boolean
  cursor?: string
}

const idle = () => {}

export function windStudy(glyph: GlyphAsset, model: Object3D | null): Study {
  const relief = new Relief(glyph, model)
  const shadowOnly = relief.material.clone()
  shadowOnly.colorWrite = shadowOnly.depthWrite = false
  const air = new Vector2()
  const drift = new Vector2()
  const sampleAir = new Vector2()
  const outerStrokes = Math.min(2, glyph.paths.length)

  for (const ribbon of relief.ribbons.slice(outerStrokes)) ribbon.mesh.material = shadowOnly

  function shape(time: number) {
    relief.ribbons.forEach((ribbon, index) => {
      const isCast = index >= outerStrokes
      const response = glyph.responses[index]
      ribbon.shape((s, _, side, face, out) => {
        const pulse = Math.sin(time * 7 - s.t * 8 + response.phase)
        const flex = Math.sin(Math.PI * s.t) ** .7 * response.flexibility * (.76 + pulse * .24)
        const gust = isCast ? drift : air
        const depth = isCast ? .53 + .30 * Math.sin(s.t * Math.PI) : .16 + .70 * Math.sin(s.t * Math.PI) ** 1.1
        const roll = Math.sin(s.t * 5.5 + response.phase) * (isCast ? .34 : .92) + gust.x * flex * .46
        sculptedPoint(s, side * (isCast ? .87 : 1), face, depth + gust.y * flex * .12, roll, out)
        if (isCast) {
          out.x += keyPosition.x / keyPosition.z * depth
          out.y += keyPosition.y / keyPosition.z * depth
        }
        out.x += gust.x * flex * (isCast ? .37 : .19)
        out.y += gust.y * flex * (isCast ? .37 : .19)
      })
    })
    relief.tilt(air, .22)
  }

  return {
    group: relief.body, strength: 0, tap: idle,
    layer(layer) {
      relief.show(layer, outerStrokes)
      for (const ribbon of relief.ribbons.slice(outerStrokes)) ribbon.mesh.visible = layer !== 'body'
    },
    reset() {
      air.set(0, 0)
      drift.set(0, 0)
      this.strength = 0
      shape(0)
    },
    update({ input, dt, time }) {
      const influence = input.active ? Math.exp(-Math.max(0, input.wall.length() - 2.8) * 1.2) : 0
      sampleAir.copy(input.velocity).multiplyScalar(influence / 21).clampLength(0, 1.22)
      air.lerp(sampleAir, 1 - Math.exp(-5.5 * dt))
      drift.lerp(air, 1 - Math.exp(-2.8 * dt))
      const moving = air.lengthSq() + drift.lengthSq() > .00003
      if (!moving && this.strength === 0) return false
      this.strength = moving ? Math.min(1, .82 * Math.max(air.length(), drift.length())) : 0
      shape(moving ? time : 0)
      return true
    },
  }
}

const pulseCount = 7
const pulseLifetime = 2.5

function projectedStudy(glyph: GlyphAsset, model: Object3D | null, image: Mesh) {
  const group = new Group()
  const body = new Relief({ ...glyph, paths: [] }, model)
  group.add(body.body, image)
  return {
    group,
    layer(layer: Layer) {
      image.visible = layer !== 'body'
      body.body.visible = layer !== 'light'
      body.show(layer, 0, false)
    },
  }
}

export function soundStudy(glyph: GlyphAsset, model: Object3D | null): Study {
  const pulses = Array.from({ length: pulseCount }, () => new Vector3(0, 0, -20))
  const clock = { value: 0 }
  const image = projection(glyph, { clock, pulses: { value: pulses } }, `
    uniform float clock;
    uniform vec3 pulses[${pulseCount}];
    void main() {
      vec2 offset = vec2(0.);
      float glow = 0.;
      float rings = 0.;
      for (int i = 0; i < ${pulseCount}; ++i) {
        float age = clock - pulses[i].z;
        if (age >= ${pulseLifetime}) continue;
        vec2 ray = point - pulses[i].xy;
        float d = length(ray);
        float phase = d - age * 7.4;
        float decay = exp(-age * 1.9 - d * .10);
        float envelope = exp(-phase * phase * 1.3) * decay;
        float oscillation = sin(phase * 15.) * envelope;
        offset += ray / max(d, .001) * oscillation * .155;
        glow += envelope;
        rings += exp(-abs(phase) * 41.) * decay * .53;
        rings += exp(-abs(phase + .34) * 27.) * decay * .17;
        rings += exp(-abs(phase + .67) * 24.) * decay * .11;
      }
      vec2 q = point - clamp(offset, vec2(-.29), vec2(.29));
      float core = softStencil(q, .025);
      float fog = softStencil(q, .155) * .31;
      float hotspot = .72 + .28 * exp(-dot(point - vec2(-.7, 1.4), point - vec2(-.7, 1.4)) * .19);
      float alpha = core * (.59 * hotspot + glow * .23) + fog + rings;
      gl_FragColor = vec4(vec3(.94), min(.96, alpha));
    }
  `)
  let next = 0
  return {
    ...projectedStudy(glyph, model, image), strength: 0,
    tap(x, y, time) {
      pulses[next].set(x, y, time)
      next = (next + 1) % pulseCount
    },
    reset() {
      for (const pulse of pulses) pulse.z = -20
      next = this.strength = 0
    },
    update({ time }) {
      const old = this.strength
      this.strength = Math.min(1, pulses.reduce((sum, { z }) => {
        const age = time - z
        return sum + (age < pulseLifetime ? Math.exp(-age * 2.1) * .70 : 0)
      }, 0))
      clock.value = time
      return old > 0 || this.strength > 0
    },
  }
}

export function forceStudy(glyph: GlyphAsset, model: Object3D | null): Study {
  const relief = new Relief(glyph, model)
  relief.material.color.set(0x9d9d9d)
  relief.material.metalness = .44
  relief.material.roughness = .33
  const group = new Group().add(relief.body)
  const offsets = glyph.paths.map(() => new Vector2())
  const velocities = glyph.paths.map(() => new Vector2())
  const target = new Vector2()
  const motion = new Vector2()
  const tension = new LineSegments(
    new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(12), 3)),
    new LineBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
  )
  tension.frustumCulled = false
  group.add(tension)
  let grabbed: ReturnType<typeof nearestStroke>
  const origin = new Vector2()
  const otherJoint = new Vector2()
  const modelRay = new Raycaster(new Vector3(), new Vector3(0, 0, -1))
  let view: Layer = 'all'

  function hit(x: number, y: number, radius: number) {
    if (!model || view === 'light') return nearestStroke(glyph, x, y, radius)
    modelRay.ray.origin.set(x, y, 13)
    return modelRay.intersectObject(model, true).length ? nearestStroke(glyph, x, y, Infinity) : undefined
  }

  function weight(sample: StrokeSample, index: number) {
    const center = index === grabbed?.stroke ? grabbed.sample.t : .43
    return (.22 + .78 * Math.sin(sample.t * Math.PI)) * Math.exp(-((sample.t - center) ** 2) * 7)
  }

  function shape(strength: number) {
    relief.ribbons.forEach((ribbon, index) => {
      const offset = offsets[index]
      ribbon.shape((s, _, side, face, out) => {
        const local = weight(s, index)
        const curve = Math.sin(s.t * Math.PI)
        const depth = .26 + curve * (index % 2 ? .62 : .41)
        const stress = offset.x * s.ny - offset.y * s.nx
        sculptedPoint(s, side * (1 - Math.min(.24, Math.abs(stress) * .32) * local), face,
          depth + stress * .30 * local, Math.sin(s.t * 7 + index) * .7 + stress * local, out)
        out.z += (1 - Math.abs(side)) * s.width * .62
        out.x += offset.x * local
        out.y += offset.y * local
      })
    })
    relief.tilt(motion, .45)
    tension.material.opacity = Math.min(.76, strength * 1.12)
    if (!grabbed) return
    const { stroke, sample } = grabbed
    const at = offsets[stroke]
    const local = weight(sample, stroke)
    const x = sample.x + at.x * local
    const y = sample.y + at.y * local
    const line = tension.geometry.getAttribute('position')
    line.setXYZ(0, origin.x, origin.y, 1.5)
    line.setXYZ(1, x, y, 1.5)
    line.setXYZ(2, x, y, 1.5)
    line.setXYZ(3, otherJoint.x, otherJoint.y, 1.5)
    line.needsUpdate = true
  }

  return {
    group, strength: 0, cursor: '',
    tap(x, y) {
      grabbed = hit(x, y, .25)
      origin.set(x, y)
      const link = glyph.paths.find((_, i) => i !== grabbed?.stroke)
      const joint = link?.[Math.round((link.length - 1) * .42)]
      otherJoint.set(joint?.x ?? origin.x, joint?.y ?? origin.y)
    },
    layer(layer) {
      view = layer
      relief.show(layer, glyph.paths.length)
      tension.visible = layer !== 'body'
    },
    reset() {
      grabbed = undefined
      this.cursor = ''
      this.strength = 0
      for (const vector of [...offsets, ...velocities, motion]) vector.set(0, 0)
      shape(0)
    },
    update({ input, dt }) {
      const match = input.active && !input.pressed ? hit(input.wall.x, input.wall.y, .17) : undefined
      this.cursor = grabbed && input.pressed ? 'active' : match ? 'ready' : ''
      const old = this.strength
      motion.set(0, 0)
      let max = 0
      offsets.forEach((offset, index) => {
        target.set(0, 0)
        const primary = index === grabbed?.stroke
        if (input.pressed && grabbed) {
          target.set(input.wall.x - origin.x, input.wall.y - origin.y).clampLength(0, 1.02)
            .multiplyScalar(primary ? 1 : .49)
        }
        const speed = velocities[index]
        const spring = primary ? 110 : 47
        speed.addScaledVector(target.sub(offset), spring * dt).multiplyScalar(Math.exp(-8 * dt))
        offset.addScaledVector(speed, dt)
        max = Math.max(max, offset.length(), speed.length() * .024)
        if (primary) motion.copy(offset)
      })
      this.strength = max > .002 ? Math.min(1, max) : 0
      if (!this.strength && !old) return false
      if (!this.strength) this.reset()
      shape(this.strength)
      return true
    },
  }
}

export function traceStudy(glyph: GlyphAsset, model: Object3D | null): Study {
  const exposures = new Exposures()
  const clock = { value: 0 }
  let direction = 0
  const image = projection(glyph, { clock, exposures: { value: exposures.samples } }, `
    uniform float clock;
    uniform vec4 exposures[${exposureLimit}];
    void main() {
      // Two exposures carry alternate bands of the original letterform.
      float band = sin(point.y * 13. + point.x * 3. + sin(point.x * 2.) * .42);
      float slit = smoothstep(-.80, .85, band);
      float fresh = softStencil(point + vec2(-.025, .015), .025) * (.25 + .75 * slit);
      float old = softStencil(point + vec2(.155, -.045), .074) * (.32 + .68 * (1. - slit));
      float ghost = softStencil(point + vec2(.38, -.11), .105) * .22;
      float light = 0.;
      for (int i = 0; i < ${exposureLimit}; ++i) {
        vec4 shot = exposures[i];
        float age = clock - shot.w;
        if (age >= ${exposureLifetime}) continue;
        vec2 dir = vec2(cos(shot.z), sin(shot.z));
        vec2 local = point - shot.xy;
        float exposure = 1. - age / ${exposureLifetime};
        float radius = .71 + age * .16;
        if (dot(local, local) > radius * radius * 6.) continue;
        vec2 shifted = point - dir * (.11 + age * .11);
        float mark = softStencil(shifted, .035 + age * .028);
        light += exp(-dot(local, local) / (radius * radius)) * mark * exposure * exposure * .84;
      }
      float base = max(fresh * .63, old * .52) + ghost;
      gl_FragColor = vec4(vec3(.93), min(.96, base + light * (1. - base)));
    }
  `)
  return {
    ...projectedStudy(glyph, model, image), strength: 0,
    tap(x, y, time) { exposures.record(x, y, direction, time, true) },
    reset() { exposures.reset(); this.strength = direction = 0 },
    update({ input, time }) {
      if (input.moved && input.active && input.velocity.lengthSq() > .12 && nearestStroke(glyph, input.wall.x, input.wall.y, .65)) {
        direction = Math.atan2(input.velocity.y, input.velocity.x)
        exposures.record(input.wall.x, input.wall.y, direction, time, false)
      }
      const previous = this.strength
      this.strength = exposures.strength(time)
      clock.value = time
      return previous > 0 || this.strength > 0
    },
  }
}
