import { asc, isNull } from 'drizzle-orm'
import { db } from '#/db/index'
import { categories } from '#/db/schema'
import { getBaseUrl } from '../env.server'

/** Public top-level category summary included in /llms.txt. */
export interface LlmsCategory {
  name: string
  slug: string
  description: string | null
}

function normalizeDescription(description: string | null): string | null {
  if (!description) {
    return null
  }
  const normalized = description.replace(/\s+/g, ' ').trim()
  return normalized.length > 0 ? normalized : null
}

/**
 * Builds the /llms.txt Markdown index for AI crawlers and language models.
 *
 * Lists only public, unauthenticated storefront routes, top-level categories,
 * legal policies, and machine-readable indexes. Never includes private routes,
 * seller addresses, or personal data.
 */
export function buildLlmsTxt(baseUrl: string, topCategories: readonly LlmsCategory[]): string {
  const origin = baseUrl.replace(/\/+$/, '')

  const lines: string[] = [
    '# Eurtisan',
    '',
    '> European marketplace for independent creatives, artisans, and makers. EUR-first, GDPR-conscious, and established in France. Eurtisan connects buyers directly with European makers across physical handmade goods (no food or perishable items).',
    '',
    '## Marketplace',
    '',
    `- [Home](${origin}/): Featured handmade goods and independent European shops`,
    `- [Browse all categories](${origin}/category/all): Complete directory of marketplace categories`,
    `- [Search catalog](${origin}/search): Search handmade products by keyword, category, and price`,
    `- [About Eurtisan](${origin}/about): Mission, European maker standards, and platform overview`,
  ]

  if (topCategories.length > 0) {
    lines.push('', '## Categories', '')
    for (const category of topCategories) {
      const summary = normalizeDescription(category.description)
      const entry = summary
        ? `- [${category.name}](${origin}/category/${category.slug}): ${summary}`
        : `- [${category.name}](${origin}/category/${category.slug})`
      lines.push(entry)
    }
  }

  lines.push(
    '',
    '## Legal and policies',
    '',
    `- [Terms of Service](${origin}/terms): Marketplace terms, buyer rights, and seller obligations`,
    `- [Privacy Policy](${origin}/privacy): GDPR data handling, retention, and user rights`,
    `- [Cookie Policy](${origin}/cookies): Cookie categories and consent preferences`,
    `- [Legal Notice](${origin}/imprint): Company details and mandatory EU disclosures`,
    '',
    '## Machine-readable',
    '',
    `- [XML Sitemap](${origin}/sitemap.xml): Index of active public shops, products, and categories`,
    `- [Robots policy](${origin}/robots.txt): Crawler access rules`,
    '',
  )

  return lines.join('\n')
}

/**
 * Queries top-level public categories and renders the /llms.txt document.
 */
export async function generateLlmsTxt(): Promise<string> {
  const topCategories = await db
    .select({
      name: categories.name,
      slug: categories.slug,
      description: categories.description,
    })
    .from(categories)
    .where(isNull(categories.parentId))
    .orderBy(asc(categories.sortOrder), asc(categories.name))

  return buildLlmsTxt(getBaseUrl(), topCategories)
}
