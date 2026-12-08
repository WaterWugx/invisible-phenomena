import { Camera, MathUtils, Plane, Raycaster, Vector2, Vector3 } from 'three'

export class PointerInput {
  readonly ndc = new Vector2()
  readonly wall = new Vector3()
  readonly velocity = new Vector2()
  readonly previous = new Vector3()
  active = false
  moved = false
  pressed = false
  private lastMovement = 0
  private readonly ray = new Raycaster()
  private readonly plane = new Plane(new Vector3(0, 0, 1), 0)
  private id: number | null = null

  constructor(private canvas: HTMLCanvasElement, private camera: Camera) {
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return
      this.move(event)
      this.pressed = true
      this.id = event.pointerId
      canvas.setPointerCapture(event.pointerId)
    })
    const release = () => {
      this.id = null
      this.pressed = false
    }
    canvas.addEventListener('pointerup', event => {
      if (this.id !== event.pointerId) return
      release()
      if (event.pointerType !== 'mouse') this.active = false
    })
    canvas.addEventListener('pointercancel', () => { release(); this.active = false })
    canvas.addEventListener('lostpointercapture', release)
    canvas.addEventListener('pointerleave', () => {
      if (!this.pressed) this.active = false
    })
    window.addEventListener('blur', () => this.reset())
  }

  private move = (event: PointerEvent) => {
    if (!event.isPrimary) return
    const rect = this.canvas.getBoundingClientRect()
    this.ndc.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2)
    this.previous.copy(this.wall)
    this.ray.setFromCamera(this.ndc, this.camera)
    this.ray.ray.intersectPlane(this.plane, this.wall)

    if (this.active) {
      const elapsed = MathUtils.clamp((event.timeStamp - this.lastMovement) / 1000, .006, .08)
      this.velocity.set(this.wall.x - this.previous.x, this.wall.y - this.previous.y)
        .multiplyScalar(1 / elapsed).clampLength(0, 60)
    } else {
      this.previous.copy(this.wall)
      this.velocity.set(0, 0)
    }
    this.lastMovement = event.timeStamp
    this.active = true
    this.moved = true
  }

  finishFrame(dt: number) {
    this.velocity.multiplyScalar(Math.exp(-dt * (this.active ? 13 : 25)))
    this.previous.copy(this.wall)
    this.moved = false
  }

  reset() {
    if (this.id !== null && this.canvas.hasPointerCapture(this.id)) this.canvas.releasePointerCapture(this.id)
    this.id = null
    this.active = this.moved = this.pressed = false
    this.velocity.set(0, 0)
  }
}
