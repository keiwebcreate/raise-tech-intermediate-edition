import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Docker の PostgreSQL（compose.yaml の db）の中の psql に、SQL のファイルを流す。
// コンテナの中から接続するので、パスワードは要らない（性能テストの Gradle のタスクと同じやり方）
const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SQL_DIR = new URL('../sql/', import.meta.url)

export const E2E_DATABASE = 'sns_app_e2e'

export function runSql(file: string, database: string = E2E_DATABASE): string {
  const sql = readFileSync(new URL(file, SQL_DIR))
  return execFileSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'db',
      'psql',
      '-U',
      'sns_app_user',
      '-d',
      database,
      '-v',
      'ON_ERROR_STOP=1',
      '-q',
      '-f',
      '-',
    ],
    { cwd: REPO_ROOT, input: sql, encoding: 'utf8' },
  )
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
