import { getBaseUrl } from '../env.server'

/**
 * Builds the robots.txt content.
 *
 * Allows crawling of all public-facing routes. Disallows crawling of
 * private/functional routes: cart, checkout, account, notifications,
 * creator/studio dashboards, onboarding, admin, API, orders, disputes,
 * returns, invoices, and guest order access.
 */
export function buildRobotsTxt(): string {
  const baseUrl = getBaseUrl()
  const lines = [
    'User-agent: *',
    '',
    'Disallow: /account',
    'Disallow: /admin',
    'Disallow: /api',
    'Disallow: /cart',
    'Disallow: /checkout',
    'Disallow: /creator',
    'Disallow: /disputes',
    'Disallow: /guest-order-access',
    'Disallow: /invoices',
    'Disallow: /notifications',
    'Disallow: /orders',
    'Disallow: /returns',
    'Disallow: /sell/onboarding',
    'Disallow: /sell/status',
    'Disallow: /studio',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
    '',
  ]
  return lines.join('\n')
}
