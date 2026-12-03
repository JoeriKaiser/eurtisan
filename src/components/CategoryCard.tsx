import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import { getCategoryIcon } from '#/lib/category-icons'
import { m } from '#/paraglide/messages'

// Artisans don't use generic grid cards with icons as decoration.
// But for category discovery on a marketplace, a visual shorthand
// helps buyers browse. We keep it restrained: one icon, one name,
// no superfluous description text.

interface CategoryCardProps {
  id: string
  name: string
  slug: string
  description?: string | null
  productCount?: number
  headingLevel?: 'h2' | 'h3'
}

export default function CategoryCard({
  name,
  slug,
  description,
  productCount,
  headingLevel = 'h3',
}: CategoryCardProps) {
  const Icon = getCategoryIcon(name) as LucideIcon
  const Heading = headingLevel

  return (
    <Link
      to='/category/$slug'
      params={{ slug }}
      className='group flex min-w-0 items-center gap-3 rounded-xl border border-border-default bg-surface-default p-4 shadow-sm transition-all duration-fast ease-out hover:-translate-y-0.5 hover:border-border-strong hover:shadow-md no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-secondary focus-visible:ring-offset-2'
    >
      <div className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-primary-subtle text-accent-primary transition-colors duration-fast group-hover:bg-accent-primary group-hover:text-text-on-primary'>
        <Icon size={19} strokeWidth={1.5} aria-hidden='true' />
      </div>
      <div className='min-w-0'>
        <Heading className='text-sm font-semibold text-text-primary'>{name}</Heading>
        {description ? (
          <p className='truncate text-xs text-text-muted'>{description}</p>
        ) : (
          <p className='text-xs text-text-muted'>
            {productCount !== undefined
              ? m.category_product_count({ count: productCount })
              : m.home_explore_collections()}
          </p>
        )}
      </div>
    </Link>
  )
}
