import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshStandardMaterial, Vector3 } from 'three'

import { glyphSegments as segments, type StrokeSample } from './glyph'
const crossSegments = 8
const faceVertices = crossSegments + 1
const ringSize = faceVertices * 2

type RibbonPoint = (sample: StrokeSample, index: number, side: number, face: number, vertex: Vector3) => void

const indices = new Uint16Array(segments * ringSize * 6 + crossSegments * 12)
let offset = 0
for (let i = 0; i < segments; i++) {
  for (let j = 0; j < ringSize; j++) {
    const a = i * ringSize + j
    const b = i * ringSize + (j + 1) % ringSize
    indices.set([a, a + ringSize, b, b, a + ringSize, b + ringSize], offset)
    offset += 6
  }
}
for (let j = 0; j < crossSegments; j++) {
  const far = segments * ringSize
  const back = ringSize - 1 - j
  indices.set([j, j + 1, back, j + 1, back - 1, back,
    far + j, far + back, far + j + 1, far + j + 1, far + back, far + back - 1], offset)
  offset += 12
}

export function paperMaterial() {
  const material = new MeshStandardMaterial({ color: 0xe5e5e5, roughness: .95, metalness: 0 })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 paperPoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\npaperPoint = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 paperPoint;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 fiber = floor(paperPoint * vec3(370.0, 520.0, 420.0));
        float grain = fract(sin(dot(fiber, vec3(13.4, 78.2, 36.1))) * 17203.1);
        diffuseColor.rgb *= 0.965 + 0.062 * grain + 0.009 * sin(dot(paperPoint.xy, vec2(82.1, 275.4)));
      `)
  }
  return material
}

export class Ribbon {
  readonly geometry = new BufferGeometry()
  readonly mesh: Mesh
  private readonly positions = new BufferAttribute(new Float32Array((segments + 1) * ringSize * 3), 3)
  private readonly vertex = new Vector3()

  constructor(readonly samples: StrokeSample[], material: MeshStandardMaterial) {
    this.geometry.setAttribute('position', this.positions.setUsage(DynamicDrawUsage))
    this.geometry.setIndex(new BufferAttribute(indices, 1))
    this.mesh = new Mesh(this.geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
  }

  shape(point: RibbonPoint) {
    this.samples.forEach((sample, index) => {
      for (let j = 0; j < ringSize; j++) {
        const front = j < faceVertices
        const side = (front ? j : ringSize - 1 - j) / crossSegments * 2 - 1
        point(sample, index, side, front ? 1 : -1, this.vertex)
        this.positions.setXYZ(index * ringSize + j, this.vertex.x, this.vertex.y, this.vertex.z)
      }
    })
    this.positions.needsUpdate = true
    this.geometry.computeVertexNormals()
  }
}

// Gentle cupping gives the paper a highlight across its width.
export function sculptedPoint(s: StrokeSample, side: number, face: number, depth: number, roll: number, out: Vector3) {
  const w = s.width * .56 * side
  const cup = (1 - side * side) * s.width * .125
  const lateral = w * Math.cos(roll) - cup * Math.sin(roll)
  out.set(
    s.x + s.nx * lateral,
    s.y + s.ny * lateral,
    depth + w * Math.sin(roll) + cup * Math.cos(roll) + face * .0075,
  )
}
