import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSettings } from '../settings/store'
import { reference, useAlign } from '../state/alignStore'
import { AlignScreen } from './AlignScreen'
import { VideoCapture } from './VideoCapture'

beforeEach(() => {
  window.localStorage.clear()
  useSettings.getState().resetAll()
  act(() => { useAlign.getState().reset(); useAlign.getState().setMode('align'); useAlign.getState().setUnits('m') })
})
afterEach(() => vi.unstubAllGlobals())

describe('AlignScreen', () => {
  it('defaults to alignment only, with put away chosen', () => {
    render(<AlignScreen />)
    expect(screen.getByRole('radio', { name: /Alignment only/ })).toBeChecked()
    expect(screen.queryByRole('region', { name: 'Video recorder' })).toBeNull()
  })
  it('lets the mode be chosen and remembers it', () => {
    render(<AlignScreen />)
    fireEvent.click(screen.getByRole('radio', { name: /Video only/ }))
    expect(screen.getByRole('region', { name: 'Video recorder' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Slope reading' })).toBeNull()
    expect(JSON.parse(window.localStorage.getItem('putterlab.align.v1') as string).mode).toBe('video')
    fireEvent.click(screen.getByRole('radio', { name: /^Both/ }))
    expect(screen.getByRole('region', { name: 'Slope reading' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Video recorder' })).toBeInTheDocument()
    expect(useAlign.getState().after).toBe('record')
  })
  it('shows the slope, aim and plan after a simulated reading', () => {
    render(<AlignScreen />)
    fireEvent.click(screen.getByText('Simulate a phone'))
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }))
    const res = screen.getByRole('region', { name: 'Result' })
    expect(res).toHaveTextContent('0.5% uphill')
    expect(res).toHaveTextContent('1.8% across, higher on the right')
    expect(res).toHaveTextContent(/Aim \d\.\d° right of the hole/)
    expect(res).toHaveTextContent(/Plays like/)
    expect(screen.getByRole('img', { name: /hole line leans/ })).toBeInTheDocument()
  })
  it('refuses a rocking phone and shows why', () => {
    render(<AlignScreen />)
    fireEvent.click(screen.getByText('Simulate a phone'))
    fireEvent.click(screen.getByRole('button', { name: 'Simulate a rocking phone' }))
    expect(screen.queryByRole('region', { name: 'Result' })).toBeNull()
  })
  it('records the tap, then offers put away and record', () => {
    render(<AlignScreen />)
    fireEvent.click(screen.getByText('Simulate a phone'))
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }))
    fireEvent.click(screen.getByRole('button', { name: 'Simulate a tap' }))
    expect(screen.getByText(/Tap recorded/)).toBeInTheDocument()
    expect(reference.captured).toBe(true)
    const put = screen.getByRole('button', { name: 'Put away' })
    const rec = screen.getByRole('button', { name: 'Record' })
    expect(put).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(rec)
    expect(screen.getByRole('region', { name: 'Video recorder' })).toBeInTheDocument()
  })
  it('asks for another tap when the tap moved the phone', () => {
    render(<AlignScreen />)
    fireEvent.click(screen.getByText('Simulate a phone'))
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }))
    fireEvent.click(screen.getByRole('button', { name: 'Simulate a tap that moves the phone' }))
    expect(screen.getByText(/moved the phone/)).toBeInTheDocument()
    expect(reference.captured).toBe(false)
  })
  it('flashes green only after the putter is held still inside the angle', () => {
    render(<AlignScreen />)
    fireEvent.click(screen.getByText('Simulate a phone'))
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }))
    fireEvent.click(screen.getByRole('button', { name: 'Simulate a tap' }))
    const box = screen.getByText('Back in position').closest('div.pl-pos') as HTMLElement
    expect(box.getAttribute('data-band')).toBe('out')
    fireEvent.click(screen.getByRole('button', { name: 'Hold still for a second' }))
    expect(box.getAttribute('data-band')).toBe('good')
    fireEvent.change(screen.getByLabelText('Simulated putter face angle'), { target: { value: '0.8' } })
    expect(box.getAttribute('data-band')).toBe('near')
    fireEvent.change(screen.getByLabelText('Simulated putter face angle'), { target: { value: '3' } })
    expect(box.getAttribute('data-band')).toBe('out')
    expect(screen.getByText(/Putter face is 3.0° left/)).toBeInTheDocument()
  })
  it('converts distance between metres and feet', () => {
    render(<AlignScreen />)
    expect(screen.getByLabelText('Putt distance')).toHaveValue(2)
    fireEvent.click(screen.getByRole('button', { name: 'ft' }))
    expect(screen.getByLabelText('Putt distance')).toHaveValue(6.6)
    fireEvent.change(screen.getByLabelText('Putt distance'), { target: { value: '10' } })
    expect(useSettings.getState().value('distanceM')).toBeCloseTo(3.05, 2)
  })
  it('reports an out-of-range distance', () => {
    render(<AlignScreen />)
    fireEvent.change(screen.getByLabelText('Putt distance'), { target: { value: '99' } })
    expect(screen.getByRole('alert')).toHaveTextContent(/Allowed range/)
  })
})

