import { createFileRoute } from '@tanstack/react-router'
import z from 'zod'
import { VerifyEmail } from '#/route-components/verify-email'
import { VerifyEmailPending } from '#/route-components/verify-email.pending'
import { guardOptionalAuth } from '#/lib/route-guards'
import { verifyEmailToken } from '#/lib/auth/verify-email'
import { createUtilityMeta } from '#/lib/seo'
import { m } from '#/paraglide/messages'

const verifyEmailSearchSchema = z.object({
  email: z.string().optional().catch(''),
  token: z.string().optional().catch(''),
  redirect: z.string().optional(),
})

export const Route = createFileRoute('/verify-email')({
  validateSearch: verifyEmailSearchSchema,
  beforeLoad: async () => guardOptionalAuth(),
  loaderDeps: ({ search: { token } }) => ({ token: token || undefined }),
  loader: async ({ deps }) => {
    if (!deps.token) return { status: 'idle' as const }
    try {
      const result = await verifyEmailToken({ data: { token: deps.token } })
      return { status: result.success ? ('success' as const) : ('error' as const) }
    } catch {
      return { status: 'error' as const }
    }
  },
  head: () => {
    const utilityMeta = createUtilityMeta({
      title: `${m.verify_email_title()} | Eurtisan`,
    })
    return {
      ...utilityMeta,
      meta: [...utilityMeta.meta, { name: 'referrer', content: 'strict-origin-when-cross-origin' }],
    }
  },
  component: VerifyEmail,
  pendingComponent: VerifyEmailPending,
})
