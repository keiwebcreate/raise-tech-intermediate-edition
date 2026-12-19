import type { Page } from '@playwright/test'
import { findPost } from '../fixtures/api.ts'
import { USERS } from '../fixtures/users.ts'

// アクセシビリティ・横幅のテストで見る画面（講義の a11y.spec.ts の対象：ログイン・登録・ホーム・投稿詳細・プロフィール・検索）。
// open：画面を開き、中身（API の返事）が出るまで待つ
export type TargetPage = { name: string; guest: boolean; open: (page: Page) => Promise<void> }

export const TARGET_PAGES: TargetPage[] = [
  {
    name: 'ログイン',
    guest: true,
    open: async (page) => {
      await page.goto('/login')
      await page.getByRole('button', { name: 'ログイン', exact: true }).waitFor()
    },
  },
  {
    name: '新規登録',
    guest: true,
    open: async (page) => {
      await page.goto('/signup')
      await page.getByRole('button', { name: '登録する' }).waitFor()
    },
  },
  {
    name: 'タイムライン',
    guest: false,
    open: async (page) => {
      await page.goto('/')
      await page.getByRole('article').first().waitFor()
    },
  },
  {
    name: '投稿の詳細',
    guest: false,
    open: async (page) => {
      // コメント・いいねの付いた投稿（seed のボブの投稿1件目）
      const post = await findPost(page.context(), USERS.bob.username, 'ボブの投稿 1 件目')
      await page.goto(`/posts/${post.id}`)
      await page.getByRole('region', { name: 'コメント' }).getByRole('listitem').first().waitFor()
    },
  },
  {
    name: 'プロフィール',
    guest: false,
    open: async (page) => {
      await page.goto(`/users/${USERS.bob.username}`)
      await page.getByRole('article').first().waitFor()
    },
  },
  {
    name: 'ユーザー検索',
    guest: false,
    open: async (page) => {
      await page.goto('/search?q=e2e')
      await page.getByRole('list', { name: '検索結果' }).getByRole('listitem').first().waitFor()
    },
  },
]
