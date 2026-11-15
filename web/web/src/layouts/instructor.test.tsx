import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FixtureEngine } from '../engine'
import { createSessionStore, SessionProvider } from '../state/sessionStore'
import { CompareTable, RosterList } from '../visuals'
import { InstructorDashboard } from './Instructor'

async function mount() {
  const store = createSessionStore(new FixtureEngine())
  await store.getState().loadRoster()
  render(<SessionProvider store={store}><InstructorDashboard /></SessionProvider>)
}

describe('RosterList', () => {
  const base = { latestLabel: 'S4', weakestLabel: 'Pace', weakestScore: 31.2 }
  it('says in words who needs attention and why', () => {
    render(<RosterList rows={[{ id: 'a', name: 'Ann', overall: 41, change: -9, attention: 'drop', ...base }, { id: 'b', name: 'Bo', overall: 85, change: 3, attention: 'none', ...base }]} />)
    expect(screen.getByText(/Needs attention: score fell/)).toBeInTheDocument()
    expect(screen.getByText(/▼ Down 9/)).toBeInTheDocument()
    expect(screen.getByText(/▲ Up 3/)).toBeInTheDocument()
    expect(screen.getByText('On track')).toBeInTheDocument()
  })
  it('selects a player', () => {
    let got = ''
    render(<RosterList rows={[{ id: 'a', name: 'Ann', overall: 41, change: null, attention: 'weak', ...base }]} onSelect={(id) => { got = id }} />)
    fireEvent.click(screen.getByRole('button', { name: /Ann/ }))
    expect(got).toBe('a')
    expect(screen.getByText(/No earlier session/)).toBeInTheDocument()
  })
  it('handles no players and no score', () => {
    const { rerender } = render(<RosterList rows={[]} />)
    expect(screen.getByText('No players yet')).toBeInTheDocument()
    rerender(<RosterList rows={[{ id: 'x', name: 'Xi', overall: null, change: null, attention: 'none', latestLabel: 'S1' }]} />)
    expect(screen.getByLabelText('No score')).toBeInTheDocument()
  })
})

describe('CompareTable', () => {
  const ax = (score: number | null) => ({ key: 'face' as const, label: 'Face', n: 6, mean: 0, spread: 1, spreadUnit: '°' as const, target: 1, score, designChoice: false })
  it('names who is ahead', () => {
    render(<CompareTable nameA="Ann" nameB="Bo" rows={[{ key: 'face', label: 'Face', a: ax(80), b: ax(60), delta: 20 }, { key: 'path', label: 'Path', a: ax(50), b: ax(70), delta: -20 }, { key: 'tempo', label: 'Tempo', a: ax(70), b: ax(70), delta: 0 }, { key: 'pace', label: 'Pace', a: ax(null), b: ax(70), delta: null }]} />)
    expect(screen.getByText('Ann by 20')).toBeInTheDocument()
    expect(screen.getByText('Bo by 20')).toBeInTheDocument()
    expect(screen.getByText('Level')).toBeInTheDocument()
    expect(screen.getByText('Needs 5 strokes')).toBeInTheDocument()
  })
})

describe('InstructorDashboard', () => {
  it('lists the four players and picks the one most in need first', async () => {
    await mount()
    const rows = screen.getAllByRole('button', { name: /Player/ })
    expect(rows).toHaveLength(4)
    expect(within(rows[0]).getByText(/Needs attention/)).toBeInTheDocument()
  })
  it('selecting a player compares their latest session with the one before', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: /Player B/ }))
    const sel = screen.getAllByRole('combobox') as HTMLSelectElement[]
    expect(sel[0].value).toBe('p2|S4')
    expect(sel[1].value).toBe('p2|S3')
    expect(screen.getByText(/Player B, score by session/)).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })
  it('compares across players', async () => {
    await mount()
    const sel = screen.getAllByRole('combobox')
    fireEvent.change(sel[1], { target: { value: 'p3|S4' } })
    expect(screen.getAllByText(/Player C, S4/).length).toBeGreaterThan(0)
  })
  it('says so when there are no players', () => {
    const store = createSessionStore(new FixtureEngine())
    render(<SessionProvider store={store}><InstructorDashboard /></SessionProvider>)
    expect(screen.getByText('No players loaded')).toBeInTheDocument()
  })
})
