// テストで使う利用者（sql/seed-e2e-data.sql で入れる。講義と同じ3人）

// パスワードはみな同じ。E2E の DB（sns_app_e2e）だけに入る、試し用の値（本番・開発の利用者のものではない）
export const PASSWORD = 'E2eTestPass1'

export type E2eUser = { username: string; email: string; displayName: string }

function user(username: string, displayName: string): E2eUser {
  return { username, email: `${username}@example.com`, displayName }
}

export const USERS = {
  alice: user('e2euser_alice', 'E2E アリス'),
  bob: user('e2euser_bob', 'E2E ボブ'),
  charlie: user('e2euser_charlie', 'E2E チャーリー'),
} as const

export type UserName = keyof typeof USERS

// 新規登録のテストで作る人。名前の頭を e2euser_ にして、片付け（cleanup-e2e-data.sql）で一緒に消えるようにする。
// ユーザー名は15文字まで（e2euser_ の8文字＋7文字）。時刻から作るので、流すたびに違う名前になる
export function newUser(): E2eUser & { password: string } {
  const suffix = (Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(-7)
  return { ...user(`e2euser_${suffix}`, `E2E 新規 ${suffix}`), password: PASSWORD }
}
