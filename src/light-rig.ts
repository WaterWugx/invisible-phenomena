import {
  AmbientLight, BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide, Mesh, ShaderMaterial,
  SpotLight, Vector3,
} from 'three'

export const referenceLight = new Vector3(-7.9, 4.85, 8.5)
export const fixedLight = new Vector3(-4.6, 4.7, 7.9)

export class LightRig {
  readonly spot = new SpotLight(0xffffff, 390, 0, .7, .88, 2)
  readonly fill = new DirectionalLight(0xffffff, .24)
  readonly edge = new DirectionalLight(0xffffff, .43)
  readonly ambient = new AmbientLight(0xffffff, .23)
  readonly veil: Mesh<BufferGeometry, ShaderMaterial>
  private readonly vertices = new BufferAttribute(new Float32Array(6 * 3 * 3), 3)
  private mode = 'a'

  constructor(shadowSize: number) {
    this.spot.position.copy(referenceLight)
    this.spot.target.position.set(1.3, -.3, 0)
    this.spot.castShadow = true
    this.spot.shadow.mapSize.setScalar(shadowSize)
    this.spot.shadow.camera.near = 1
    this.spot.shadow.camera.far = 29
    this.spot.shadow.bias = -.0001
    this.spot.shadow.normalBias = .014
    this.fill.position.set(4.2, 3, 1.4)
    this.edge.position.set(-7.8, -1.2, .9)

    const geometry = new BufferGeometry()
    geometry.setAttribute('position', this.vertices)
    const shape: number[] = []
    for (let i = 0; i < 6; i++) shape.push(0, 0, .5, -1, 1, i, 1, 1, i)
    geometry.setAttribute('veilShape', new BufferAttribute(new Float32Array(shape), 3))
    this.veil = new Mesh(geometry, new ShaderMaterial({
      uniforms: { intensity: { value: 1 } },
      vertexShader: `
        attribute vec3 veilShape;
        varying vec3 shape;
        void main() {
          shape = veilShape;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 shape;
        uniform float intensity;
        void main() {
          float across = abs(shape.x) / max(0.001, shape.y);
          float edgeFade = 1.0 - smoothstep(0.44, 1.0, across);
          float tail = smoothstep(0.12, 0.46, shape.y) * (1.0 - smoothstep(0.58, 1.0, shape.y));
          gl_FragColor = vec4(vec3(0.75), edgeFade * tail * intensity);
        }
      `,
      transparent: true, side: DoubleSide, depthWrite: false,
    }))
    this.veil.frustumCulled = false
  }

  setMode(mode: string) {
    this.mode = mode
  }

  shape(brightness: number, softness: number, distanceRatio: number) {
    this.spot.intensity = (this.mode === 'a' ? 470 : 340) * brightness * distanceRatio ** 2
    this.spot.shadow.radius = softness * (this.mode === 'b' ? 4.8 : 2.9)
    this.veil.material.uniforms.intensity.value = Math.min(.18, brightness * (this.mode === 'a' ? .105 : .08))

    // Sheets occupy world space and are depth tested by the sculpture.
    const isOptical = this.mode === 'a'
    const sourceX = isOptical ? this.spot.position.x * .46 : -2.65
    const sourceY = isOptical ? this.spot.position.y + .9 : 6.2
    const sourceZ = isOptical ? this.spot.position.z * .61 : 3.7
    const beamX = this.spot.target.position.x + (isOptical ? this.spot.position.x - referenceLight.x : 0) * .22
    const beamY = this.spot.target.position.y - 2.7
    for (let i = 0; i < 6; i++) {
      const lateral = (i - 2.5) * .97
      const apex = i * 3
      const width = i === 1 || i === 4 ? .33 : .67
      this.vertices.setXYZ(apex, sourceX, sourceY, sourceZ)
      this.vertices.setXYZ(apex + 1, beamX + lateral - width, beamY + lateral * .26, .04)
      this.vertices.setXYZ(apex + 2, beamX + lateral + width, beamY + lateral * .26 + .34, .04)
    }
    this.vertices.needsUpdate = true
  }
}
