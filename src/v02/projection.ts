import {
  CanvasTexture, Mesh, PlaneGeometry, ShaderMaterial, type IUniform,
} from 'three'
import type { GlyphAsset } from '../glyph'

const fieldSize = 8

function strokeMask(glyph: GlyphAsset) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 768
  const context = canvas.getContext('2d')!
  context.fillStyle = '#000'
  context.fillRect(0, 0, canvas.width, canvas.height)
  const scale = canvas.width / fieldSize
  context.translate(canvas.width / 2, canvas.height / 2)
  context.scale(scale, -scale)
  context.fillStyle = '#fff'
  for (const samples of glyph.paths) {
    context.beginPath()
    const edge = (sample: typeof samples[number], side: number) => {
      const width = sample.width * .55 * side
      context.lineTo(sample.x + sample.nx * width, sample.y + sample.ny * width)
    }
    samples.forEach(sample => edge(sample, 1))
    for (let i = samples.length - 1; i >= 0; i--) edge(samples[i], -1)
    context.closePath()
    context.fill()
  }

  // Pack three blur scales into one texture so soft edges stay smooth as the image moves.
  const mask = document.createElement('canvas')
  mask.width = mask.height = canvas.width
  const pack = mask.getContext('2d', { willReadFrequently: true })!
  const pixelCount = mask.width * mask.height * 4
  const encoded = pack.createImageData(mask.width, mask.height)
  const radii = [.012, .05, .155]
  radii.forEach((radius, channel) => {
    pack.filter = 'none'
    pack.fillStyle = '#000'
    pack.fillRect(0, 0, mask.width, mask.height)
    pack.filter = `blur(${radius * scale}px)`
    pack.drawImage(canvas, 0, 0)
    const data = pack.getImageData(0, 0, mask.width, mask.height).data
    for (let i = 0; i < pixelCount; i += 4) {
      encoded.data[i + channel] = data[i]
      encoded.data[i + 3] = 255
    }
  })
  pack.putImageData(encoded, 0, 0)
  return new CanvasTexture(mask)
}

export function projection(glyph: GlyphAsset, uniforms: Record<string, IUniform>, image: string) {
  const material = new ShaderMaterial({
    uniforms: { ...uniforms, ink: { value: strokeMask(glyph) } },
    vertexShader: `
      varying vec2 point;
      void main() {
        point = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 point;
      uniform sampler2D ink;
      float softStencil(vec2 p, float radius) {
        vec3 mask = texture2D(ink, p / ${fieldSize.toFixed(1)} + .5).rgb;
        return radius < .05
          ? mix(mask.r, mask.g, clamp((radius - .012) / .038, 0., 1.))
          : mix(mask.g, mask.b, clamp((radius - .05) / .105, 0., 1.));
      }
      ${image}
    `,
    transparent: true,
    depthWrite: false,
  })
  const mesh = new Mesh(new PlaneGeometry(50, 40), material)
  mesh.position.z = .025
  return mesh
}
