import {
  MathUtils, NeutralToneMapping,
  PCFShadowMap, PerspectiveCamera, Scene, Texture, Vector3, WebGLRenderer,
} from 'three'
import { LightRig } from './light-rig'
import { ProjectionReceiver } from './projection-receiver'
export { referenceLight, fixedLight } from './light-rig'


export class Stage {
  resized = true
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(30, 1, .1, 60)
  readonly lighting: LightRig
  get light() { return this.lighting.spot }
  readonly allowIdle = !matchMedia('(prefers-reduced-motion: reduce)').matches
  readonly receiver = new ProjectionReceiver()
  private readonly lookAt = new Vector3(-.81, .36, 0)
  private readonly resizeObserver: ResizeObserver

  constructor(readonly host: HTMLElement) {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2', { antialias: true, alpha: false })
    if (!context) throw new Error('WebGL 2 unavailable')
    this.renderer = new WebGLRenderer({ canvas, context, antialias: true })
    this.renderer.setClearColor(0x0d0d0d)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.toneMapping = NeutralToneMapping
    this.renderer.toneMappingExposure = 1.08
    host.append(canvas)
    canvas.setAttribute('aria-label', '汉字风的实时三维光影画布')

    const coarse = matchMedia('(pointer: coarse)').matches
    const low = coarse || (navigator.hardwareConcurrency || 8) <= 4
    const shadowLimit = this.renderer.capabilities.maxTextureSize
    this.lighting = new LightRig(Math.min(low ? 1024 : 2048, shadowLimit))

    const rig = this.lighting
    this.scene.add(this.receiver.mesh, this.light, this.light.target, rig.fill, rig.edge, rig.ambient, rig.veil)

    const resize = () => {
      const { clientWidth: width, clientHeight: height } = host
      if (!width || !height) return
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, low ? 1.2 : 1.6, Math.sqrt(2400000 / (width * height))))
      this.renderer.setSize(width, height, false)
      this.camera.aspect = width / height
      this.camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(15.5)) * Math.max(1, 1.48 / this.camera.aspect)))
      const centered = this.camera.aspect < 1.15
      this.camera.position.set(centered ? .60 : -.23, .67, 12.9)
      this.camera.lookAt(centered ? .12 : this.lookAt.x, this.lookAt.y, 0)
      this.camera.updateProjectionMatrix()
      this.camera.updateMatrixWorld()
      this.resized = true
    }
    this.resizeObserver = new ResizeObserver(resize)
    this.resizeObserver.observe(host)
    resize()
  }

  setInk(texture: Texture | null) {
    this.receiver.setInk(texture)
  }

  configure(brightness: number, softness: number, distanceRatio: number) {
    this.lighting.shape(brightness, softness, distanceRatio)
    this.receiver.setSoftness(softness)
  }

  render(updateShadows: boolean) {
    this.renderer.shadowMap.needsUpdate ||= updateShadows
    this.renderer.render(this.scene, this.camera)
  }
}
