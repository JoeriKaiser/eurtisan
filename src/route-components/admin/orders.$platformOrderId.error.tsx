import { AlertTriangle } from 'lucide-react'
import { Link, type ErrorComponentProps } from '@tanstack/react-router'
import { Button, buttonVariants } from '#/components/ui/button'
import { m } from '#/paraglide/messages'

export function AdminOrderDetailError({ error, reset }: ErrorComponentProps) {
  return (
    <div className='pb-16 pt-8 text-center'>
      <AlertTriangle size={48} className='mx-auto mb-4 text-error' aria-hidden='true' />
      <h1 className='mb-2 text-2xl font-semibold text-text-primary'>
        {m.admin_order_detail_error_load()}
      </h1>
      <p className='mb-6 text-text-secondary'>
        {error instanceof Error ? error.message : String(error)}
      </p>
      <div className='flex justify-center gap-3'>
        {reset && (
          <Button variant='secondary' onClick={reset}>
            {m.admin_orders_error_retry()}
          </Button>
        )}
        <Link
          to='/admin/orders'
          className={buttonVariants({ variant: 'secondary', className: 'no-underline' })}
        >
          {m.admin_orders_back_to_list()}
        </Link>
      </div>
    </div>
  )
}
