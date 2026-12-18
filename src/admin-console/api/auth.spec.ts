import { beforeEach, describe, expect, it, vi } from 'vitest'
import request from '@/utils/request'
import { login } from './auth'

vi.mock('@/utils/request', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}))

describe('admin login', () => {
  beforeEach(() => {
    vi.mocked(request.post).mockReset()
  })

  it('sends the captcha verifyToken with the same login fields as the mall signin', async () => {
    vi.mocked(request.post).mockResolvedValue({
      data: { token: 'admin-token', tokenId: 'token-id' },
    })

    const result = await login({
      email: 'admin@example.com',
      password: 'secret',
      verifyToken: 'verify-token',
    })

    expect(request.post).toHaveBeenCalledWith(
      '/adminapi/login/signin',
      {
        username: 'admin@example.com',
        password: 'secret',
        loginType: 'password',
        verifyToken: 'verify-token',
      },
      { silent: true },
    )
    expect(result).toEqual({
      token: 'admin-token',
      tokenId: 'token-id',
      user: undefined,
    })
  })
})
