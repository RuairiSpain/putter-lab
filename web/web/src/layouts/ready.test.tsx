import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { FixtureEngine } from '../engine'
import { useSettings } from '../settings/store'
import { createSessionStore, SessionProvider } from '../state/sessionStore'
import { ReadyScreen, useReady } from './ReadyScreen'

beforeEach(() => { window.localStorage.clear(); useSettings.getState().resetAll(); useReady.getState().clear() })

describe('ReadyScreen', () => {
  const mount = () => { const store = createSessionStore(new FixtureEngine()); render(<SessionProvider store={store}><ReadyScreen /></SessionProvider>); return store }
  it('lists the steps and saves ticks', () => {
    mount()
    fireEvent.click(screen.getByRole('checkbox', { name: /Charge and label/ }))
    expect(useReady.getState().done).toEqual(['charge'])
    expect(JSON.parse(window.localStorage.getItem('putterlab.ready.v1') as string)).toEqual(['charge'])
    expect(screen.getByText('1 of 8 done')).toBeInTheDocument()
  })
  it('shows current setting values in the steps', () => {
    mount()
    expect(screen.getByText(/Settings expect 200 Hz/)).toBeInTheDocument()
    act(() => { useSettings.getState().set('rateHz', 100) })
    expect(screen.getByText(/Settings expect 100 Hz/)).toBeInTheDocument()
  })
  it('checks loaded strokes', async () => {
    const store = mount()
    expect(screen.getByText(/Nothing recorded yet/)).toBeInTheDocument()
    await act(async () => { await store.getState().loadDemo() })
    expect(screen.getByText('Strokes accepted')).toBeInTheDocument()
  })
  it('asks before clearing ticks', () => {
    mount()
    fireEvent.click(screen.getByRole('checkbox', { name: /Charge and label/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear ticks' }))
    expect(useReady.getState().done).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Yes, clear' }))
    expect(useReady.getState().done).toHaveLength(0)
  })
})
