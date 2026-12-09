import { defineConfig } from '@playwright/test'

// e2e кабинета: демо-сервис в памяти (go/cmd/vetclinic-dev) отдаёт API и собранные экраны (web/dist), данные — scripts/demo.ts.
// Браузер — установленный Chrome (channel: chrome): скачивать браузеры Playwright не нужно.
//   npm run build && npm run e2e
const PORT = Number(process.env.E2E_PORT ?? 18472)
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  workers: 1,
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: 'chrome', locale: 'ru-RU', timezoneId: 'Europe/Moscow', screenshot: 'only-on-failure' },
  webServer: {
    command: `go run ./cmd/vetclinic-dev`,
    cwd: '../go',
    env: { VET_HTTP_ADDR: `127.0.0.1:${PORT}`, VET_WEB_DIR: '../web/dist' },
    url: `http://127.0.0.1:${PORT}/api/v1/openapi.json`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  globalSetup: './e2e/setup.ts',
})
