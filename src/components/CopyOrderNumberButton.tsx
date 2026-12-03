import { Check, Copy } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { m } from '#/paraglide/messages'

interface CopyOrderNumberButtonProps {
  orderNumber: string
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to legacy selection copy when clipboard API is rejected.
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    return false
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  textarea.style.pointerEvents = 'none'
  document.body.appendChild(textarea)
  textarea.select()

  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.body.removeChild(textarea)
  }
}

export function CopyOrderNumberButton({ orderNumber }: CopyOrderNumberButtonProps) {
  const [copied, setCopied] = useState(false)
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const buttonRef = useCallback((node: HTMLButtonElement | null) => {
    if (!node) return
    return () => {
      if (resetTimerRef.current !== null) {
        clearTimeout(resetTimerRef.current)
        resetTimerRef.current = null
      }
    }
  }, [])

  const handleCopy = async () => {
    const didCopy = await copyTextToClipboard(orderNumber)
    if (!didCopy) return

    setCopied(true)
    if (resetTimerRef.current !== null) {
      clearTimeout(resetTimerRef.current)
    }
    resetTimerRef.current = setTimeout(() => {
      setCopied(false)
      resetTimerRef.current = null
    }, 2000)
  }

  const label = copied ? m.order_number_copied() : m.order_number_copy()

  return (
    <span className='inline-flex items-center'>
      <button
        ref={buttonRef}
        type='button'
        onClick={() => void handleCopy()}
        aria-label={label}
        title={label}
        className='inline-flex size-11 items-center justify-center rounded-md border border-transparent text-text-secondary transition hover:border-border-default hover:bg-surface-inset hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-secondary sm:size-8'
      >
        {copied ? (
          <Check size={14} className='text-success' aria-hidden='true' />
        ) : (
          <Copy size={14} aria-hidden='true' />
        )}
      </button>
      <span className='sr-only' role='status' aria-live='polite'>
        {copied ? m.order_number_copied() : ''}
      </span>
    </span>
  )
}
