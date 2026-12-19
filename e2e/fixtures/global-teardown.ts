import { cleanup } from './db.ts'

// テストを流し終えたら1回だけ動く（playwright.config.ts の globalTeardown）。
// e2euser_ の利用者を消す（その人の投稿・いいね・コメント・フォローも一緒に消える）
export default function globalTeardown(): void {
  cleanup()
  console.log('E2E のデータを消しました')
}
