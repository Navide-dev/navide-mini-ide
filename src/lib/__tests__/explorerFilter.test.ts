import { describe, expect, it } from 'vitest'
import { buildFilterRows, matchSpan } from '../explorerFilter'

describe('Explorer filter rows', () => {
  it('shows matching files under their folders, folders first, all open', () => {
    const rows = buildFilterRows(['tests/cart.spec.ts', 'src/components/CartDrawer.vue', 'src/cart.ts'], 'cart')
    expect(rows.map((row) => [row.path, row.isDir, row.depth])).toEqual([
      ['src', true, 0],
      ['src/components', true, 1],
      ['src/components/CartDrawer.vue', false, 2],
      ['src/cart.ts', false, 1],
      ['tests', true, 0],
      ['tests/cart.spec.ts', false, 1],
    ])
  })

  it('marks where the text sits in each name, ignoring case', () => {
    const rows = buildFilterRows(['src/components/CartDrawer.vue'], 'cart')
    expect(rows.find((row) => row.name === 'CartDrawer.vue')?.match).toEqual([0, 4])
    expect(rows.find((row) => row.name === 'components')?.match).toBeNull()
    expect(matchSpan('my-cart.ts', ' CART ')).toEqual([3, 7])
  })

  it('lists a file once and skips empty paths', () => {
    expect(buildFilterRows(['a.ts', 'a.ts', ''], 'a')).toHaveLength(1)
  })
})
