import { expect, it } from 'vitest'
import * as design from './index.ts'

it('re-exports every module', () => {
  expect(Object.keys(design).sort()).toEqual([
    'catalogue',
    'check',
    'directionCss',
    'formatCheck',
    'init',
    'parseDesignMd',
    'plan',
    'see',
    'theme',
  ])
})
