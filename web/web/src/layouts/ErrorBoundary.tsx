import { Component, type ErrorInfo, type ReactNode } from 'react'
import { log } from '../lib/log'

interface Props { children: ReactNode }
interface State { error: Error | null }

/** A screen that throws must not blank the app. The error is logged and the golfer can reload or send the log. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }
  static getDerivedStateFromError(error: Error): State { return { error } }
  componentDidCatch(error: Error, info: ErrorInfo): void {
    log.error('ui', 'screen crashed', { err: error, stack: (info.componentStack ?? '').split('\n').slice(0, 4).join(' | ') })
  }
  render(): ReactNode {
    if (!this.state.error) return this.props.children
    return (
      <main className="pl-settings" role="alert">
        <h1>Something went wrong</h1>
        <p className="pl-set-explain">The screen stopped. Your saved sessions and settings are safe. Reload to carry on. If it happens again, open the log and send it.</p>
        <div className="pl-set-actions">
          <button type="button" className="pl-big" onClick={() => { this.setState({ error: null }) }}>Try again</button>
          <button type="button" className="pl-set-reset" onClick={() => { window.location.hash = '#/log'; this.setState({ error: null }) }}>Open the log</button>
          <button type="button" className="pl-set-reset" onClick={() => window.location.reload()}>Reload the app</button>
        </div>
      </main>
    )
  }
}
