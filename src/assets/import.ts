import { Box2, Box3, Group, Mesh, type Object3D, Vector2, Vector3 } from 'three'
import { sampleControls, strokeResponse, type GlyphAsset } from '../glyph'

export interface AssetOptions {
  svg?: string
  model?: string
}

function localURL(path: string) {
  const url = new URL(path, location.href)
  if (url.origin !== location.origin) throw new Error('请使用放在本项目中的本地资产。')
  return url.href
}

async function svgGlyph(path: string, base: GlyphAsset): Promise<GlyphAsset> {
  const { SVGLoader } = await import('three/addons/loaders/SVGLoader.js')
  const svg = await new SVGLoader().loadAsync(localURL(path))
  const curves = svg.paths.flatMap(shape => shape.subPaths.filter(path => !path.autoClose && path.getLength() > .001)
    .map(path => ({
      points: path.getSpacedPoints(48),
      width: Number(shape.userData?.style?.strokeWidth ?? 0),
    })))
  if (!curves.length) throw new Error('SVG 里未找到开放的笔画中心路径。')
  const bounds = new Box2().setFromPoints(curves.flatMap(c => c.points))
  const size = bounds.getSize(new Vector2())
  const center = bounds.getCenter(new Vector2())
  const scale = 4.65 / Math.max(size.x, size.y)
  const paths = curves.map(({ points, width }) => sampleControls(points.map((point, i) => {
    const taper = .19 + .81 * Math.sin(Math.PI * i / (points.length - 1)) ** .43
    const brushWidth = width > 1 ? Math.min(.7, width * scale) : .39
    return [(point.x - center.x) * scale, (center.y - point.y) * scale, brushWidth * taper]
  })))
  return { ...base, paths, responses: paths.map((_, i) => strokeResponse(i)) }
}

async function sculpture(path: string) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const gltf = await new GLTFLoader().loadAsync(localURL(path))
  const bounds = new Box3().setFromObject(gltf.scene)
  const center = bounds.getCenter(new Vector3())
  const size = bounds.getSize(new Vector3())
  const span = Math.max(size.x, size.y, size.z)
  if (!Number.isFinite(span) || span <= .0001) throw new Error('GLB/GLTF 中未找到有体积的网格。')
  const model = new Group()
  const scale = 3.55 / span
  gltf.scene.position.sub(center)
  model.add(gltf.scene)
  model.scale.setScalar(scale)
  model.position.z = size.z * scale * .5 + .34
  model.traverse(node => {
    if (node instanceof Mesh) node.castShadow = node.receiveShadow = true
  })
  return model
}

export async function loadAssets(options: AssetOptions, fallback: GlyphAsset) {
  const [glyph, model] = await Promise.allSettled([
    options.svg ? svgGlyph(options.svg, fallback) : Promise.resolve(fallback),
    options.model ? sculpture(options.model) : Promise.resolve(null),
  ])
  return {
    glyph: glyph.status === 'fulfilled' ? glyph.value : fallback,
    model: model.status === 'fulfilled' ? model.value : null as Object3D | null,
    failures: [
      glyph.status === 'rejected' ? 'SVG 加载失败，正在使用临时笔画。' : '',
      model.status === 'rejected' ? 'GLB/GLTF 加载失败，正在使用程序曲面。' : '',
    ].filter(Boolean),
  }
}
