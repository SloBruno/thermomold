import { useEffect, useRef, useState } from 'react'
import type { TelemetryStatus } from '../../../shared/types'
import { DEFAULT_REFERENCES, LowFlowMonitor, type FlowReferences, type FlowState } from '../lib/low-flow'

const KEY = 'thermomold.low-flow.references.v1'
const valid = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 1000
function load(): FlowReferences {
  try { const x = JSON.parse(localStorage.getItem(KEY) || 'null'); if (x && valid(x.one) && valid(x.two)) return {one:x.one,two:x.two} } catch { /* storage unavailable */ }
  return DEFAULT_REFERENCES
}
export default function LowFlowAlarm({telemetry, now}: {telemetry: TelemetryStatus | null; now: number}) {
  const [refs, setRefs] = useState(load)
  const [one, setOne] = useState(String(refs.one))
  const [two, setTwo] = useState(String(refs.two))
  const [message, setMessage] = useState('')
  const [state, setState] = useState<FlowState>('unknown')
  const monitor = useRef(new LowFlowMonitor(Date.now(), refs))
  useEffect(() => { setState(monitor.current.update(telemetry, Date.now())) }, [telemetry])
  useEffect(() => { setState(monitor.current.tick(now)) }, [now])
  function save() {
    const next = {one:Number(one), two:Number(two)}
    if (!valid(next.one) || !valid(next.two)) { setMessage('Informe valores maiores que zero e até 1000 L/min.'); return }
    setRefs(next); monitor.current = new LowFlowMonitor(Date.now(), next); setState('unknown')
    try { localStorage.setItem(KEY, JSON.stringify(next)); setMessage('Referências salvas neste navegador.') } catch { setMessage('Referências aplicadas nesta sessão; armazenamento indisponível.') }
  }
  const text: Record<FlowState,string> = {unknown:'Vazão: avaliação indisponível',off:'Bombas relatadas desligadas',stabilizing:'Vazão: estabilização após mudança de estado',monitoring:'Vazão: em acompanhamento',low:'Vazão baixa — possível entupimento'}
  return <section className="flow-alarm" aria-label="Alerta de vazão">
    <strong role={state === 'low' ? 'alert' : 'status'}>{text[state]}</strong>
    <p>Alerta meramente indicativo; referências estimadas e não validadas. Baseado nos estados relatados pelo ESP32, sem confirmação física.</p>
    <p>Limite: 70% da referência ({refs.one.toFixed(2)} L/min para uma bomba; {refs.two.toFixed(2)} L/min para duas). Após 10 s de estabilização, exige 10 s continuamente abaixo do limite com amostras válidas.</p>
    <details><summary>Ajustar referências</summary><div className="flow-settings"><label>Uma bomba (L/min) <input type="number" min="0.01" max="1000" step="0.01" value={one} onChange={e=>setOne(e.target.value)} /></label><label>Duas bombas (L/min) <input type="number" min="0.01" max="1000" step="0.01" value={two} onChange={e=>setTwo(e.target.value)} /></label><button type="button" onClick={save}>Salvar referências</button></div>{message && <p role="status">{message}</p>}</details>
  </section>
}
