import { execFileSync } from 'node:child_process'

// демо-данные — тем же скриптом, что npm run demo
export default function setup() {
  const port = process.env.E2E_PORT ?? '18472'
  execFileSync(process.execPath, ['--import', './scripts/ts-resolve.mjs', 'scripts/demo.ts'], {
    env: { ...process.env, VET_API: `http://127.0.0.1:${port}` }, stdio: 'inherit',
  })
}
