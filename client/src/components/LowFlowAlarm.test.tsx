// @vitest-environment jsdom
import React from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import LowFlowAlarm from './LowFlowAlarm'
import type { TelemetryStatus } from '../../../shared/types'
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals()})
it('adjusts and persists validated estimates without commands',()=>{
 const store:Record<string,string>={}; vi.stubGlobal('localStorage',{getItem:(k:string)=>store[k]??null,setItem:(k:string,v:string)=>{store[k]=v}})
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher)
 const {unmount}=render(<LowFlowAlarm telemetry={null} now={Date.now()}/> )
 expect(screen.getByText(/Referências estimadas/).closest('details')?.open).toBe(false)
 expect(screen.getByText('Ajustar referências').closest('details')?.open).toBe(false)
 fireEvent.change(screen.getByLabelText('Uma bomba (L/min)'),{target:{value:'0'}})
 fireEvent.click(screen.getByText('Salvar referências'))
 expect(screen.getByText(/Informe valores/)).toBeTruthy()
 fireEvent.change(screen.getByLabelText('Uma bomba (L/min)'),{target:{value:'0.8'}})
 fireEvent.click(screen.getByText('Salvar referências'))
 expect((screen.getByLabelText('Uma bomba (L/min)') as HTMLInputElement).value).toBe('0.8'); expect(fetcher).not.toHaveBeenCalled()
 unmount();render(<LowFlowAlarm telemetry={null} now={Date.now()}/>);expect((screen.getByLabelText('Uma bomba (L/min)') as HTMLInputElement).value).toBe('0.8')
})
it('never presents a normal state while offline',()=>{
 const offline:TelemetryStatus={connected:false,status:'offline',stale:true,sample:null}
 render(<LowFlowAlarm telemetry={offline} now={Date.now()}/>)
 expect(screen.getByText('Vazão: avaliação indisponível')).toBeTruthy()
})
