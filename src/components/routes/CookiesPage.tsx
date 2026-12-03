import { useCallback, useId, useRef, useState } from 'react'
import { Check, Cookie, ShieldCheck, ToggleLeft, ToggleRight } from 'lucide-react'
import LegalPageLayout from '#/components/LegalPageLayout'
import { Button } from '#/components/ui/button'
import { useAnalyticsConsent } from '#/hooks/use-analytics-consent'
import type { PublicOperatorProfile } from '#/lib/legal/operator'
import { m } from '#/paraglide/messages'

const LAST_UPDATED = '13 July 2026'

export interface CookiesPageProps {
  operator?: PublicOperatorProfile
}

function CookieToggle({
  title,
  description,
  checked,
  onChange,
  disabled,
  icon,
}: {
  title: string
  description: string
  checked: boolean
  onChange?: () => void
  disabled?: boolean
  icon: React.ReactNode
}) {
  const Icon = checked ? ToggleRight : ToggleLeft
  const baseId = useId()
  const headingId = `${baseId}-title`
  const descriptionId = `${baseId}-description`

  return (
    <div
      className={`flex items-start gap-4 rounded-xl border p-4 ${
        disabled
          ? 'border-border-subtle bg-surface-inset'
          : 'border-border-default bg-surface-default'
      }`}
    >
      <div
        className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
          disabled
            ? 'bg-surface-inset text-text-muted'
            : 'bg-accent-primary-subtle text-accent-primary'
        }`}
      >
        {icon}
      </div>
      <div className='min-w-0 flex-1'>
        <div className='flex items-center justify-between gap-3'>
          <h2 id={headingId} className='text-base font-semibold text-text-primary'>
            {title}
          </h2>
          <button
            type='button'
            role='switch'
            aria-checked={checked}
            aria-labelledby={headingId}
            aria-describedby={descriptionId}
            disabled={disabled}
            onClick={onChange}
            className={`inline-flex size-11 shrink-0 items-center justify-center rounded-lg transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-secondary focus-visible:ring-offset-2 ${
              disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:opacity-80'
            }`}
          >
            <Icon
              size={28}
              className={checked ? 'text-accent-primary' : 'text-text-muted'}
              aria-hidden='true'
            />
          </button>
        </div>
        <p id={descriptionId} className='mt-1 text-sm text-text-secondary'>
          {description}
        </p>
      </div>
    </div>
  )
}

export default function CookiesPage({ operator }: CookiesPageProps = {}) {
  const { consent, setConsent, isRequired } = useAnalyticsConsent()
  const [draftConsent, setDraftConsent] = useState<'granted' | 'denied' | null>(null)
  const [saved, setSaved] = useState(false)
  const savedTimerRef = useRef<number | null>(null)

  const clearSavedTimer = useCallback(() => {
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current)
      savedTimerRef.current = null
    }
  }, [])

  const sectionTimerRef = useCallback(
    (node: HTMLElement | null) => {
      if (!node) return
      return () => clearSavedTimer()
    },
    [clearSavedTimer],
  )

  const flashSaved = useCallback(() => {
    clearSavedTimer()
    setSaved(true)
    savedTimerRef.current = window.setTimeout(() => {
      savedTimerRef.current = null
      setSaved(false)
    }, 3000)
  }, [clearSavedTimer])

  const contactEmail = operator?.email || m.legal_contact_email()
  const sections = [
    { title: m.cookies_section_1_title(), text: m.cookies_section_1_text() },
    { title: m.cookies_section_2_title(), text: m.cookies_section_2_text() },
    { title: m.cookies_section_3_title(), text: m.cookies_section_3_text() },
    { title: m.cookies_section_4_title(), text: m.cookies_section_4_text() },
    { title: m.cookies_section_5_title(), text: m.cookies_section_5_text() },
    { title: m.cookies_section_6_title(), text: m.cookies_section_6_text() },
    { title: m.cookies_section_7_title(), text: m.cookies_section_7_text() },
    {
      title: m.cookies_section_8_title(),
      text: m.cookies_section_8_text({ email: contactEmail }),
    },
  ]

  const effectiveConsent = draftConsent ?? consent
  const analyticsEnabled = effectiveConsent === 'granted'
  const hasUnsavedChange = draftConsent !== null && draftConsent !== consent

  const handleToggleAnalytics = () => {
    setDraftConsent(analyticsEnabled ? 'denied' : 'granted')
    clearSavedTimer()
    setSaved(false)
  }

  const handleSave = () => {
    if (!isRequired || !draftConsent) return
    setConsent(draftConsent)
    setDraftConsent(null)
    flashSaved()
  }

  const handleAcceptAll = () => {
    if (!isRequired) return
    setConsent('granted')
    setDraftConsent(null)
    flashSaved()
  }

  const handleRejectAll = () => {
    if (!isRequired) return
    setConsent('denied')
    setDraftConsent(null)
    flashSaved()
  }

  const preferencesSection = (
    <section ref={sectionTimerRef} aria-label={m.cookies_kicker()}>
      <div className='space-y-4'>
        <CookieToggle
          title={m.cookies_section_3_title()}
          description={m.cookies_section_3_text()}
          checked={true}
          disabled={true}
          icon={<ShieldCheck size={18} aria-hidden='true' />}
        />
        <CookieToggle
          title={m.analytics_consent_title()}
          description={m.analytics_consent_description()}
          checked={analyticsEnabled}
          onChange={isRequired ? handleToggleAnalytics : undefined}
          disabled={!isRequired}
          icon={<Cookie size={18} aria-hidden='true' />}
        />
      </div>

      <div className='mt-6 flex flex-wrap items-center gap-3'>
        <Button type='button' onClick={handleAcceptAll} disabled={!isRequired}>
          {m.analytics_consent_accept()}
        </Button>
        <Button type='button' variant='secondary' onClick={handleRejectAll} disabled={!isRequired}>
          {m.analytics_consent_decline()}
        </Button>
        <Button
          type='button'
          variant='secondary'
          onClick={handleSave}
          disabled={!isRequired || !hasUnsavedChange}
        >
          {saved ? (
            <>
              <Check size={16} className='mr-1.5' aria-hidden='true' />
              {m.cookie_settings_saved()}
            </>
          ) : (
            m.cookie_settings_save()
          )}
        </Button>
      </div>

      <p className='mt-3 min-h-5 text-sm text-success' role='status'>
        {saved ? m.cookie_settings_saved_description() : ''}
      </p>
    </section>
  )

  return (
    <LegalPageLayout
      kicker={m.cookies_kicker()}
      title={m.cookies_title()}
      description={m.cookies_description()}
      lastUpdated={m.legal_last_updated({ date: LAST_UPDATED })}
      beforeSections={preferencesSection}
      sections={sections}
    />
  )
}
