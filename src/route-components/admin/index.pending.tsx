import { Skeleton } from '#/components/ui/skeleton'

export function AdminDashboardPending() {
  return (
    <div className='space-y-8'>
      <div>
        <Skeleton className='mb-2 size-9' />
        <Skeleton className='size-5' />
      </div>
      <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'>
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className='island-shell rounded-xl p-5'>
            <div className='flex items-center gap-5'>
              <Skeleton className='size-12 rounded-xl' />
              <div className='flex-1 space-y-2'>
                <Skeleton className='size-4' />
                <Skeleton className='size-8' />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className='grid grid-cols-1 gap-8 lg:grid-cols-2'>
        {[1, 2].map((n) => (
          <div key={n} className='island-shell rounded-xl p-5'>
            <Skeleton className='mb-4 size-6' />
            <Skeleton className='h-48 w-full' />
          </div>
        ))}
      </div>
      <div className='grid grid-cols-1 gap-8 lg:grid-cols-3'>
        {[1, 2, 3].map((n) => (
          <div key={n} className='island-shell rounded-xl p-5'>
            <Skeleton className='mb-4 size-6' />
            <div className='space-y-3'>
              {[1, 2, 3].map((m) => (
                <Skeleton key={m} className='h-16 w-full' />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
