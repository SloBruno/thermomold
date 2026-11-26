import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { historyCsv, HISTORY_LIMIT, type HistoryPoint } from '../lib/session-history'

export default function SessionCharts({ points }: { points: HistoryPoint[] }) {
  function save() {
    const url = URL.createObjectURL(new Blob([historyCsv(points)], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'thermomold-historico-sessao.csv'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const charts = [
    { title: 'Temperaturas (°C)', lines: [['t1', 'T1', '#19749a'], ['t2', 'T2', '#c66a34'], ['delta', 'ΔT', '#805b9b']] },
    { title: 'Nível (%)', lines: [['level', 'Nível', '#168965']] },
    { title: 'Vazão (L/min)', lines: [['flow', 'Vazão', '#19749a']] },
  ]
  return <details className="session-charts"><summary>Gráficos</summary><div className="charts-content">
    <div className="charts-toolbar"><p>Somente esta sessão, até {HISTORY_LIMIT.toLocaleString('pt-BR')} amostras mais recentes. Ao fechar a página, o histórico é perdido.</p><button type="button" onClick={save} disabled={!points.length}>Salvar histórico</button></div>
    {!points.length ? <p>Aguardando novas leituras.</p> : <div className="charts-grid">{charts.map(chart => <section key={chart.title} aria-label={chart.title}><h3>{chart.title}</h3><div className="chart-plot"><ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{ top: 10, right: 18, bottom: 5, left: 0 }}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="observedAt" tickFormatter={value => new Date(value).toLocaleTimeString('pt-BR')} minTickGap={35} /><YAxis width={48} domain={chart.title === 'Nível (%)' ? [0, 100] : ['auto', 'auto']} /><Tooltip labelFormatter={value => new Date(String(value)).toLocaleString('pt-BR')} /><Legend />{chart.lines.map(([key, label, color]) => <Line key={key} type="linear" dataKey={key} name={label} stroke={color} dot={false} isAnimationActive={false} connectNulls={false} />)}</LineChart></ResponsiveContainer></div></section>)}</div>}
  </div></details>
}
