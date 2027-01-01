import { describe, expect, it } from 'vitest'
import { getErrorMessage } from '../src/utils/errors'

describe('getErrorMessage', () => {
  it('returns the message from a plain Supabase error object', () => {
    expect(getErrorMessage({ message: 'Group name already exists' })).toBe(
      'Group name already exists',
    )
  })

  it('uses the supplied fallback when no message is available', () => {
    expect(getErrorMessage({ code: 'PGRST116' }, 'Unable to load data')).toBe('Unable to load data')
  })
})
