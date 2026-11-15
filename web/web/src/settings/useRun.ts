import { useSession } from '../state/sessionStore'
import { sessionParams } from './apply'
import { useSettings } from './store'

/** Session options from the current settings. Also records that the settings in force were used. */
export function useRun() {
  const loadDemo = useSession((s) => s.loadDemo)
  const startLive = useSession((s) => s.startLive)
  const markLoaded = useSettings((s) => s.markLoaded)
  const opts = () => ({ n: 12, seed: 3, ...sessionParams(useSettings.getState().values) })
  return {
    load: () => { void loadDemo(opts()); markLoaded() },
    live: () => { startLive(opts()); markLoaded() },
  }
}
