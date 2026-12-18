import {describe, expect, it} from 'vitest'
import {normalizePolicyHtml} from './policyHtml'

describe('normalizePolicyHtml', () => {
  it('turns non-breaking spaces into normal spaces', () => {
    const html = '<p>1.1&nbsp;Welcome&nbsp;to&nbsp;<a href="https://ausdropship.com.au">site</a></p>'
    expect(normalizePolicyHtml(html)).toBe('<p>1.1 Welcome to <a href="https://ausdropship.com.au">site</a></p>')
  })

  it('covers numeric and unicode non-breaking spaces', () => {
    expect(normalizePolicyHtml('A&#160;B&#xA0;C\u00A0D')).toBe('A B C D')
  })
})
