import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, OrthographicCamera,
  Scene, ShaderMaterial, WebGLRenderTarget, WebGLRenderer,
} from 'three'
import type { StrokeSample } from './glyph'
import { maskHeight, maskWidth } from './projection-receiver'

class InkLayer {
  readonly positions: BufferAttribute
  readonly material = new ShaderMaterial({
    uniforms: { opacity: { value: .98 }, feather: { value: .30 } },
    vertexShader: `
      attribute float edge;
      varying float across;
      void main() {
        across = edge;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float opacity;
      uniform float feather;
      varying float across;
      void main() {
        gl_FragColor = vec4(1.0, 0.0, 0.0, opacity * (1.0 - smoothstep(1.0 - feather, 1.0, abs(across))));
      }
    `,
    side: DoubleSide, transparent: true, depthTest: false, depthWrite: false,
  })
  readonly mesh: Mesh
  age = Infinity
  weight = 0

  constructor(index: number[], edge: number[], order: number) {
    this.positions = new BufferAttribute(new Float32Array(edge.length * 3), 3).setUsage(DynamicDrawUsage)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', this.positions)
    geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1))
    geometry.setIndex(index)
    this.mesh = new Mesh(geometry, this.material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
  }
}

export class DigitalProjection {
  readonly target = new WebGLRenderTarget(768, 512, { depthBuffer: false })
  readonly samples: StrokeSample[]
  readonly main: InkLayer
  private readonly scene = new Scene()
  private readonly camera = new OrthographicCamera(-maskWidth / 2, maskWidth / 2, maskHeight / 2, -maskHeight / 2, .1, 4)
  private readonly echoes: InkLayer[]
  private readonly clear = new Color()
  private traceIndex = 0
  private traceOrder = 1
  private sinceTrace = 0

  constructor(paths: StrokeSample[][]) {
    this.samples = paths.flat()
    const index: number[] = []
    const edge: number[] = []
    let start = 0
    for (const stroke of paths) {
      for (let i = 0; i < stroke.length; i++) {
        edge.push(-1, 1)
        if (i === stroke.length - 1) break
        const j = (start + i) * 2
        index.push(j, j + 1, j + 2, j + 1, j + 3, j + 2)
      }
      start += stroke.length
    }
    this.main = new InkLayer(index, edge, 100000)
    this.echoes = Array.from({ length: 15 }, () => new InkLayer(index, edge, 0))
    this.camera.position.z = 2
    this.scene.add(this.main.mesh, ...this.echoes.map(layer => layer.mesh))
    this.reset()
  }

  reset() {
    for (const layer of this.echoes) {
      layer.age = Infinity
      layer.mesh.visible = false
    }
    this.traceIndex = this.sinceTrace = 0
    this.traceOrder = 1
  }

  remember(dt: number, speed: number, damping: number) {
    this.sinceTrace += dt
    if (speed > .055 && this.sinceTrace > .062) {
      const echo = this.echoes[this.traceIndex]
      echo.positions.array.set(this.main.positions.array)
      echo.positions.needsUpdate = true
      echo.age = 0
      echo.weight = Math.min(.48, .22 + speed * .28)
      echo.mesh.renderOrder = this.traceOrder
      this.traceIndex = (this.traceIndex + 1) % this.echoes.length
      this.traceOrder = this.traceOrder % 90000 + 1
      this.sinceTrace = 0
    }
    let changed = false
    for (const echo of this.echoes) {
      if (!Number.isFinite(echo.age)) continue
      echo.age += dt
      const opacity = echo.weight * Math.exp(-echo.age * 1.8 * damping)
      echo.mesh.visible = opacity > .013
      echo.material.uniforms.opacity.value = opacity
      echo.material.uniforms.feather.value = Math.min(.91, .36 + echo.age * .34)
      if (!echo.mesh.visible) echo.age = Infinity
      changed = true
    }
    return changed
  }

  render(renderer: WebGLRenderer) {
    this.main.positions.needsUpdate = true
    renderer.getClearColor(this.clear)
    const current = renderer.getRenderTarget()
    const alpha = renderer.getClearAlpha()
    renderer.setRenderTarget(this.target)
    renderer.setClearColor(0x000000, 1)
    renderer.render(this.scene, this.camera)
    renderer.setRenderTarget(current)
    renderer.setClearColor(this.clear, alpha)
  }
}
