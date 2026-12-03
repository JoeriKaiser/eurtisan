import { Link } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { buttonVariants } from '#/components/ui/button'
import { m } from '#/paraglide/messages'

export function BuyerOrderDetailError({ error }: ErrorComponentProps) {
  return (
    <main className='page-wrap px-4 pb-16 pt-14'>
      <div className='mx-auto max-w-3xl text-center'>
        <p className='text-text-secondary'>{m.orders_error()}</p>
        <p className='mt-2 text-sm text-text-muted'>
          {error instanceof Error ? error.message : String(error)}
        </p>
        <Link
          to='/orders'
          className={buttonVariants({ variant: 'secondary', className: 'mt-4 no-underline' })}
        >
          {m.orders_back_to_list()}
        </Link>
      </div>
    </main>
  )
}
