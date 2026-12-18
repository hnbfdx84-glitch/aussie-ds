import { describe, expect, it } from 'vitest'
import { mergeProblemCategories } from './ticket-problem-category'

describe('mergeProblemCategories', () => {
  it('includes categories created in 管理分类 from remote aliases', () => {
    const list = mergeProblemCategories([
      { name: '退货换货', code: 'RETURN' } as never,
    ])
    expect(list.some((item) => item.value === 'RETURN' && item.label === '退货换货')).toBe(true)
  })
})
