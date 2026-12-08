import { Mesh, MeshStandardMaterial, PlaneGeometry, Texture } from 'three'

export const maskWidth = 12
export const maskHeight = 8

export class ProjectionReceiver {
  readonly mesh: Mesh<PlaneGeometry, MeshStandardMaterial>
  private readonly ink = {
    map: { value: null as Texture | null },
    active: { value: 0 },
    blur: { value: .08 },
  }

  constructor() {
    const wallMaterial = new MeshStandardMaterial({ color: 0x929292, roughness: 1 })
    wallMaterial.onBeforeCompile = shader => {
      shader.uniforms.uInk = this.ink.map
      shader.uniforms.uInkActive = this.ink.active
      shader.uniforms.uInkBlur = this.ink.blur
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 wallPoint;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nwallPoint = position.xy;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 wallPoint;
          uniform sampler2D uInk;
          uniform float uInkActive;
          uniform float uInkBlur;
          float inkAt(vec2 p) { return texture2D(uInk, p).r; }
        `)
        .replace('#include <opaque_fragment>', `
          vec2 grainCell = floor(wallPoint * 245.0);
          float grain = fract(sin(dot(grainCell, vec2(127.1, 311.7))) * 43758.5453) - 0.5;
          vec2 vignettePoint = (wallPoint - vec2(0.12, 0.62)) / vec2(7.8, 5.6);
          float vignette = 1.0 - 0.89 * smoothstep(0.09, 1.29, length(vignettePoint));
          float sideFalloff = mix(0.25, 1.0, smoothstep(-5.9, -2.35, wallPoint.x));
          float floorFade = mix(0.37, 1.0, smoothstep(-3.85, -1.15, wallPoint.y));
          outgoingLight *= vignette * sideFalloff * floorFade * (1.0 + grain * 0.065);
          if (uInkActive > 0.5) {
            vec2 size = vec2(${maskWidth.toFixed(1)}, ${maskHeight.toFixed(1)});
            vec2 p = wallPoint / size + 0.5;
            vec2 d = vec2(uInkBlur) / size;
            float mask = 0.0;
            for (int j = -2; j <= 2; j++) {
              for (int i = -2; i <= 2; i++) {
                float weight = float((6 - i * i) * (6 - j * j)) / 400.0;
                mask += weight * inkAt(p + vec2(float(i), float(j)) * d);
              }
            }
            outgoingLight *= 1.0 - 0.93 * mask;
          }
          #include <opaque_fragment>
        `)
    }
    this.mesh = new Mesh(new PlaneGeometry(80, 60), wallMaterial)
    this.mesh.receiveShadow = true
  }

  setInk(texture: Texture | null) {
    this.ink.map.value = texture
    this.ink.active.value = texture ? 1 : 0
    this.mesh.receiveShadow = !texture
  }

  setSoftness(softness: number) {
    this.ink.blur.value = softness * .052
  }
}
