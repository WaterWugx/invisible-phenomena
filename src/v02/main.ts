import '@fontsource/ibm-plex-mono/latin-400.css'
import './style.css'
import { loadAssets } from '../assets/import'
import { PointerInput } from '../input'
import { captions, experimentIds, glyphs, type ExperimentId } from './assets'
import { showStrength } from './feedback'
import { forceStudy, soundStudy, traceStudy, windStudy, type Study } from './rules'
import { Stage, type Layer } from './stage'

const factories = { wind: windStudy, sound: soundStudy, force: forceStudy, trace: traceStudy }
const viewport = document.querySelector<HTMLElement>('#viewport')!
const stageLabel = document.querySelector<HTMLElement>('#stage-label')!
const panel = document.querySelector<HTMLElement>('#experiment')!
const notice = document.querySelector<HTMLElement>('#notice')!
const fields = {
  method: document.querySelector<HTMLElement>('#method')!,
  title: document.querySelector<HTMLElement>('#experiment-title')!,
  description: document.querySelector<HTMLElement>('#description')!,
  gesture: document.querySelector<HTMLElement>('#gesture')!,
  metric: document.querySelector<HTMLElement>('#metric-label')!,
}
const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-experiment]')]
const layers = [...document.querySelectorAll<HTMLButtonElement>('[data-layer]')]

function notify(message: string) {
  notice.textContent = message
  notice.hidden = !message
}

async function launch() {
  const params = new URLSearchParams(location.search)
  const requested = params.get('glyph')
  const initial = experimentIds.find(id => id === requested) ?? 'wind'
  const stage = new Stage(viewport)
  const { canvas } = stage
  const input = new PointerInput(canvas, stage.camera)
  const assets = await Promise.all(experimentIds.map(async id => {
    const svg = params.get(`${id}-svg`) || (id === initial ? params.get('svg') : null)
    const model = params.get(`${id}-model`) || (id === initial ? params.get('model') : null)
    return loadAssets({ svg: svg || undefined, model: model || undefined }, glyphs[id])
  }))
  const studies = new Map<ExperimentId, Study>()
  experimentIds.forEach((id, index) => {
    const { glyph, model } = assets[index]
    const study = factories[id](glyph, model)
    studies.set(id, study)
    stage.scene.add(study.group)
  })
  let active = initial
  let study = studies.get(active)!
  let layer: Layer = 'all'
  let contextLost = false

  function reset() {
    input.reset()
    study.reset()
    delete canvas.dataset.grab
    showStrength(0)
    stage.dirty = true
  }

  function setLayer(view: Layer) {
    layer = view
    study.layer(view)
    const index = experimentIds.indexOf(active)
    const projectionOnly = !assets[index].model && (active === 'sound' || active === 'trace')
    stageLabel.textContent = view === 'body' ? (projectionOnly ? '本实验由光影成字' : '实体层') : '投影面'
    for (const button of layers) button.setAttribute('aria-pressed', String(button.dataset.layer === view))
    stage.dirty = true
  }

  function select(id: ExperimentId) {
    active = id
    study = studies.get(id)!
    const caption = captions[id]
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) fields[key].textContent = caption[key]
    for (const [key, item] of studies) item.group.visible = key === id
    for (const tab of tabs) {
      const selected = tab.dataset.experiment === id
      tab.setAttribute('aria-selected', String(selected))
      tab.tabIndex = selected ? 0 : -1
    }
    panel.setAttribute('aria-labelledby', `tab-${id}`)
    canvas.setAttribute('aria-label', `「${caption.symbol}」实时光影画布。${caption.gesture}`)
    canvas.tabIndex = 0
    stage.lighting.select(id)
    setLayer('all')
    reset()
    if (!contextLost) notify(assets[experimentIds.indexOf(id)].failures.join(' '))
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(experimentIds[index]))
    tab.addEventListener('keydown', event => {
      const last = tabs.length - 1
      const destinations: Record<string, number> = {
        ArrowLeft: (index + last) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: last,
      }
      const next = destinations[event.key]
      if (next === undefined) return
      event.preventDefault()
      select(experimentIds[next])
      tabs[next].focus()
    })
  })
  layers.forEach(button => button.addEventListener('click', () => setLayer(button.dataset.layer as Layer)))
  document.querySelector('#reset')!.addEventListener('click', reset)
  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
    if (event.key.toLowerCase() === 'r') reset()
    const index = ['1', '2', '3', '4'].indexOf(event.key)
    if (index >= 0) select(experimentIds[index])
  })
  canvas.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) study.tap(input.wall.x, input.wall.y, performance.now() / 1000)
  })
  canvas.addEventListener('keydown', event => {
    if (event.key !== ' ' || (active !== 'sound' && active !== 'trace')) return
    event.preventDefault()
    if (!event.repeat) study.tap(0, 0, performance.now() / 1000)
  })
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    contextLost = true
    notify('画布暂时中断，正在等待浏览器恢复。')
  })
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false
    setLayer(layer)
    reset()
    notify(assets[experimentIds.indexOf(active)].failures.join(' '))
  })

  select(initial)
  let last = performance.now()
  stage.renderer.setAnimationLoop(now => {
    const dt = Math.min(Math.max((now - last) / 1000, 0), .05)
    last = now
    if (contextLost) return
    const changed = study.update({ input, dt, time: now / 1000 })
    showStrength(study.strength)
    if (study.cursor && canvas.dataset.grab !== study.cursor) canvas.dataset.grab = study.cursor
    if (!study.cursor && canvas.dataset.grab) delete canvas.dataset.grab
    if (changed || stage.dirty) stage.render()
    input.finishFrame(dt)
  })
}

void launch().catch(error => {
  console.error(error)
  notify('三维画布未能启动。请使用已启用 WebGL 2 的浏览器重新加载。')
})
