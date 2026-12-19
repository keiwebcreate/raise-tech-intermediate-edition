import { defineConfig, devices } from '@playwright/test'
import { fileURLToPath } from 'node:url'

// E2E テスト（Playwright）の設定（docs/e2e-testing.md）。
// 流す前に DB（docker compose up -d）だけ起動しておく。サーバーと画面は、下の webServer で Playwright が起動する
const BACKEND_DIR = fileURLToPath(new URL('../backend/', import.meta.url))
const FRONTEND_DIR = fileURLToPath(new URL('../frontend/', import.meta.url))
const GRADLE = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew'

// シナリオとアクセシビリティなどのテスト（性能のテストは別の project）
const FUNCTIONAL_TESTS = ['scenarios/**/*.spec.ts', 'quality/**/*.spec.ts']

export default defineConfig({
  testDir: '.',
  // 1つのテスト 30秒・expect（確かめ）10秒（講義と同じ）
  timeout: 30_000,
  expect: { timeout: 10_000 },
  // 1つずつ順に流す。ブラウザどうしで同じ利用者（アリスなど）のフォロー・いいねがぶつからないように
  fullyParallel: false,
  workers: 1,
  // やり直しは CI のときだけ（講義と同じ）。手元では 0 にして、ときどき落ちるテストを隠さない
  retries: process.env.CI ? 2 : 0,
  forbidOnly: Boolean(process.env.CI),
  // CI では github も足す（失敗したテストの場所が、PR の画面のファイルの行に出る）
  reporter: process.env.CI
    ? [['list'], ['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  globalSetup: './fixtures/global-setup.ts',
  globalTeardown: './fixtures/global-teardown.ts',

  use: {
    // 画面（本番用に作ったもの。vite preview）。/api は Spring Boot（8081）へ転送される
    baseURL: 'http://localhost:5174',
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    // 失敗したときだけ、画面の写真・動画・トレース（操作の記録）を残す（講義と同じ）
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
  },

  // 要件 N-02 の6つのブラウザ。npm test は chromium だけ、npm run test:all は6つすべて
  projects: [
    { name: 'chromium', testMatch: FUNCTIONAL_TESTS, use: { ...devices['Desktop Chrome'] } },
    { name: 'msedge', testMatch: FUNCTIONAL_TESTS, use: { ...devices['Desktop Edge'], channel: 'msedge' } },
    { name: 'firefox', testMatch: FUNCTIONAL_TESTS, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testMatch: FUNCTIONAL_TESTS, use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-safari', testMatch: FUNCTIONAL_TESTS, use: { ...devices['iPhone 15'] } },
    { name: 'mobile-chrome', testMatch: FUNCTIONAL_TESTS, use: { ...devices['Pixel 7'] } },
    // 画面の速さ（LCP・CLS は Chrome 系にしかないので Chrome だけ）。npm run test:perf
    { name: 'performance', testMatch: 'performance/**/*.perf.spec.ts', use: { ...devices['Desktop Chrome'] } },
  ],

  webServer: [
    {
      // サーバー：E2E 用の設定（DB sns_app_e2e。application-e2e.yml）。起動したら /api/auth/me が 401 を返す
      name: 'サーバー',
      command: `${GRADLE} bootRun --args=--spring.profiles.active=e2e`,
      cwd: BACKEND_DIR,
      url: 'http://localhost:8081/api/auth/me',
      // 開発用のサーバーが 8081 で動いていたら、使わずに止める（開発の DB で流さないため）
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      // 画面：本番用に作り（--mode e2e。CSP に S3Mock の住所を足しただけ）、vite preview で 5174 に出す
      name: '画面',
      command: 'npm run build -- --mode e2e && npx vite preview --mode e2e',
      cwd: FRONTEND_DIR,
      url: 'http://localhost:5174',
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
})
