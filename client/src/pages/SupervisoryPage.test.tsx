// @vitest-environment jsdom
import React from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import SupervisoryPage from './SupervisoryPage'
vi.mock('../lib/socket', () => ({default:{on:vi.fn(),off:vi.fn()}}))
afterEach(()=>{cleanup();vi.unstubAllGlobals()})
test('offline shows unavailable readings and prevents starting pumps', async()=>{
  vi.stubGlobal('fetch',vi.fn(async (url:string)=>({ok:true,json:async()=>url.endsWith('/api/telemetry')?{status:'offline',stale:true,sample:null}:url.endsWith('/api/pumps')?{pump1:false,pump2:false}:{mode:'manual',session:'s',revision:1,deviceSession:''}})))
  render(<SupervisoryPage />)
  await screen.findByText('Offline')
  expect(screen.getByRole('img', {name: 'Esquema original do circuito ThermoMold'}).getAttribute('src')).toContain('esquema-thermomold')
  for (const label of ['T1', 'T2', 'ΔT', 'Nível', 'Vazão']) expect(screen.getByText(label)).toBeTruthy()
  expect(screen.queryByText(/válvula manual|retorno da bancada|calibrado/i)).toBeNull()
  expect(screen.getByRole('button', {name:'Ativar som'})).toBeTruthy()
  expect(screen.getAllByText('Indisponível').length).toBeGreaterThan(0)
  await waitFor(()=>expect((screen.getByRole('button',{name:'Ligar B1'}) as HTMLButtonElement).disabled).toBe(true))
  expect((screen.getByRole('button',{name:'Manual / Parar tudo'}) as HTMLButtonElement).disabled).toBe(false)
})

