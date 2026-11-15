import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/cue', async (orig) => ({
  ...(await orig<typeof import('../lib/cue')>()),
  playAlert: vi.fn(),
  buzz: vi.fn(),
  beep: vi.fn(),
  unlockAudio: vi.fn(),
  scheduleTick: vi.fn(),
  setVolume: vi.fn(),
  playClimb: vi.fn(),
  say: vi.fn(),
  audioNow: () => null,
}))
import { playAlert, playClimb } from '../lib/cue'
import { useSettings } from '../settings/store'
import { tv } from '../settings/tuning'
import { rollDistanceM } from '../lib/puttPlan'
import { PracticeScreen } from './PracticeScreen'
import { HistoryScreen } from './HistoryScreen'
import { usePractice } from '../state/practiceStore'
import { useHead } from '../state/headStore'

interface User { click(el: HTMLElement): Promise<void> }
const userEvent = { setup: (): User => ({ click: async (el) => { await act(async () => { fireEvent.click(el) }) } }) }
const sounds = () => (playAlert as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0])

async function start() {
  const user = userEvent.setup()
  render(<PracticeScreen />)
  await user.click(screen.getByRole('button', { name: 'Start' }))
  return user
}
const swing = async (user: User, name: string) => { await user.click(screen.getByRole('button', { name })) }
/** Three good swings so the speed and length targets are learned. */
async function learn(user: User) { for (let i = 0; i < 3; i++) await swing(user, 'Good swing') }

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); act(() => { useSettings.getState().resetAll(); usePractice.setState({ drill: 'free', calibrating: false, calib: [] }); usePractice.getState().restartLadder(); usePractice.setState({ history: [] }); usePractice.getState().stop(); usePractice.getState().clearSession(); usePractice.setState({ ballPresent: true, metronomeOn: true, intervalMs: 700 }); useHead.getState().clear() }) })
afterEach(() => { act(() => { usePractice.getState().stop() }) })