describe('VideoCapture', () => {
  const stubCamera = (fps: number | undefined) => {
    const track = { getSettings: () => ({ frameRate: fps }), stop: vi.fn() }
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: vi.fn().mockResolvedValue({ getVideoTracks: () => [track], getTracks: () => [track] }) } })
  }
  it('warns when the camera frame rate is too low for ball speed', async () => {
    stubCamera(30)
    render(<VideoCapture />)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Open camera' })) })
    expect(screen.getByText(/30 frames per second/)).toBeInTheDocument()
    expect(screen.getByText(/needs 120 or more/)).toBeInTheDocument()
  })
  it('stays quiet at a high frame rate', async () => {
    stubCamera(240)
    render(<VideoCapture />)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Open camera' })) })
    expect(screen.getByText(/240 frames per second/)).toBeInTheDocument()
    expect(screen.queryByText(/needs 120/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Start recording' })).toBeInTheDocument()
  })
  it('shows a camera error', async () => {
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(new Error('Permission denied')) } })
    render(<VideoCapture />)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Open camera' })) })
    expect(screen.getByRole('alert')).toHaveTextContent('Permission denied')
  })
})

describe('Multi point calibration', () => {
  const simulate = () => {
    if (!screen.queryByRole('button', { name: 'Run simulation' })) fireEvent.click(screen.getByText('Simulate a phone'))
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }))
  }
  const choose = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Calibration points' })).getByRole('button', { name }))
  beforeEach(() => { act(() => { useAlign.getState().setPoints('one') }) })

  it('defaults to one point and remembers the choice', () => {
    render(<AlignScreen />)
    const one = within(screen.getByRole('group', { name: 'Calibration points' })).getByRole('button', { name: '1 point' })
    expect(one).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('list', { name: 'Measuring points' })).toBeNull()
    choose('Multi point')
    expect(JSON.parse(window.localStorage.getItem('putterlab.align.v1') as string).points).toBe('multi')
    expect(screen.getByRole('list', { name: 'Measuring points' })).toBeInTheDocument()
  })
  it('warns that multi point suits longer putts', () => {
    render(<AlignScreen />)
    choose('Multi point')
    expect(screen.getByText(/suits putts longer than about 3.5 m/)).toBeInTheDocument()
    act(() => { useSettings.getState().set('distanceM', 6) })
    expect(screen.queryByText(/suits putts longer than about 3.5 m/)).toBeNull()
  })
  it('puts the points at the ball and 2 m from the hole', () => {
    render(<AlignScreen />)
    useSettings.getState().set('distanceM', 5)
    choose('Multi point')
    expect(screen.getByText(/Point 1: At the ball/)).toBeInTheDocument()
    expect(screen.getByText(/Point 2: 2 m from the hole/)).toBeInTheDocument()
    expect(screen.getByLabelText('Point 2 distance from the ball')).toHaveValue(3)
  })
  it('hides the start line and tap until the golfer is back at the ball', () => {
    render(<AlignScreen />)
    choose('Multi point')
    simulate()
    expect(screen.getByText(/Point stored/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Plan along the putt' })).toBeNull()
    simulate()
    const plan = screen.getByRole('region', { name: 'Plan along the putt' })
    expect(plan).toHaveTextContent(/Point 1, 0.0 m out/)
    expect(plan).toHaveTextContent(/Point 2, 0.5 m out/)
    expect(plan).toHaveTextContent(/One reading at the ball alone would aim/)
    expect(screen.queryByRole('img', { name: /hole line leans/ })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Tap' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'I am back at the ball' }))
    expect(screen.getByRole('img', { name: /hole line leans/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Tap' })).toBeInTheDocument()
  })
  it('aims further when the slope steepens towards the hole', () => {
    render(<AlignScreen />)
    choose('Multi point')
    simulate(); simulate()
    const { plan, ballOnlyPlan } = useAlign.getState()
    expect(plan?.aimRightDeg).toBeGreaterThan((ballOnlyPlan?.aimRightDeg ?? 99) + 0.2)
  })
  it('suggests a third point when the two readings differ, and takes it', () => {
    render(<AlignScreen />)
    choose('Multi point')
    simulate(); simulate()
    expect(screen.getByText(/A third reading near the middle/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add a third point' }))
    expect(screen.getByText(/Point 3: Middle, or the steepest spot/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Plan along the putt' })).toBeNull()
    simulate()
    expect(screen.getByRole('region', { name: 'Plan along the putt' })).toHaveTextContent(/Point 3/)
    expect(useAlign.getState().spots).toHaveLength(3)
  })
  it('measures a point again', () => {
    render(<AlignScreen />)
    choose('Multi point')
    simulate(); simulate()
    fireEvent.click(screen.getByRole('button', { name: 'Measure point 2 again' }))
    expect(screen.queryByRole('region', { name: 'Plan along the putt' })).toBeNull()
    expect(useAlign.getState().active).toBe(1)
  })
  it('keeps one-point mode unchanged: the lines show straight after the reading', () => {
    render(<AlignScreen />)
    simulate()
    expect(screen.getByRole('img', { name: /hole line leans/ })).toBeInTheDocument()
  })
  it('recomputes the plan when a point is moved', () => {
    render(<AlignScreen />)
    useSettings.getState().set('distanceM', 5)
    choose('Multi point')
    simulate(); simulate()
    const before = useAlign.getState().plan?.aimRightDeg
    fireEvent.change(screen.getByLabelText('Point 2 distance from the ball'), { target: { value: '1' } })
    expect(useAlign.getState().plan?.aimRightDeg).not.toBe(before)
  })
})
