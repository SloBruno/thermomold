import { describe, expect, test } from 'vitest'
import type { TelemetryStatus } from '../../../shared/types'
import { HISTORY_LIMIT, SessionHistory, historyCsv } from './session-history'
const at = (n: number) => new Date(n).toISOString()
const sample = (received: number, observed = received, deviceId = 'esp'): TelemetryStatus => ({ connected: true, status: 'online', stale: false, sample: { deviceId, observedAt: at(observed), receivedAt: at(received), sensor: 'MAX6675', temperatureC: 21, sensors: { thermocouples: [{id:'max6675-1',temperatureC:21}, {id:'max6675-2',temperatureC:18}], level:{sensor:'AJ-SR04M', distanceMm:313}, flow:{sensor:'ZJ-S201',litersPerMinute:2.5,totalLiters:4} } } })
describe('session history', () => {
  test('collects actual measurements and deduplicates across repeated polls', () => {
    const h = new SessionHistory(1000)
    expect(h.add(sample(1001), 1001)).toBe(true)
    expect(h.add(sample(1001), 1002)).toBe(false)
    expect(h.points[0]).toMatchObject({t1:21,t2:18,delta:3,level:50,flow:2.5})
    expect(h.add(sample(1002, 1001, 'other'), 1002)).toBe(true)
  })
  test('rejects stale, pre-session, reordered and duplicate data, accepts a reboot clock reset', () => {
    const h = new SessionHistory(1000)
    expect(h.add(sample(999),1000)).toBe(false)
    expect(h.add({...sample(1001), stale:true} as TelemetryStatus,1001)).toBe(false)
    expect(h.add(sample(1001),10000)).toBe(false)
    expect(h.add(sample(2000),2000)).toBe(true)
    expect(h.add(sample(1999),2000)).toBe(false)
    expect(h.add(sample(2001, 100),2001)).toBe(true)
    expect(h.points).toHaveLength(2)
  })
  test('missing and invalid readings stay blank in Excel-compatible CSV', () => {
    const h = new SessionHistory(1000)
    const s = sample(1001)
    if (!s.sample) throw Error()
    s.sample.sensors!.thermocouples[0].temperatureC = null
    s.sample.sensors!.thermocouples[1].temperatureC = NaN
    delete s.sample.sensors!.flow
    delete s.sample.sensors!.level
    h.add(s,1001)
    expect(h.points[0]).toMatchObject({t1:null,t2:null,delta:null,level:null,flow:null})
    expect(historyCsv(h.points)).toContain('"esp";;;;;')
    expect(historyCsv(h.points).startsWith('\uFEFF')).toBe(true)
    expect(historyCsv([{...h.points[0], deviceId:'=evil', flow:2.5}])).toContain("\"'=evil\";;;;;\"2,5\"")
  })
  test('caps memory and isolates sessions', () => {
    const a = new SessionHistory(0), b = new SessionHistory(0)
    for (let i=1;i<=HISTORY_LIMIT+1;i++) a.add(sample(i),i)
    expect(a.points).toHaveLength(HISTORY_LIMIT)
    expect(a.points[0].receivedAt).toBe(at(2))
    expect(b.points).toHaveLength(0)
  })
})
