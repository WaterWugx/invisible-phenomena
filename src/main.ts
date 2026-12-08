import '@fontsource/ibm-plex-mono/latin-400.css'
import './style.css'
import { Stage } from './stage'
import { PointerInput } from './input'
import { ShadowForm } from './shadow-form'
import { InvisibleForce } from './invisible-force'
import { BeyondShadow } from './beyond-shadow'
import { defaultParameters, tuning, type Parameters } from './parameters'
import { wind } from './assets/wind'
import { loadAssets } from './assets/import'

const titles = {
  a: { english: 'SHADOW FORM', title: '以影成字', hints: [['移动', '偏移灯位'], ['滚轮', '改变灯距'], ['双击', '恢复基准']] },
  b: { english: 'INVISIBLE FORCE', title: '无形之力', hints: [['掠过笔画', '制造气流'], ['快速扫动', '加强风力']] },
  c: { english: 'BEYOND SHADOW', title: '形影异动', hints: [['靠近暗影', '感应'], ['按住拖动', '牵引暗影'], ['快速拖动', '留下残影']] },
}
type Experiment = keyof typeof titles

const viewport = document.querySelector<HTMLElement>('#viewport')!
const title = document.querySelector<HTMLElement>('#experiment-title')!
const english = document.querySelector<HTMLElement>('#experiment-english')!
const status = document.querySelector<HTMLElement>('#stage-status')!
const notice = document.querySelector<HTMLElement>('#notice')!
const hints = document.querySelector<HTMLElement>('#hints')!
const debug = document.querySelector<HTMLElement>('#debug')!
const debugFields = document.querySelector<HTMLElement>('#debug-fields')!
const resetButton = document.querySelector<HTMLButtonElement>('#reset')!
const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-experiment]')]

async function launch() {
  const params = new URLSearchParams(location.search)
  const { glyph, model, failures } = await loadAssets({
    svg: params.get('svg') || undefined,
    model: params.get('model') || undefined,
  }, wind)
  const stage = new Stage(viewport)
  const canvas = stage.renderer.domElement
  const input = new PointerInput(canvas, stage.camera)
  const experiments = { a: new ShadowForm(stage, glyph), b: new InvisibleForce(stage, glyph), c: new BeyondShadow(stage, glyph, model) }
  const parameters = { a: defaultParameters(), b: defaultParameters(), c: defaultParameters() }
  let active: Experiment = 'a'
  let needsRender = true
  let contextLost = false
  if (failures.length) {
    notice.textContent = failures.join(' ')
    notice.classList.add('notice-assets')
    notice.hidden = false
  }

  for (const experiment of Object.values(experiments)) stage.scene.add(experiment.group)

  function debugControls() {
    const keys = Object.keys(tuning) as (keyof Parameters)[]
    debugFields.replaceChildren(...keys.map(key => {
      const field = tuning[key]
      const label = document.createElement('label')
      const text = document.createElement('span')
      const output = document.createElement('output')
      const slider = document.createElement('input')
      text.textContent = field.label
      slider.type = 'range'
      slider.setAttribute('aria-label', field.label)
      slider.min = String(field.min)
      slider.max = String(field.max)
      slider.step = '.01'
      slider.value = String(parameters[active][key])
      output.value = Number(slider.value).toFixed(2)
      slider.addEventListener('input', () => {
        parameters[active][key] = Number(slider.value)
        output.value = Number(slider.value).toFixed(2)
        needsRender = true
      })
      label.append(text, output, slider)
      return label
    }))
  }

  function reset() {
    input.reset()
    experiments[active].reset()
    needsRender = true
  }

  function select(id: Experiment) {
    active = id
    stage.lighting.setMode(id)
    document.querySelector('.gallery')?.setAttribute('data-mode', id)
    canvas.removeAttribute('data-grab')
    for (const [key, experiment] of Object.entries(experiments)) experiment.group.visible = key === id
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.experiment === id))
    stage.setInk(null)
    title.textContent = titles[id].title
    english.textContent = titles[id].english
    hints.replaceChildren(...titles[id].hints.map(([gesture, behavior]) => {
      const span = document.createElement('span')
      const label = document.createElement('b')
      span.className = 'hint'
      label.textContent = gesture
      span.append(label, behavior)
      return span
    }))
    debugControls()
    reset()
  }

  buttons.forEach(button => button.addEventListener('click', () => select(button.dataset.experiment as Experiment)))
  resetButton.addEventListener('click', reset)
  canvas.addEventListener('dblclick', () => { if (active === 'a') reset() })
  canvas.addEventListener('wheel', event => {
    if (active !== 'a') return
    event.preventDefault()
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1
    experiments.a.zoom(event.deltaY * units)
  }, { passive: false })
  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
    const key = event.key.toLowerCase()
    if (key === 'd') debug.hidden = !debug.hidden
    if (key === 'escape') debug.hidden = true
    if (key === 'r') reset()
    if (key === '1' || key === '2' || key === '3') select((['a', 'b', 'c'] as const)[Number(key) - 1])
  })
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    contextLost = true
    notice.textContent = 'WebGL 上下文中断，正在等待浏览器恢复。'
    notice.hidden = false
  })
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false
    notice.hidden = true
    reset()
  })
  select('a')

  let last = performance.now()
  stage.renderer.setAnimationLoop(time => {
    const dt = Math.min(Math.max((time - last) / 1000, 0), .05)
    last = time
    if (contextLost) return
    const experiment = experiments[active]
    const changed = experiment.update(dt, input, parameters[active])
    if (status.textContent !== experiment.status) status.textContent = experiment.status
    if (changed || needsRender || stage.resized) stage.render(changed || needsRender)
    stage.resized = needsRender = false
    input.finishFrame(dt)
  })
}

void launch().catch(error => {
  console.error(error)
  notice.textContent = '三维画布启动失败。请在支持 WebGL 2 且已启用图形加速的浏览器中重新加载。'
  notice.hidden = false
})
