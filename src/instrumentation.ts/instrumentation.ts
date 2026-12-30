// Next.js instrumentation — runs once when the server process boots.
// Used to start the automated email scheduler (inactivity sweeps) on the
// Node.js runtime only.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startScheduler } = await import('./lib/scheduler')
    startScheduler()
  }
}
