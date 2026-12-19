import { seed } from './db.ts'

// テストを流す前に1回だけ動く（playwright.config.ts の globalSetup）。
// Playwright は先にサーバー（webServer）を起動するので、このときには Flyway がテーブルを作り終えている。
// データを入れ直す（前の回の残りも消える）。ログイン済みの状態は、ワーカーごとに auth.fixture.ts で作る
export default function globalSetup(): void {
  const result = seed()
  console.log(`E2E のデータを入れました：\n${result.trim()}`)
}
