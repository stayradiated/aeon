import { expect, test } from 'vitest'

import { pluralize } from './pluralize.js'

test('uses the singular for exactly one', () => {
  expect(pluralize(1, 'minute')).toBe('1 minute')
})

test('adds an s by default for other counts', () => {
  expect(pluralize(0, 'minute')).toBe('0 minutes')
  expect(pluralize(2, 'minute')).toBe('2 minutes')
})

test('uses the given plural form', () => {
  expect(pluralize(1, 'try', 'tries')).toBe('1 try')
  expect(pluralize(3, 'try', 'tries')).toBe('3 tries')
})
