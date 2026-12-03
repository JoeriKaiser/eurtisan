import { m } from '#/paraglide/messages'

export function UnsubscribePending() {
  return (
    <main className='page-wrap px-4 py-12' aria-live='polite'>
      <div className='mx-auto max-w-xl space-y-6 text-center'>
        <h1 className='display-title text-2xl font-semibold text-text-primary'>
          {m.unsubscribe_loading_title()}
        </h1>
        <p className='text-text-secondary'>{m.unsubscribe_loading_description()}</p>
      </div>
    </main>
  )
}
