import { Vector2, Vector4 } from 'three'

export const exposureLimit = 16
export const exposureLifetime = 5.4

export class Exposures {
  readonly samples = Array.from({ length: exposureLimit }, () => new Vector4(0, 0, 0, -20))
  private next = 0
  private lastTime = -20
  private readonly lastPosition = new Vector2()

  record(x: number, y: number, angle: number, time: number, tap: boolean) {
    if (!tap && (time - this.lastTime < .065 || Math.hypot(x - this.lastPosition.x, y - this.lastPosition.y) < .14)) return
    this.samples[this.next].set(x, y, angle, time)
    this.next = (this.next + 1) % exposureLimit
    this.lastTime = time
    this.lastPosition.set(x, y)
  }

  strength(time: number) {
    let sum = 0
    for (const sample of this.samples) {
      const age = time - sample.w
      if (age < exposureLifetime) sum += (1 - age / exposureLifetime) ** 2
    }
    return Math.min(1, sum / 6)
  }

  reset() {
    for (const sample of this.samples) sample.w = -20
    this.next = 0
    this.lastTime = -20
  }
}
