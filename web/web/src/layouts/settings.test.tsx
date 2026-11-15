import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { FixtureEngine } from '../engine'
import { useSettings } from '../settings/store'
import { tv } from '../settings/tuning'
import { createSessionStore, SessionProvider } from '../state/sessionStore'
import { SettingsScreen } from './SettingsScreen'

function mount() {
  const store = createSessionStore(new FixtureEngine())
  render(<SessionProvider store={store}><SettingsScreen /></SessionProvider>)
}

beforeEach(() => {
  window.localStorage.clear()
  useSettings.getState().resetAll()
})

describe('SettingsScreen', () => {
  it('shows tabs and switches between them', () => {
    mount()
    expect(screen.getByRole('tab', { name: 'Putt' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Green speed (Stimp)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Scoring' }))
    expect(screen.getByText('On-target score')).toBeInTheDocument()
    expect(screen.queryByText('Green speed (Stimp)')).toBeNull()
  })
  it('moves between tabs with the arrow keys', () => {
    mount()
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Putt' }), { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Putter' })).toHaveAttribute('aria-selected', 'true')
  })
  it('gives each setting an explanation, a typical range and a default', () => {
    mount()
    const row = screen.getByText('Ball speed to head speed').closest('li') as HTMLElement
    expect(within(row).getByText(/How much faster the ball leaves/)).toBeInTheDocument()
    expect(within(row).getByText(/Typical range: 1.6 to 1.7/)).toBeInTheDocument()
    expect(within(row).getByText(/Default: 1.65/)).toBeInTheDocument()
    expect(within(row).getByText('Published')).toBeInTheDocument()
  })
  it('says when a range is an estimate', () => {
    mount()
    fireEvent.click(screen.getByRole('tab', { name: 'Scoring' }))
    const row = screen.getByText('On-target score').closest('li') as HTMLElement
    expect(within(row).getByText(/my estimate/)).toBeInTheDocument()
  })
  it('applies a value, marks it changed and flags a value outside the typical range', () => {
    mount()
    const row = screen.getByText('Ball speed to head speed').closest('li') as HTMLElement
    fireEvent.change(within(row).getByRole('spinbutton'), { target: { value: '1.9' } })
    expect(tv('impactRatio')).toBe(1.9)
    expect(within(row).getByText('Changed')).toBeInTheDocument()
    expect(within(row).getByText('Outside typical range')).toBeInTheDocument()
  })
  it('shows an error and keeps the old value when the entry is not allowed', () => {
    mount()
    const row = screen.getByText('Ball speed to head speed').closest('li') as HTMLElement
    fireEvent.change(within(row).getByRole('spinbutton'), { target: { value: '9' } })
    expect(within(row).getByRole('alert')).toHaveTextContent('Allowed range is 1.3 to 2.')
    expect(tv('impactRatio')).toBe(1.65)
  })
  it('resets one setting', () => {
    mount()
    const row = screen.getByText('Ball speed to head speed').closest('li') as HTMLElement
    fireEvent.change(within(row).getByRole('spinbutton'), { target: { value: '1.9' } })
    fireEvent.click(within(row).getByRole('button', { name: /Reset Ball speed/ }))
    expect(tv('impactRatio')).toBe(1.65)
    expect(within(row).queryByText('Changed')).toBeNull()
  })
  it('resets a tab', () => {
    mount()
    act(() => { useSettings.getState().set('faceWeight', 0.9); useSettings.getState().set('kp', 0.3) })
    fireEvent.click(screen.getByRole('button', { name: 'Reset this tab' }))
    expect(tv('faceWeight')).toBe(0.83)
    expect(tv('kp')).toBe(0.3)
  })
  it('asks before resetting everything', () => {
    mount()
    act(() => { useSettings.getState().set('faceWeight', 0.9) })
    fireEvent.click(screen.getByRole('button', { name: 'Reset all' }))
    expect(tv('faceWeight')).toBe(0.9)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(tv('faceWeight')).toBe(0.9)
    fireEvent.click(screen.getByRole('button', { name: 'Reset all' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, reset all' }))
    expect(tv('faceWeight')).toBe(0.83)
  })
  it('toggles a switch setting', () => {
    mount()
    fireEvent.click(screen.getByRole('tab', { name: 'Detection' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Move track to the face/ }))
    expect(tv('useLeverArm')).toBe(0)
  })
  it('lists the fixed values read-only', () => {
    mount()
    fireEvent.click(screen.getByRole('tab', { name: 'Fixed' }))
    expect(screen.getByText('42.67 mm')).toBeInTheDocument()
    expect(screen.queryByRole('spinbutton')).toBeNull()
  })
  it('warns that the fixture demo ignores analysis settings, and offers a reload after a change', () => {
    mount()
    expect(screen.getByText(/bundled data/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reload session' })).toBeNull()
    act(() => { useSettings.getState().set('faceWeight', 0.9) })
    expect(screen.getByRole('button', { name: 'Reload session' })).toBeInTheDocument()
  })
})
