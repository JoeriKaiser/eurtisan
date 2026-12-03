// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import CookiesPage from './CookiesPage'

const mockSetConsent = vi.fn()
let mockConsentState: {
  consent: 'granted' | 'denied' | null
  setConsent: (value: 'granted' | 'denied') => void
  isRequired: boolean
} = {
  consent: null,
  setConsent: mockSetConsent,
  isRequired: true,
}

vi.mock('#/hooks/use-analytics-consent', () => ({
  useAnalyticsConsent: () => mockConsentState,
}))

vi.mock('#/paraglide/messages', () => ({
  m: {
    legal_toc_label: () => 'Table of contents',
    legal_toc_title: () => 'On this page',
    legal_contact_email: () => 'legal@eurtisan.eu',
    legal_last_updated: ({ date }: { date: string }) => `Last updated: ${date}`,
    cookies_kicker: () => 'Cookie Settings',
    cookies_title: () => 'Cookie Policy',
    cookies_description: () => 'Review essential browser storage and optional analytics.',
    cookies_section_1_title: () => 'Introduction',
    cookies_section_1_text: () => 'Intro copy.',
    cookies_section_2_title: () => 'What Are Cookies',
    cookies_section_2_text: () => 'Cookies copy.',
    cookies_section_3_title: () => 'Essential Cookies',
    cookies_section_3_text: () => 'Essential cookies copy.',
    cookies_section_4_title: () => 'Optional Analytics',
    cookies_section_4_text: () => 'Optional analytics copy.',
    cookies_section_5_title: () => 'Third-Party Cookies',
    cookies_section_5_text: () => 'Third-party copy.',
    cookies_section_6_title: () => 'Managing Cookies',
    cookies_section_6_text: () => 'Managing copy.',
    cookies_section_7_title: () => 'Changes',
    cookies_section_7_text: () => 'Changes copy.',
    cookies_section_8_title: () => 'Contact',
    cookies_section_8_text: ({ email }: { email: string }) => `Contact ${email}.`,
    analytics_consent_title: () => 'Analytics & Diagnostics',
    analytics_consent_description: () => 'Help improve storefront performance.',
    analytics_consent_accept: () => 'Accept all',
    analytics_consent_decline: () => 'Decline all',
    cookie_settings_save: () => 'Save preferences',
    cookie_settings_saved: () => 'Saved',
    cookie_settings_saved_description: () => 'Your cookie preferences have been saved.',
  },
}))

describe('CookiesPage', () => {
  beforeEach(() => {
    mockSetConsent.mockReset()
    mockConsentState = {
      consent: null,
      setConsent: mockSetConsent,
      isRequired: true,
    }
  })

  it('renders a single main landmark, a single h1, accessible switches, and zero axe violations', async () => {
    const { container } = render(<CookiesPage />)

    expect(container.querySelectorAll('main')).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(container.querySelectorAll('h3')).toHaveLength(0)

    const essentialSwitch = screen.getByRole('switch', { name: 'Essential Cookies' })
    expect(essentialSwitch.getAttribute('aria-checked')).toBe('true')
    expect((essentialSwitch as HTMLButtonElement).disabled).toBe(true)

    const analyticsSwitch = screen.getByRole('switch', { name: 'Analytics & Diagnostics' })
    expect(analyticsSwitch.getAttribute('aria-checked')).toBe('false')
    expect((analyticsSwitch as HTMLButtonElement).disabled).toBe(false)

    // Persistent status live region is mounted before any save occurs.
    expect(screen.getByRole('status').textContent).toBe('')

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it('toggles analytics preference and saves it with a status announcement', () => {
    render(<CookiesPage />)

    const analyticsSwitch = screen.getByRole('switch', { name: 'Analytics & Diagnostics' })
    const saveButton = screen.getByRole('button', { name: 'Save preferences' }) as HTMLButtonElement
    expect(saveButton.disabled).toBe(true)

    fireEvent.click(analyticsSwitch)
    expect(analyticsSwitch.getAttribute('aria-checked')).toBe('true')
    expect(saveButton.disabled).toBe(false)

    fireEvent.click(saveButton)
    expect(mockSetConsent).toHaveBeenCalledWith('granted')
    expect(screen.getByRole('status').textContent).toBe('Your cookie preferences have been saved.')
  })

  it('disables consent controls when consent is not required (e.g. Do Not Track)', () => {
    mockConsentState = {
      consent: 'denied',
      setConsent: mockSetConsent,
      isRequired: false,
    }

    render(<CookiesPage />)

    expect(
      (screen.getByRole('switch', { name: 'Analytics & Diagnostics' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
    expect((screen.getByRole('button', { name: 'Accept all' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
    expect(
      (screen.getByRole('button', { name: 'Decline all' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })
})
