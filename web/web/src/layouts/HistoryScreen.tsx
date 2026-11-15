import { History } from './PracticeScreen'
import { usePractice } from '../state/practiceStore'
import './settings.css'
import './practice.css'

export function HistoryScreen() {
  const n = usePractice((s) => s.history.length)
  return (
    <main className="pl-settings pl-practice">
      <header className="pl-set-top"><h1>History</h1></header>
      {n === 0 ? (
        <div className="pl-empty-card">
          <p className="pl-hero-word">No sessions yet</p>
          <p className="pl-set-explain">Your first practice session will appear here, with how many swings were in range and what went out most often.</p>
          <a className="pl-big pl-link" href="#/practice">Start practising</a>
        </div>
      ) : <History />}
      <p className="pl-set-meta"><a href="#/log">Open the log</a></p>
    </main>
  )
}
