import {
  createFileRoute,
  getRouteApi,
  Link,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import z from 'zod'
import HomePage from '#/components/HomePage'
import { buttonVariants } from '#/components/ui/button'
import { listCategories } from '#/lib/categories'
import { getFeaturedShops, getMarketplaceStats, listRecentProducts } from '#/lib/products'
import { getSellerShopsIfSignedIn } from '#/lib/sell-onboarding'
import { createPageMeta } from '#/lib/seo'
import { generateWebSiteJsonLd } from '#/lib/seo-structured-data'
import { hydrateQueryData } from '#/lib/hydrate-query'
import { queryKeys } from '#/lib/query-keys'
import { m } from '#/paraglide/messages'

const rootRoute = getRouteApi('__root__')

function HomeError({ error }: ErrorComponentProps) {
  const isDev = import.meta.env.DEV

  return (
    <main className='page-wrap px-4 py-20 text-center'>
      <h1 className='display-title mb-4 text-3xl font-semibold text-text-primary'>
        {m.checkout_error_generic()}
      </h1>
      <p className='mb-6 text-text-secondary'>
        {isDev ? (error instanceof Error ? error.message : String(error)) : m.error_unexpected()}
      </p>
      <Link to='/' className={buttonVariants({ variant: 'primary', className: 'no-underline' })}>
        {m.error_go_home()}
      </Link>
      {isDev && error instanceof Error && error.stack && (
        <pre className='mx-auto mt-6 max-w-2xl overflow-auto rounded-xl bg-surface-inset p-4 text-left text-xs text-text-secondary'>
          {error.stack}
        </pre>
      )}
    </main>
  )
}

const homeSearchSchema = z.object({
  accountDeleted: z.union([z.string(), z.number()]).optional(),
})

export const Route = createFileRoute('/')({
  validateSearch: homeSearchSchema,
  loader: async ({ context }) => {
    const [categories, products, shops, stats, sellerShops] = await Promise.all([
      listCategories({ data: {} }),
      listRecentProducts({ data: { limit: 12 } }),
      getFeaturedShops({ data: { limit: 6 } }),
      getMarketplaceStats(),
      getSellerShopsIfSignedIn().catch(() => []),
    ])
    hydrateQueryData(context.queryClient, queryKeys.categoriesList, categories)
    return { categories, products, shops, sellerShops, stats }
  },
  head: () => {
    // JSON-LD WebSite structured data
    const jsonLd = generateWebSiteJsonLd()

    const { meta, links, script } = createPageMeta({
      title: m.home_meta_title(),
      description: m.home_meta_description(),
      canonicalPath: '/',
      jsonLd,
    })
    return { meta, links, script }
  },
  component: Home,
  errorComponent: HomeError,
})

function Home() {
  const { categories, products, shops, sellerShops, stats } = Route.useLoaderData()
  const { user } = rootRoute.useLoaderData()
  const { accountDeleted } = Route.useSearch()
  return (
    <HomePage
      categories={categories}
      products={products}
      shops={shops}
      user={user}
      sellerShops={sellerShops}
      stats={stats}
      accountDeleted={String(accountDeleted) === '1'}
    />
  )
}
