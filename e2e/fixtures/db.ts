import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// SQL のファイルを psql に流す。
// - 手元：Docker の PostgreSQL（compose.yaml の db）の中の psql を使う。コンテナの中から接続するので、
//   パスワードは要らない（性能テストの Gradle のタスクと同じやり方）
// - CI（GitHub Actions）：DB はサービスコンテナで、compose は使わない。ランナーの psql から 5433 につなぐ（講義と同じ）。
//   パスワードは環境変数 SNS_DB_PASSWORD（CI 専用の値。.github/workflows/ci-e2e.yml）を PGPASSWORD で渡す
const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SQL_DIR = new URL('../sql/', import.meta.url)

export const E2E_DATABASE = 'sns_app_e2e'

const DB_USER = 'sns_app_user'

export function runSql(file: string, database: string = E2E_DATABASE): string {
  const sql = readFileSync(new URL(file, SQL_DIR))
  // 止まったら残りを流さない（ON_ERROR_STOP）・知らせを少なく（-q）・SQL は標準入力から（-f -）
  const psqlArgs = ['-U', DB_USER, '-d', database, '-v', 'ON_ERROR_STOP=1', '-q', '-f', '-']
  if (process.env.CI) {
    return execFileSync('psql', ['-h', 'localhost', '-p', '5433', ...psqlArgs], {
      input: sql,
      encoding: 'utf8',
      env: { ...process.env, PGPASSWORD: process.env.SNS_DB_PASSWORD },
    })
  }
  return execFileSync('docker', ['compose', 'exec', '-T', 'db', 'psql', ...psqlArgs], {
    cwd: REPO_ROOT,
    input: sql,
    encoding: 'utf8',
  })
}

// E2E テストの DB を作る（最初の1回だけ。あれば何もしない）。作る命令は、開発用の DB につないで出す
export function createDatabase(): string {
  return runSql('create-e2e-db.sql', 'sns_app')
}

export function seed(): string {
  return runSql('seed-e2e-data.sql')
}

export function cleanup(): string {
  return runSql('cleanup-e2e-data.sql')
}
