// ない URL を開いたとき（S-09。screen-design.md 4章）。本物の画面の一覧（App.tsx）で確かめる
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.tsx'
import * as authApi from './features/auth/authApi.ts'
import { ME } from './test/render.tsx'

vi.mock('./features/auth/authApi.ts')
// タイムラインの中身（通信する）は、このテストでは見ない
vi.mock('./features/timeline/TimelinePage.tsx', () => ({ TimelinePage: () => <p>タイムラインの中身</p> }))

// ブラウザで URL を開いたのと同じ状態にしてから、アプリを描く
function openApp(url: string) {
  act(() => {
    window.history.pushState(null, '', url)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  render(<App />)
}

describe('ない URL を開いたとき（S-09）', () => {
  beforeEach(() => {
    vi.mocked(authApi.getMe).mockResolvedValue(ME)
  })

  it('「ページが見つかりません」を出し、URL はそのまま残す', async () => {
    openApp('/no-such-page')

    expect(await screen.findByRole('heading', { name: 'ページが見つかりません' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/no-such-page')
  })

  it('「ホームへ戻る」を押すと、タイムラインへ移る', async () => {
    openApp('/posts/3/no-such-page')

    await userEvent.click(await screen.findByRole('link', { name: 'ホームへ戻る' }))

    expect(screen.getByText('タイムラインの中身')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
  })

  it('ログインしていなければ、ログイン画面へ移す（A-04）', async () => {
    vi.mocked(authApi.getMe).mockRejectedValue(new Error('401'))
    openApp('/no-such-page')

    expect(await screen.findByRole('button', { name: 'ログイン' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
  })
})
