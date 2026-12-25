import { spawnSync } from 'node:child_process'

// Set the mode for the child process on Windows and other development systems.
const result = spawnSync(process.execPath, ['--test', 'tests/shift.test.mjs'], {
  stdio: 'inherit',
  env: { ...process.env, JUEGO_OFFLINE: '1' },
})
if (result.error) throw result.error
process.exit(result.status ?? 1)
