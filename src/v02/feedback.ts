const meter = document.querySelector<HTMLMeterElement>('#metric')!
const output = document.querySelector<HTMLOutputElement>('#metric-value')!

export function showStrength(strength: number) {
  const value = Math.round(strength * 100)
  if (meter.value === value) return
  meter.value = value
  output.value = `${String(value).padStart(2, '0')}%`
}
