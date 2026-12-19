// npm run db:create・seed・cleanup から呼ぶ（e2e/package.json）
import { cleanup, createDatabase, seed } from '../fixtures/db.ts'

const commands: Record<string, () => string> = { create: createDatabase, seed, cleanup }
const name = process.argv[2] ?? ''
const command = commands[name]
if (!command) {
  console.error(`使い方：node scripts/db.ts ${Object.keys(commands).join('|')}`)
  process.exit(1)
}
console.log(command())
