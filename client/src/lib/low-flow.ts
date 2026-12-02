import type { TelemetryStatus } from '../../../shared/types'

export type FlowReferences = { one: number; two: number }
export const DEFAULT_REFERENCES: FlowReferences = { one: 0.70, two: 1.70 }
export type FlowState = 'unknown' | 'off' | 'stabilizing' | 'monitoring' | 'low'
const MAX_GAP = 8000

// Timers advance only on new valid telemetry; no control/command state is used.
export class LowFlowMonitor {
  private lastReceived = -Infinity
  private lastObserved = -Infinity
  private device = ''
  private pumpState = ''
  private stableSince = 0
  private lowSince: number | null = null
  state: FlowState = 'unknown'
  constructor(private startedAt: number, private refs: FlowReferences) {}
  private reset() { this.pumpState = ''; this.lowSince = null; this.state = 'unknown' as const }
  invalidate() { this.reset() }
  tick(now: number) { if (now - this.lastReceived > MAX_GAP) this.reset(); return this.state }
  update(status: TelemetryStatus | null, now: number): FlowState {
    const s = status?.sample
    if (!status || status.status !== 'online' || status.stale || !s) { this.reset(); return this.state }
    const received = Date.parse(s.receivedAt), observed = Date.parse(s.observedAt)
    if (!s.deviceId || !Number.isFinite(received) || !Number.isFinite(observed) || received < this.startedAt || received > now || now - received > MAX_GAP) { this.reset(); return this.state }
    if (s.deviceId === this.device && received === this.lastReceived && observed === this.lastObserved) return this.tick(now)
    if (s.deviceId === this.device && (received <= this.lastReceived || observed <= this.lastObserved)) { this.reset(); return this.state }
    if (s.deviceId !== this.device || received - this.lastReceived > MAX_GAP) this.reset()
    this.device = s.deviceId; this.lastReceived = received; this.lastObserved = observed
    const pumps = s.pumps, flow = s.sensors?.flow?.litersPerMinute
    if (!pumps || typeof pumps.pump1 !== 'boolean' || typeof pumps.pump2 !== 'boolean' || typeof flow !== 'number' || !Number.isFinite(flow) || flow < 0) { this.reset(); return this.state }
    const key = `${pumps.pump1}-${pumps.pump2}`
    if (key !== this.pumpState) { this.pumpState = key; this.stableSince = received; this.lowSince = null }
    const count = Number(pumps.pump1) + Number(pumps.pump2)
    if (!count) { this.lowSince = null; return this.state = 'off' }
    if (received - this.stableSince < 10000) { this.lowSince = null; return this.state = 'stabilizing' }
    if (flow >= 0.7 * (count === 1 ? this.refs.one : this.refs.two)) { this.lowSince = null; return this.state = 'monitoring' }
    if (this.lowSince === null) this.lowSince = received
    return this.state = received - this.lowSince >= 10000 ? 'low' : 'monitoring'
  }
}
