import { OrthographicCamera, PCFShadowMap, Scene, WebGLRenderer } from 'three'
import { Lighting } from './lighting'

export type Layer = 'all' | 'body' | 'light'

export class Stage {
  readonly scene = new Scene()
  readonly camera = new OrthographicCamera(-6, 6, 3.5, -3.5, .1, 40)
  readonly renderer = new WebGLRenderer({ antialias: true, alpha: false })
  readonly canvas = this.renderer.domElement
  readonly lighting: Lighting
  dirty = true

  constructor(host: HTMLElement) {
    this.camera.position.z = 13
    this.camera.updateMatrixWorld()
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    const coarse = matchMedia('(pointer: coarse)').matches
    this.lighting = new Lighting(coarse ? 1024 : 2048)
    const { wall, key, fill, rim } = this.lighting
    this.scene.add(wall, key, key.target, fill, rim)
    host.append(this.canvas)

    const resize = () => {
      const { clientWidth: width, clientHeight: height } = host
      if (!width || !height) return
      const aspect = width / height
      const halfHeight = Math.max(3.23, 3.15 / aspect)
      this.camera.left = -halfHeight * aspect
      this.camera.right = halfHeight * aspect
      this.camera.top = halfHeight
      this.camera.bottom = -halfHeight
      this.camera.updateProjectionMatrix()
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.55, Math.sqrt(1650000 / (width * height))))
      this.renderer.setSize(width, height, false)
      this.dirty = true
    }
    new ResizeObserver(resize).observe(host)
    resize()
  }

  render() {
    this.renderer.render(this.scene, this.camera)
    this.dirty = false
  }
}
