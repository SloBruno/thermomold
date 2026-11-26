import type { TelemetryStatus } from '../../../shared/types'
import { tankLevelPercent } from './tank-level'

export const HISTORY_LIMIT = 5000
export type HistoryPoint = { observedAt: string; receivedAt: string; deviceId: string; t1: number | null; t2: number | null; delta: number | null; level: number | null; flow: number | null }
const number = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null

// All state is per mounted page, never persisted or shared between sessions.
export class SessionHistory {
  points: HistoryPoint[] = []
  private keys = new Set<string>()
  private latestReceived = -Infinity
  constructor(private startedAt: number) {}
  add(status: TelemetryStatus | null, now = Date.now()): boolean {
    if (!status || status.status !== 'online' || status.stale || !status.sample) return false
    const s = status.sample
    const received = Date.parse(s.receivedAt)
    if (!s.deviceId || !s.observedAt || !Number.isFinite(Date.parse(s.observedAt)) || !Number.isFinite(received) || received < this.startedAt || received > now + 1000 || now - received > 8000 || received < this.latestReceived) return false
    const key = JSON.stringify([s.deviceId, s.observedAt])
    if (this.keys.has(key)) return false
    const t1 = number(s.sensors ? s.sensors.thermocouples?.[0]?.temperatureC : s.temperatureC)
    const t2 = number(s.sensors?.thermocouples?.[1]?.temperatureC)
    const level = number(tankLevelPercent(s.sensors?.level?.distanceMm))
    this.points.push({ observedAt: s.observedAt, receivedAt: s.receivedAt, deviceId: s.deviceId, t1, t2, delta: t1 !== null && t2 !== null ? Math.abs(t1 - t2) : null, level, flow: number(s.sensors?.flow?.litersPerMinute) })
    this.keys.add(key)
    this.latestReceived = received
    if (this.points.length > HISTORY_LIMIT) {
      const removed = this.points.shift()!
      this.keys.delete(JSON.stringify([removed.deviceId, removed.observedAt]))
    }
    return true
  }
}

export function historyCsv(points: HistoryPoint[]): string {
  const cell = (value: string | number | null) => {
    if (value === null) return ''
    const text = typeof value === 'number' ? String(value).replace('.', ',') : /^[=+@\-\t\r]/.test(value) ? "'" + value : value
    return `"${text.replace(/"/g, '""')}"`
  }
  const rows = [['Data/hora da medição (ISO 8601)', 'Recebida em (ISO 8601)', 'Dispositivo', 'T1 (°C)', 'T2 (°C)', 'ΔT (°C)', 'Nível (%)', 'Vazão (L/min)'], ...points.map(p => [p.observedAt, p.receivedAt, p.deviceId, p.t1, p.t2, p.delta, p.level, p.flow])]
  return '\uFEFF' + rows.map(row => row.map(cell).join(';')).join('\r\n') + '\r\n'
}
