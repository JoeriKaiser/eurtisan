import { beforeEach, describe, expect, it } from 'vitest'
import { clearTestTables } from '#/test/cleanup'
import { createCategory } from '#/test/factories'
import { buildLlmsTxt, generateLlmsTxt } from './llms-txt.server'

beforeEach(async () => {
  await clearTestTables()
})

describe('buildLlmsTxt', () => {
  it('renders public marketplace, category, policy, and machine-readable links', () => {
    const content = buildLlmsTxt('https://eurtisan.eu/', [
      {
        name: 'Ceramics & Pottery',
        slug: 'ceramics-pottery',
        description: 'Wheel-thrown stoneware\n and hand-built vessels.',
      },
      {
        name: 'Woodwork',
        slug: 'woodwork',
        description: null,
      },
    ])

    expect(content).toContain('# Eurtisan')
    expect(content).toContain('- [Home](https://eurtisan.eu/)')
    expect(content).toContain('- [Browse all categories](https://eurtisan.eu/category/all)')
    expect(content).toContain('- [Search catalog](https://eurtisan.eu/search)')
    expect(content).toContain('- [About Eurtisan](https://eurtisan.eu/about)')
    expect(content).toContain(
      '- [Ceramics & Pottery](https://eurtisan.eu/category/ceramics-pottery): Wheel-thrown stoneware and hand-built vessels.',
    )
    expect(content).toContain('- [Woodwork](https://eurtisan.eu/category/woodwork)\n')
    expect(content).toContain('- [Terms of Service](https://eurtisan.eu/terms)')
    expect(content).toContain('- [Privacy Policy](https://eurtisan.eu/privacy)')
    expect(content).toContain('- [Cookie Policy](https://eurtisan.eu/cookies)')
    expect(content).toContain('- [Legal Notice](https://eurtisan.eu/imprint)')
    expect(content).toContain('- [XML Sitemap](https://eurtisan.eu/sitemap.xml)')
    expect(content.endsWith('\n')).toBe(true)
  })

  it('omits the Categories section when no top-level categories exist', () => {
    const content = buildLlmsTxt('https://eurtisan.eu', [])

    expect(content).not.toContain('## Categories')
  })

  it('excludes private and auth-gated routes', () => {
    const content = buildLlmsTxt('https://eurtisan.eu', [
      { name: 'Textiles', slug: 'textiles', description: 'Woven goods' },
    ])

    for (const privatePath of [
      '/account',
      '/admin',
      '/api',
      '/cart',
      '/checkout',
      '/creator',
      '/disputes',
      '/guest-order-access',
      '/invoices',
      '/notifications',
      '/orders',
      '/returns',
      '/sell',
      '/studio',
    ]) {
      expect(content).not.toContain(`(${`https://eurtisan.eu${privatePath}`}`)
    }
  })
})

describe('generateLlmsTxt', () => {
  it('lists only top-level categories ordered by sortOrder then name', async () => {
    const parentB = await createCategory({
      name: 'Woodwork',
      slug: 'woodwork',
      description: 'Carved timber pieces',
      sortOrder: 2,
    })
    await createCategory({
      name: 'Ceramics',
      slug: 'ceramics',
      description: 'Stoneware and porcelain',
      sortOrder: 1,
    })
    await createCategory({
      name: 'Wooden Bowls',
      slug: 'wooden-bowls',
      description: 'Subcategory that should not appear at top level',
      parentId: parentB.id,
      sortOrder: 0,
    })

    const content = await generateLlmsTxt()

    expect(content).toContain('/category/ceramics')
    expect(content).toContain('/category/woodwork')
    expect(content).not.toContain('/category/wooden-bowls')
    expect(content.indexOf('/category/ceramics')).toBeLessThan(
      content.indexOf('/category/woodwork'),
    )
  })
})
