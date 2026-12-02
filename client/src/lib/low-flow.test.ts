import { describe, expect, it } from 'vitest'
import { LowFlowMonitor, DEFAULT_REFERENCES } from './low-flow'
import type { TelemetryStatus } from '../../../shared/types'
const sample = (t:number, flow=0.1, p1=true, p2=false): TelemetryStatus => ({connected:true,status:'online',stale:false,sample:{deviceId:'esp',observedAt:new Date(t).toISOString(),receivedAt:new Date(t).toISOString(),temperatureC:20,sensor:'MAX6675',pumps:{pump1:p1,pump2:p2},sensors:{thermocouples:[{id:'max6675-1',temperatureC:20},{id:'max6675-2',temperatureC:20}],flow:{sensor:'ZJ-S201',litersPerMinute:flow,totalLiters:0}}}})
const start=100000
function send(m:LowFlowMonitor, t:number, flow=0.1, p1=true,p2=false) { return m.update(sample(start+t,flow,p1,p2),start+t) }
describe('low flow monitor',()=>{
 it('requires stabilization and continuous low readings, including exact boundaries',()=>{
  const m=new LowFlowMonitor(start,DEFAULT_REFERENCES)
  expect(send(m,0)).toBe('stabilizing'); expect(send(m,5000)).toBe('stabilizing'); expect(send(m,9999)).toBe('stabilizing'); expect(send(m,10000)).toBe('monitoring'); expect(send(m,15000)).toBe('monitoring'); expect(send(m,19999)).toBe('monitoring'); expect(send(m,20000)).toBe('low')
  expect(send(m,21000,0.49)).toBe('monitoring'); expect(send(m,22000,0.489)).toBe('monitoring')
 })
 it('uses reported pump count, resets on transitions and off',()=>{
  const m=new LowFlowMonitor(start,DEFAULT_REFERENCES)
  send(m,0,1,true,true); send(m,5000,1,true,true); expect(send(m,10000,1,true,true)).toBe('monitoring'); send(m,15000,1,true,true); expect(send(m,20000,1,true,true)).toBe('low')
  expect(send(m,21000,1,true,false)).toBe('stabilizing'); expect(send(m,22000,0,false,false)).toBe('off')
 })
 it('rejects gaps, stale, duplicate, invalid, out of order and future samples',()=>{
  const m=new LowFlowMonitor(start,DEFAULT_REFERENCES)
  send(m,0); send(m,5000); send(m,10000); send(m,15000)
  expect(m.update(sample(start+15000),start+20000)).toBe('monitoring')
  expect(m.tick(start+23000)).toBe('monitoring'); expect(m.tick(start+23001)).toBe('unknown')
  expect(send(m,24000)).toBe('stabilizing'); expect(m.update(sample(start+23000),start+24000)).toBe('unknown')
  expect(m.update(sample(start+25000),start+24000)).toBe('unknown')
  expect(m.update({connected:false,status:'offline',stale:true,sample:null},start+25000)).toBe('unknown')
  const bad=sample(start+26000); if(bad.sample) bad.sample.pumps=undefined
  expect(m.update(bad,start+26000)).toBe('unknown'); expect(send(m,27000)).toBe('stabilizing')
 })
 it('does not carry low duration through high readings or acquisition gaps',()=>{
  const m=new LowFlowMonitor(start,DEFAULT_REFERENCES)
  send(m,0);send(m,5000);send(m,10000);send(m,15000,0.49);send(m,20000);send(m,25000);expect(send(m,30000)).toBe('low')
  expect(send(m,38001)).toBe('stabilizing')
 })
})
