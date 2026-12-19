import { expect, type APIRequestContext, type BrowserContext } from '@playwright/test'
import { PASSWORD, type E2eUser } from './users.ts'

// テストの準備・片付けで、API を直接呼ぶ（画面を通すより速く、確実）。
// GET 以外は CSRF 対策のため、Cookie XSRF-TOKEN の値をヘッダー X-XSRF-TOKEN に付ける（アプリの決まり。画面は axios が付ける）

export type Post = { id: number; content: string; likeCount: number; liked: boolean }
export type Comment = { id: number; content: string; mine: boolean }

async function xsrfToken(request: APIRequestContext): Promise<string | undefined> {
  const state = await request.storageState()
  return state.cookies.find((cookie) => cookie.name === 'XSRF-TOKEN')?.value
}

async function xsrfHeader(request: APIRequestContext): Promise<Record<string, string>> {
  let token = await xsrfToken(request)
  if (!token) {
    // まだ CSRF の Cookie がなければ、もらう（ログイン前の /me は 401 だが、Cookie は付く）。もらい直すのは1回だけ
    await request.get('/api/auth/me')
    token = await xsrfToken(request)
  }
  if (!token) {
    throw new Error(
      'CSRF の Cookie（XSRF-TOKEN）をもらえませんでした。サーバーが e2e の設定で動いているかを確かめてください',
    )
  }
  return { 'X-XSRF-TOKEN': token }
}

// ログインする（Cookie は request に入る）。パスワードの照合は重いので、テストの準備では何度も呼ばない
export async function login(request: APIRequestContext, user: E2eUser): Promise<void> {
  const response = await request.post('/api/auth/login', {
    headers: await xsrfHeader(request),
    data: { email: user.email, password: PASSWORD },
  })
  if (response.status() !== 200) {
    throw new Error(
      `${user.username} でログインできませんでした（${response.status()}）。` +
        'サーバーが e2e の設定（DB sns_app_e2e）で動いているか、データが入っているか（npm run seed）を確かめてください',
    )
  }
}

export async function signup(request: APIRequestContext, user: E2eUser & { password: string }): Promise<void> {
  const response = await request.post('/api/auth/signup', {
    headers: await xsrfHeader(request),
    data: { email: user.email, username: user.username, displayName: user.displayName, password: user.password },
  })
  expect(response.status(), '新規登録').toBe(201)
}

// ブラウザの部屋（context）と同じ Cookie で API を呼ぶ道具
export function apiOf(context: BrowserContext) {
  const request = context.request

  async function send(method: 'put' | 'post' | 'delete', url: string, data?: unknown) {
    const response = await request[method](url, { headers: await xsrfHeader(request), data })
    expect(response.ok(), `${method.toUpperCase()} ${url} → ${response.status()}`).toBeTruthy()
    return response
  }

  return {
    async createPost(content: string): Promise<Post> {
      return (await (await send('post', '/api/posts', { content, media: [] })).json()) as Post
    },
    async deletePost(id: number): Promise<void> {
      const response = await request.delete(`/api/posts/${id}`, { headers: await xsrfHeader(request) })
      // すでにテストの中で消していれば 404。どちらでもよい
      expect([204, 404], `DELETE /api/posts/${id}`).toContain(response.status())
    },
    async userPosts(username: string): Promise<Post[]> {
      const response = await request.get(`/api/users/${username}/posts`)
      expect(response.ok()).toBeTruthy()
      return ((await response.json()) as { posts: Post[] }).posts
    },
    async unlike(postId: number): Promise<void> {
      await send('delete', `/api/posts/${postId}/like`)
    },
    async follow(username: string): Promise<void> {
      await send('put', `/api/users/${username}/follow`)
    },
    async unfollow(username: string): Promise<void> {
      await send('delete', `/api/users/${username}/follow`)
    },
    async createComment(postId: number, content: string): Promise<Comment> {
      return (await (await send('post', `/api/posts/${postId}/comments`, { content })).json()) as Comment
    },
    // 投稿への直接のコメント（最初の50件）のうち、自分のもので本文に text を含むものを消す
    async deleteMyComments(postId: number, text: string): Promise<void> {
      const response = await request.get(`/api/posts/${postId}/comments`)
      expect(response.ok()).toBeTruthy()
      const { comments } = (await response.json()) as { comments: Comment[] }
      for (const comment of comments.filter((c) => c.mine && c.content.includes(text))) {
        await send('delete', `/api/comments/${comment.id}`)
      }
    },
    async updateProfile(profile: { displayName: string; bio: string | null; iconKey: string | null }): Promise<void> {
      await send('put', '/api/users/me', profile)
    },
  }
}

// 「ボブの投稿 2 件目」のように、seed で入れた投稿を本文で探す
export async function findPost(context: BrowserContext, username: string, content: string): Promise<Post> {
  const post = (await apiOf(context).userPosts(username)).find((p) => p.content === content)
  if (!post) throw new Error(`${username} の投稿「${content}」が見つかりません（npm run seed を確かめてください）`)
  return post
}
