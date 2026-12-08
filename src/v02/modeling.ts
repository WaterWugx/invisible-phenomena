import { Group, Mesh, Vector2, type Object3D } from 'three'
import { paperMaterial, Ribbon } from '../ribbon'
import type { GlyphAsset, StrokeSample } from '../glyph'
import type { Layer } from './stage'

export function nearestStroke(glyph: GlyphAsset, x: number, y: number, radius: number) {
  let match: { stroke: number; sample: StrokeSample } | undefined
  let closest = radius
  glyph.paths.forEach((samples, stroke) => {
    // The spacing is about 1/20 of a world unit for the prototype assets.
    for (let i = 0; i < samples.length; i += 2) {
      const sample = samples[i]
      const distance = Math.hypot(x - sample.x, y - sample.y) - sample.width * .5
      if (distance >= closest) continue
      closest = distance
      match = { stroke, sample }
    }
  })
  return match
}

export class Relief {
  readonly body = new Group()
  readonly ribbons: Ribbon[]
  readonly material = paperMaterial()
  private readonly importedMaterial = paperMaterial()

  constructor(glyph: GlyphAsset, readonly model: Object3D | null) {
    this.ribbons = glyph.paths.map(path => new Ribbon(path, this.material))
    for (const ribbon of this.ribbons) this.body.add(ribbon.mesh)
    if (model) {
      this.body.add(model)
      model.traverse(node => {
        if (node instanceof Mesh) node.material = this.importedMaterial
      })
    }
  }

  show(layer: Layer, visibleStrokes: number, castImported = true) {
    const replacement = !!this.model
    this.material.colorWrite = this.material.depthWrite = layer !== 'light'
    this.ribbons.forEach((ribbon, i) => {
      ribbon.mesh.visible = !replacement || i >= visibleStrokes
      ribbon.mesh.castShadow = layer !== 'body'
    })
    this.importedMaterial.colorWrite = this.importedMaterial.depthWrite = layer !== 'light'
    this.model?.traverse(node => {
      if (node instanceof Mesh) node.castShadow = layer !== 'body' && castImported
    })
  }

  tilt(displacement: Vector2, sensitivity: number) {
    if (!this.model) return
    this.model.rotation.x = -displacement.y * sensitivity
    this.model.rotation.y = displacement.x * sensitivity
    this.model.position.x = displacement.x * sensitivity
    this.model.position.y = displacement.y * sensitivity
  }
}
