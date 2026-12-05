import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir:'tests', testMatch:'**/*.spec.ts', workers:2, timeout:30000, reporter:'list',
  use:{...devices['Desktop Chrome'],baseURL:process.env.MIXTAPE_BASE_URL || 'http://127.0.0.1:3000',
    launchOptions:process.env.MIXTAPE_CHROMIUM?{executablePath:process.env.MIXTAPE_CHROMIUM}:{},
    trace:'retain-on-failure', screenshot:'only-on-failure'},
  webServer:process.env.MIXTAPE_BASE_URL ? undefined : {command:'npm start',port:3000,reuseExistingServer:!process.env.CI,timeout:20000},
})