describe('Practice screen', () => {
  it('starts in one tap and falls back to simulated swings without Bluetooth', async () => {
    await start()
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
    expect(useHead.getState().source).toBe('sim')
  })

  it('scores a good swing with a ball in position and plays nothing', async () => {
    const user = await start()
    await learn(user)
    const last = screen.getByRole('region', { name: 'Last swing' })
    expect(within(last).getByText('Swing 3')).toBeInTheDocument()
    expect(sounds()).toEqual([])
    expect(usePractice.getState().inRange).toBe(3)
  })

  it('plays the face sound for a twisted face and only that sound', async () => {
    const user = await start()
    await learn(user)
    await swing(user, 'Face turned left')
    expect(sounds()).toEqual(['face'])
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('plays a different sound for tempo and for a long roll', async () => {
    const user = await start()
    await learn(user)
    await swing(user, 'Stroke too big')
    expect(sounds()).toEqual(['long'])
    await swing(user, 'Rushed forward swing')
    expect(sounds()).toContain('tempo')
  })

  it('plays a different sound for a short roll', async () => {
    const user = await start()
    await swing(user, 'Stroke too small')
    expect(sounds()).toEqual(['short'])
    expect(within(screen.getByRole('region', { name: 'Last swing' })).getByText('Roll on flat')).toBeInTheDocument()
  })

  it('ignores head height and length with a ball in position', async () => {
    const user = await start()
    await learn(user)
    await swing(user, 'Head bobs')
    await swing(user, 'Short follow-through')
    expect(sounds()).toEqual([])
  })

  it('with no ball it checks everything and names what is out in a box', async () => {
    const user = await start()
    await user.click(screen.getByLabelText('No ball'))
    await learn(user)
    expect(screen.queryByRole('alert')).toBeNull()
    await swing(user, 'Head bobs')
    const box = screen.getByRole('alert')
    expect(within(box).getByText('Head moved up and down')).toBeInTheDocument()
    expect(sounds()).toEqual(['path'])
    await swing(user, 'Short follow-through')
    expect(within(screen.getByRole('alert')).getByText('Follow-through too short')).toBeInTheDocument()
  })

  it('plays each kind of sound once when several are out, in order', async () => {
    const user = await start()
    await user.click(screen.getByLabelText('No ball'))
    await learn(user)
    await swing(user, 'Face turned left')
    await swing(user, 'Stroke too big')
    expect(within(screen.getByRole('alert')).getByText('Backswing too long')).toBeInTheDocument()
    expect(sounds()).toEqual(['face', 'speed', 'long', 'path'])
  })

  it('judges roll distance at once but sets no length alert while learning', async () => {
    const user = await start()
    await swing(user, 'Stroke too big')
    expect(sounds()).toEqual(['long'])
    expect(screen.getByText(/Learning your backswing length: 1 of 3/)).toBeInTheDocument()
  })

  it('sets the metronome interval from the last backswing', async () => {
    const user = await start()
    await swing(user, 'Quick backswing')
    await user.click(screen.getByRole('button', { name: 'Use my last backswing time' }))
    expect(usePractice.getState().intervalMs).toBeGreaterThan(420)
    expect(usePractice.getState().intervalMs).toBeLessThan(480)
  })

  it('keeps the interval within limits and remembers the choices', async () => {
    const user = userEvent.setup()
    render(<PracticeScreen />)
    for (let i = 0; i < 40; i++) await user.click(screen.getByRole('button', { name: 'Shorter interval' }))
    expect(usePractice.getState().intervalMs).toBe(300)
    await user.click(screen.getByLabelText('No ball'))
    const saved = JSON.parse(localStorage.getItem('putterlab.practice.v1')!)
    expect(saved.ballPresent).toBe(false)
    expect(saved.intervalMs).toBe(300)
  })

  it('saves the session after every swing and lists it', async () => {
    const user = await start()
    await swing(user, 'Good swing')
    await swing(user, 'Good swing')
    const saved = JSON.parse(localStorage.getItem('putterlab.practice.sessions.v1')!)
    expect(saved).toHaveLength(1)
    expect(saved[0].swings).toBe(2)
    cleanup()
    render(<HistoryScreen />)
    expect(screen.getByRole('region', { name: 'Past sessions' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear history' }))
    expect(screen.queryByRole('region', { name: 'Past sessions' })).toBeNull()
    expect(screen.getByText('No sessions yet')).toBeInTheDocument()
  })
})

const roll = (m: number) => act(() => { usePractice.getState().simRoll(m) })

describe('Ladder drill', () => {
  it('climbs on a good roll and shows the next rung', async () => {
    const user = await start()
    await user.click(screen.getByLabelText('Ladder drill'))
    expect(screen.getByText(/Roll 1\.0 m/)).toBeInTheDocument()
    roll(1)
    expect(playClimb).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/Roll 2\.0 m/)).toBeInTheDocument()
    expect(screen.getByText(/Cleared. Up a rung./)).toBeInTheDocument()
  })

  it('plays long and short sounds, stays on the rung, and drops after three misses', async () => {
    const user = await start()
    await user.click(screen.getByLabelText('Ladder drill'))
    roll(1)
    roll(3)
    expect(sounds()).toEqual(['long'])
    expect(usePractice.getState().ladder.rung).toBe(1)
    roll(1)
    expect(sounds()).toEqual(['long', 'short'])
    roll(1)
    expect(usePractice.getState().ladder.rung).toBe(0)
  })

  it('finishes at the top rung', async () => {
    const user = await start()
    act(() => { useSettings.getState().set('ladderRungs', 2) })
    await user.click(screen.getByLabelText('Ladder drill'))
    roll(1)
    roll(2)
    expect(screen.getAllByText(/Ladder complete/).length).toBeGreaterThan(0)
    expect(playClimb).toHaveBeenLastCalledWith(true)
  })

  it('does not score free-practice faults in the ladder', async () => {
    const user = await start()
    await user.click(screen.getByLabelText('Ladder drill'))
    await swing(user, 'Face turned left')
    expect(sounds()).not.toContain('face')
    expect(usePractice.getState().swings).toBe(0)
  })
})

describe('Roll calibration', () => {
  it('fits the ratio from putts and saves it', async () => {
    const user = await start()
    act(() => { usePractice.getState().startCalibration() })
    roll(1); roll(2); roll(3); roll(1.5)
    const rows = usePractice.getState().calib
    expect(rows).toHaveLength(4)
    expect(sounds()).toEqual([])
    expect(usePractice.getState().swings).toBe(0)
    // The ball really rolls as a ratio of 1.5 would give.
    act(() => { for (const r of rows) usePractice.getState().setCalibRoll(r.id, rollDistanceM(r.headMs) * (1.5 / 1.65) ** 2) })
    let err: string | null = 'x'
    act(() => { err = usePractice.getState().applyCalibration() })
    expect(err).toBeNull()
    expect(tv('impactRatio')).toBeCloseTo(1.5, 1)
    expect(usePractice.getState().calibrating).toBe(false)
    void user
  })

  it('needs three putts with distances', async () => {
    await start()
    act(() => { usePractice.getState().startCalibration() })
    roll(1); roll(2)
    for (const r of usePractice.getState().calib) act(() => usePractice.getState().setCalibRoll(r.id, 1))
    let err: string | null = null
    act(() => { err = usePractice.getState().applyCalibration() })
    expect(err).toMatch(/at least 3/)
  })

  it('rejects a ratio outside the allowed range', async () => {
    await start()
    act(() => { usePractice.getState().startCalibration() })
    roll(1); roll(2); roll(3)
    for (const r of usePractice.getState().calib) act(() => usePractice.getState().setCalibRoll(r.id, 0.1))
    let err: string | null = null
    act(() => { err = usePractice.getState().applyCalibration() })
    expect(err).not.toBeNull()
    expect(tv('impactRatio')).toBe(1.65)
  })
})
