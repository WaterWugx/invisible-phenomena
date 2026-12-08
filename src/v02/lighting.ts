import { AmbientLight, DirectionalLight, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three'
import type { ExperimentId } from './assets'

export const keyPosition = new Vector3(-5.4, 6.1, 9)
const settings: Record<ExperimentId, [wall: number, key: number, shadow: number]> = {
  wind: [.33, 2.25, 1],
  sound: [.035, .82, .3],
  force: [.20, 2.8, .85],
  trace: [.15, 1.65, .5],
}

export class Lighting {
  readonly key = new DirectionalLight(0xffffff, 2.25)
  readonly fill = new AmbientLight(0xffffff, .46)
  readonly rim = new DirectionalLight(0xffffff, .55)
  readonly paper = new MeshStandardMaterial({ color: 0x929292, roughness: 1 })
  readonly wall = new Mesh(new PlaneGeometry(80, 60), this.paper)
  private readonly shade = { value: .33 }

  constructor(shadowSize: number) {
    this.key.position.copy(keyPosition)
    this.key.castShadow = true
    this.key.shadow.mapSize.setScalar(shadowSize)
    Object.assign(this.key.shadow.camera, { left: -5.6, right: 5.6, top: 5.6, bottom: -5.6, near: 1, far: 26 })
    this.key.shadow.normalBias = .014
    this.key.shadow.bias = -.00016
    this.key.shadow.radius = 2.7
    this.rim.position.set(5, -2, 4)
    this.wall.receiveShadow = true
    this.paper.onBeforeCompile = shader => {
      shader.uniforms.wash = this.shade
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 wallPoint;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nwallPoint = position.xy;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 wallPoint; uniform float wash;')
        .replace('#include <opaque_fragment>', `
          vec2 p = wallPoint - vec2(-1.7, 1.3);
          float pool = exp(-dot(p / vec2(5.0, 3.6), p / vec2(5.0, 3.6)) * 0.74);
          float beamDistance = (wallPoint.y - wallPoint.x * 0.38 - 0.15) * .50;
          float washEdge = exp(-beamDistance * beamDistance);
          float grain = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          outgoingLight *= (0.15 + pool * 0.74 + washEdge * 0.10) * wash * 2.5;
          outgoingLight += (grain * .032 * wash + 0.010) * vec3(1.0);
          #include <opaque_fragment>
        `)
    }
  }

  select(id: ExperimentId) {
    const [wash, intensity, shadow] = settings[id]
    this.shade.value = wash
    this.key.intensity = intensity
    this.key.shadow.intensity = shadow
    this.key.shadow.radius = id === 'force' ? 3.1 : 2.7
    this.rim.intensity = id === 'force' ? 1.45 : .55
  }
}