test('automatic mode blocks manual starts and invalid readings are unavailable', async()=>{
  const sample={receivedAt:new Date().toISOString(),observedAt:new Date().toISOString(),control:{mode:'automatic'},pumps:{pump1:true,pump2:false},sensors:{thermocouples:[{temperatureC:null},{temperatureC:NaN}],flow:{litersPerMinute:NaN}}}
  const fetcher=vi.fn(async (url:string, init?:RequestInit)=>({ok:true,json:async()=>init?{mode:'manual',session:'s',revision:2,deviceSession:'d'}:url.endsWith('/api/telemetry')?{status:'online',stale:false,sample}:url.endsWith('/api/pumps')?{pump1:true,pump2:false}:{mode:'automatic',session:'s',revision:1,deviceSession:'d'}}))
  vi.stubGlobal('fetch',fetcher)
  render(<SupervisoryPage />)
  await screen.findByText('Online')
  expect((screen.getByRole('button',{name:'Ligar B2'}) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getAllByText('Indisponível').length).toBeGreaterThan(2)
  fireEvent.click(screen.getByRole('button',{name:'Manual / Parar tudo'}))
  await waitFor(()=>expect(fetcher.mock.calls.some(c=>c[1]?.method==='POST' && c[0].endsWith('/api/filling') && c[1].body===JSON.stringify({mode:'manual'}))).toBe(true))
})

test('manual pump start uses the individual command endpoint', async()=>{
  const sample={receivedAt:new Date().toISOString(),observedAt:new Date().toISOString(),control:{mode:'manual'},pumps:{pump1:false,pump2:false},sensors:{thermocouples:[{temperatureC:20},{temperatureC:22}]}}
  const fetcher=vi.fn(async (url:string, init?:RequestInit)=>({ok:true,json:async()=>init?{pump1:true,pump2:false}:url.endsWith('/api/telemetry')?{status:'online',stale:false,sample}:url.endsWith('/api/pumps')?{pump1:false,pump2:false}:{mode:'manual',session:'s',revision:1,deviceSession:'d'}}))
  vi.stubGlobal('fetch',fetcher)
  render(<SupervisoryPage />)
  await waitFor(()=>expect((screen.getByRole('button',{name:'Ligar B1'}) as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button',{name:'Ligar B1'}))
  await waitFor(()=>expect(fetcher.mock.calls.some(c=>c[0].endsWith('/api/pumps') && c[1]?.body===JSON.stringify({pump1:true}))).toBe(true))
})

test('stale data is not shown as current and cannot enable automatic', async()=>{
  const sample={receivedAt:new Date(Date.now()-20000).toISOString(),observedAt:new Date().toISOString(),temperatureC:42,control:{mode:'manual'},pumps:{pump1:true,pump2:false}}
  vi.stubGlobal('fetch',vi.fn(async (url:string)=>({ok:true,json:async()=>url.endsWith('/api/telemetry')?{status:'online',stale:false,sample}:url.endsWith('/api/pumps')?{pump1:false,pump2:false}:{mode:'manual',session:'s',revision:1,deviceSession:'d'}})))
  render(<SupervisoryPage />)
  await screen.findByText('Dados desatualizados')
  expect(screen.queryByText('42.00 °C')).toBeNull()
  expect((screen.getByRole('button',{name:'Automático'}) as HTMLButtonElement).disabled).toBe(true)
})

 test('warns when online firmware lacks trip capability', async()=>{
  const sample={receivedAt:new Date().toISOString(),observedAt:new Date().toISOString(),control:{mode:'manual'},pumps:{pump1:false,pump2:false}}
  vi.stubGlobal('fetch',vi.fn(async (url:string)=>({ok:true,json:async()=>url.endsWith('/api/telemetry')?{status:'online',stale:false,sample}:url.endsWith('/api/pumps')?{pump1:false,pump2:false}:{mode:'manual',session:'s',revision:1,deviceSession:'d'}})))
  render(<SupervisoryPage />)
  expect(await screen.findByText(/Firmware incompatível ou aguardando atualização OTA/)).toBeTruthy()
 })

 test('collects while charts are closed and toggling sends no commands', async()=>{
  const socket = (await import('../lib/socket')).default
  const fetcher=vi.fn(async (url:string)=>({ok:true,json:async()=>url.endsWith('/api/telemetry')?{status:'offline',stale:true,sample:null}:url.endsWith('/api/pumps')?{pump1:false,pump2:false}:{mode:'manual',session:'s',revision:1,deviceSession:''}}))
  vi.stubGlobal('fetch',fetcher)
  render(<SupervisoryPage />)
  const summary=screen.getByText('Gráficos')
  const details=summary.closest('details')!
  expect(details.open).toBe(false)
  expect((screen.getByRole('button',{name:'Salvar histórico',hidden:true}) as HTMLButtonElement).disabled).toBe(true)
  const on = vi.mocked(socket.on).mock.calls.filter(call=>call[0]==='telemetry:data').slice(-1)[0]
  const now=new Date().toISOString()
  act(()=>{(on![1] as (payload:unknown)=>void)({connected:true,status:'online',stale:false,sample:{deviceId:'esp',observedAt:now,receivedAt:now,temperatureC:20,sensor:'MAX6675'}})})
  fireEvent.click(summary)
  expect(details.open).toBe(true)
  expect((screen.getByRole('button',{name:'Salvar histórico'}) as HTMLButtonElement).disabled).toBe(false)
  expect(screen.getByText('Temperaturas (°C)')).toBeTruthy()
  const create = vi.fn(()=>'blob:session')
  const revoke = vi.fn()
  vi.stubGlobal('URL', Object.assign(URL, {createObjectURL:create,revokeObjectURL:revoke}))
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(()=>{})
  fireEvent.click(screen.getByRole('button',{name:'Salvar histórico'}))
  expect(create).toHaveBeenCalledOnce()
  expect(download).toHaveBeenCalledOnce()
  download.mockRestore()
  fireEvent.click(summary)
  expect(details.open).toBe(false)
  expect(fetcher.mock.calls.every(c=>c.length===1)).toBe(true)
 })
