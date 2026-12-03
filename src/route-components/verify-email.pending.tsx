import { Loader2 } from 'lucide-react'
import { AuthShell } from '#/components/auth/AuthShell'
import { m } from '#/paraglide/messages'

export function VerifyEmailPending() {
  return (
    <AuthShell title={m.verify_email_title()}>
      <div className='flex flex-col items-center justify-center gap-4 py-6' aria-live='polite'>
        <Loader2 className='size-6 animate-spin text-accent-primary' aria-hidden='true' />
        <p className='text-sm text-text-secondary'>{m.verify_email_pending()}</p>
      </div>
    </AuthShell>
  )
}
