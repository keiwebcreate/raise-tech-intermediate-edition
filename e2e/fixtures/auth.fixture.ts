import { test as base, request, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { apiOf, login } from './api.ts'
import { USERS, type UserName } from './users.ts'

// ログイン済みの画面（page）を渡すフィクスチャー（テストの準備）。講義と同じく storageState（Cookie を入れたファイル）を使い回す。
//
// ログインは「ワーカー（テストを流す係）ごと・利用者ごとに1回」にする（講義は「全体で最初に1回」）。
// このアプリのリフレッシュトークンは、1回使うと新しいものに入れ替わり、古いものをもう一度使うと
// 「盗まれた」とみなして、その人のログインをすべて消す（authentication.md 7.4）。
// 全体で1つのファイルを使い回すと、アクセストークンの期限（15分）を過ぎたところで、
// 別々のテストが同じ古いリフレッシュトークンを使ってしまい、途中からログアウトされる。
// ワーカーは1つのブラウザの分（数分）だけ動くので、15分を超えない

const AUTH_DIR = fileURLToPath(new URL('../auth/', import.meta.url))

type WorkerFixtures = {
  // 利用者の storageState のファイルの場所。そのワーカーで初めて呼ばれたときにログインする
  authState: (name: UserName) => Promise<string>
}

type TestFixtures = {
  // 画面と同じ Cookie で API を呼ぶ道具（準備・片付け用）
  api: ReturnType<typeof apiOf>
  // 別の利用者でログインした画面を開く（2人が要るテスト）
  pageAs: (name: UserName) => Promise<Page>
  // このテストで作る投稿・コメントに入れる目印。テストのあとに、目印の付いたアリスの投稿を消す
  marker: string
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  authState: [
    async ({}, use, workerInfo) => {
      mkdirSync(AUTH_DIR, { recursive: true })
      const files = new Map<UserName, Promise<string>>()
      await use((name) => {
        let file = files.get(name)
        if (!file) {
          file = (async () => {
            const path = `${AUTH_DIR}${workerInfo.project.name}-${workerInfo.parallelIndex}-${name}.json`
            const context = await request.newContext({ baseURL: workerInfo.project.use.baseURL })
            await login(context, USERS[name])
            await context.storageState({ path })
            await context.dispose()
            return path
          })()
          files.set(name, file)
        }
        return file
      })
    },
    { scope: 'worker' },
  ],

  // 最初からアリスでログインしている（講義の「デフォルトの storageState」）。
  // ログインしていない画面がほしいテストは test.use({ storageState: { cookies: [], origins: [] } }) で消す
  storageState: async ({ authState }, use) => {
    await use(await authState('alice'))
  },

  api: async ({ context }, use) => {
    await use(apiOf(context))
  },

  // そのブラウザ（project）の設定を引き継ぐ。スマホのまねなら、2人目の画面もスマホ（名乗り・指の操作・画面の細かさ）にする
  pageAs: async (
    { browser, authState, baseURL, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId },
    use,
  ) => {
    const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = []
    await use(async (name) => {
      const context = await browser.newContext({
        baseURL,
        viewport,
        userAgent,
        isMobile,
        hasTouch,
        deviceScaleFactor,
        locale,
        timezoneId,
        storageState: await authState(name),
      })
      contexts.push(context)
      return context.newPage()
    })
    for (const context of contexts) await context.close()
  },

  marker: async ({ api }, use, testInfo) => {
    const marker = `[e2e-${testInfo.testId.slice(0, 6)}]`
    await use(marker)
    // 片付け：アリスの新しい投稿のうち、目印の付いたもの（テストの中で作ったもの）を消す。
    // ログインしていないテストでは消すものがないので、何もしない
    const posts = await api.userPosts(USERS.alice.username).catch(() => [])
    for (const post of posts.filter((p) => p.content.includes(marker))) {
      await api.deletePost(post.id)
    }
  },
})

export { expect } from '@playwright/test'
