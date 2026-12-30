import { runInactivitySweep } from '@/lib/email'

/**
 * Automated email scheduler.
 *
 * Started once per server process from src/instrumentation.ts. Runs an
 * initial inactivity sweep 45 seconds after boot, then every 30 minutes.
 * Each sweep sends gentle "we miss you" nudges to students inactive for
 * 3+ days (max twice a week per enrollment — a new nudge requires 3.5
 * days since the previous one).
 */

const INITIAL_DELAY_MS = 45_000
const SWEEP_INTERVAL_MS = 30 * 60 * 1000

let schedulerStarted = false

export function startScheduler(): void {
  if (schedulerStarted) return
  schedulerStarted = true

  console.log(
    `[SCHEDULER] Email scheduler started — initial inactivity sweep in ${INITIAL_DELAY_MS / 1000}s, then every ${SWEEP_INTERVAL_MS / 60000} minutes`
  )

  // Initial sweep shortly after boot
  setTimeout(() => {
    void runInactivitySweep().catch((error) =>
      console.error('[SCHEDULER] Initial inactivity sweep failed:', error)
    )
  }, INITIAL_DELAY_MS)

  // Recurring sweep every 30 minutes
  setInterval(() => {
    void runInactivitySweep().catch((error) =>
      console.error('[SCHEDULER] Scheduled inactivity sweep failed:', error)
    )
  }, SWEEP_INTERVAL_MS)
}
