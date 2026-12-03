import { Link, useRouter } from '@tanstack/react-router'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Download,
  ExternalLink,
  ImageOff,
  MapPin,
  MessageSquare,
  Package,
  ShoppingBag,
  Star,
  Truck,
  X,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { useCountdown, useReservationCountdown } from '#/hooks/useCountdown'
import { useAddToCart } from '#/lib/cart-hooks'
import { rebuildCartFromOrder, retryPayment } from '#/lib/checkout'
import { CopyOrderNumberButton } from '#/components/CopyOrderNumberButton'
import { Badge } from '#/components/ui/badge'
import { Button, buttonVariants } from '#/components/ui/button'
import {
  Dialog,
  DialogBackdrop,
  DialogDescription,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from '#/components/ui/primitives/dialog'
import { openDispute } from '#/lib/disputes'
import { getLocalizedErrorMessage } from '#/lib/error-mapping'
import { formatDateLong } from '#/lib/format-date'
import { getImageUrl } from '#/lib/image-url'
import type { OrderDetail, OrderItemDetail, OrderShopGroup, OrderStatus } from '#/lib/orders.server'
import { getOrderStatusLabel, statusBadgeVariant } from '#/lib/orders-ui'
import { formatPriceEUR } from '#/lib/pricing'
import { createReview } from '#/lib/reviews'
import type { ReviewableItem } from '#/lib/reviews.server'
import type { ReturnRequestSummary } from '#/lib/returns'
import { getCarrierTrackingUrl } from '#/lib/shipping'
import { isValidHttpUrl } from '#/lib/xss'
import { m } from '#/paraglide/messages'

function formatDate(date: Date): string {
  return formatDateLong(new Date(date))
}
function formatRemainingTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${minutes}:${secs.toString().padStart(2, '0')}`
}

function formatCarrierName(carrier: string): string {
  return carrier.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatTrackingStatus(status: string): string {
  const map: Record<string, string> = {
    label_created: 'Label created',
    in_transit: 'In transit',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered',
  }
  return map[status] ?? status
}

function trackingStatusColorClass(status: string): string {
  if (status === 'delivered') return 'text-success'
  if (status === 'out_for_delivery') return 'text-warning'
  if (status === 'in_transit') return 'text-accent-primary'
  if (status === 'label_created') return 'text-text-secondary'
  return 'text-text-secondary'
}

function isDisputeEligible(deliveredAt: Date | null): boolean {
  if (!deliveredAt) return false
  const daysSinceDelivery = (Date.now() - deliveredAt.getTime()) / (24 * 60 * 60 * 1000)
  return daysSinceDelivery <= 30
}

function getStatusProgress(status: OrderStatus): number {
  const steps: OrderStatus[] = [
    'pending_payment',
    'paid',
    'processing',
    'shipped',
    'delivered',
    'completed',
  ]
  const index = steps.indexOf(status)
  if (index === -1) return 0
  return ((index + 1) / steps.length) * 100
}

export interface BuyerOrderDetailPageProps {
  order: OrderDetail
  reviewableItems?: ReviewableItem[]
  returns?: ReturnRequestSummary[]
  backTo?: string
}

function BuyerOrderItemRow({
  item,
  canReorder,
  shopSlug,
}: {
  item: OrderItemDetail
  canReorder: boolean
  shopSlug?: string | null
}) {
  const addToCartMutation = useAddToCart()
  const [reorderStatus, setReorderStatus] = useState<'idle' | 'loading' | 'success' | 'error'>(
    'idle',
  )
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleBuyAgain = async () => {
    if (reorderStatus === 'loading') return
    setReorderStatus('loading')
    try {
      await addToCartMutation.mutateAsync({
        productId: item.productId,
        quantity: 1,
      })
      setReorderStatus('success')
    } catch {
      setReorderStatus('error')
    } finally {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      timeoutRef.current = setTimeout(() => setReorderStatus('idle'), 3500)
    }
  }

  return (
    <li className='flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-3'>
      <div className='flex flex-1 items-center gap-3'>
        <div className='flex size-12 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-inset'>
          {item.imageUrl ? (
            <img
              src={getImageUrl(item.imageUrl, { width: 96, format: 'webp' })}
              alt={item.productName}
              className='h-full w-full object-cover'
              loading='lazy'
            />
          ) : (
            <>
              <span className='sr-only'>{item.productName}</span>
              <ImageOff size={16} className='text-text-muted' aria-hidden='true' />
            </>
          )}
        </div>
        <div className='flex-1'>
          <p className='text-sm font-medium text-text-primary'>{item.productName}</p>
          <div className='flex items-center gap-2 text-xs text-text-secondary'>
            <span>
              {formatPriceEUR(item.unitPriceCents)} × {item.quantity}
            </span>
            {shopSlug && (
              <>
                <span aria-hidden='true'>·</span>
                <Link
                  to='/shops/$shopSlug'
                  params={{ shopSlug }}
                  className='font-medium text-accent-primary hover:underline'
                >
                  {m.product_visit_shop()}
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
      <div className='flex items-center justify-between gap-3 sm:justify-end'>
        <span className='text-sm font-medium text-text-primary'>
          {formatPriceEUR(item.totalCents)}
        </span>
        {canReorder && (
          <div className='flex items-center gap-2'>
            {reorderStatus === 'success' ? (
              <span className='inline-flex items-center gap-1 text-xs font-medium text-success'>
                <Check size={14} aria-hidden='true' />
                {m.cart_add_success()}
              </span>
            ) : reorderStatus === 'error' ? (
              <span className='text-xs font-medium text-error'>{m.cart_add_error()}</span>
            ) : (
              <Button
                type='button'
                variant='secondary'
                size='sm'
                onClick={() => void handleBuyAgain()}
                isLoading={reorderStatus === 'loading'}
                className='h-8 px-2.5 text-xs'
                aria-label={`${m.product_add_to_cart()}: ${item.productName}`}
              >
                <ShoppingBag size={12} aria-hidden='true' />
                {m.product_add_to_cart()}
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  )
}

const EMPTY_ITEMS: ReviewableItem[] = []

// eslint-disable-next-line
export default function BuyerOrderDetailPage({
  order,
  reviewableItems = EMPTY_ITEMS,
  returns = [],
  backTo = '/orders',
  // eslint-disable-next-line
}: BuyerOrderDetailPageProps) {
  const isCancelled = order.status === 'cancelled'
  const isPending = order.status === 'pending_payment'
  const remainingSeconds = useReservationCountdown(order.reservationExpiresAt)
  const cooldown = useCountdown()
  const [retryLoading, setRetryLoading] = useState(false)
  const [retryError, setRetryError] = useState<string | null>(null)

  const handleRetryPayment = async () => {
    if (cooldown.remaining > 0) return
    cooldown.start(15)
    setRetryLoading(true)
    setRetryError(null)
    try {
      const result = await retryPayment({ data: { platformOrderId: order.id } })
      if (result?.checkoutUrl) {
        window.location.href = result.checkoutUrl
        return
      }
      setRetryError(m.checkout_missing_url())
    } catch (err) {
      if (err instanceof Response) {
        const body = await err.json().catch(() => ({}))
        setRetryError(body.message || m.checkout_error_submit())
      } else {
        setRetryError(m.checkout_error_submit())
      }
    } finally {
      setRetryLoading(false)
    }
  }

  const handleRebuildCart = async () => {
    setRetryLoading(true)
    setRetryError(null)
    try {
      const result = await rebuildCartFromOrder({ data: { platformOrderId: order.id } })
      window.location.href = result.skipped > 0 ? '/cart?message=stock_changed' : '/cart'
    } catch {
      setRetryError(m.order_failed_rebuild_error())
      setRetryLoading(false)
    }
  }
  // eslint-disable-next-line
  const [reviews, setReviews] = useState<Record<string, ReviewableItem>>(() =>
    Object.fromEntries(reviewableItems.map((r) => [`${r.shopOrderId}-${r.productId}`, r])),
  )
  const router = useRouter()
  const [activeReviewItem, setActiveReviewItem] = useState<ReviewableItem | null>(null)
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const [comment, setComment] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const [activeDisputeShop, setActiveDisputeShop] = useState<OrderShopGroup | null>(null)
  const [disputeReason, setDisputeReason] = useState('item_not_received')
  const [disputeDescription, setDisputeDescription] = useState('')
  const [disputeConfirmed, setDisputeConfirmed] = useState(false)
  const [isDisputeSubmitting, setIsDisputeSubmitting] = useState(false)
  const [disputeError, setDisputeError] = useState<string | null>(null)
  const [openedDispute, setOpenedDispute] = useState<{
    disputeId: string
    shopOrderId: string
  } | null>(null)

  const handleOpenReview = (item: ReviewableItem) => {
    if (!item.isEligible || item.hasReview) return
    setRating(0)
    setHoverRating(0)
    setComment('')
    setSubmitError(null)
    setActiveReviewItem(item)
  }

  const handleOpenDispute = (shop: OrderShopGroup) => {
    const isDeliveredEligible = shop.status === 'delivered' && isDisputeEligible(shop.deliveredAt)
    const isNonDeliveryEligible = shop.nonDeliveryEligibility?.eligible === true
    if (!isDeliveredEligible && !isNonDeliveryEligible) return

    setDisputeReason('item_not_received')
    setDisputeDescription('')
    setDisputeConfirmed(false)
    setDisputeError(null)
    setActiveDisputeShop(shop)
  }

  const handleCloseDispute = () => {
    setActiveDisputeShop(null)
    setDisputeReason('item_not_received')
    setDisputeDescription('')
    setDisputeConfirmed(false)
    setDisputeError(null)
  }

  const handleSubmitDispute = async () => {
    const requiresNonDeliveryConfirmation = activeDisputeShop?.status !== 'delivered'
    if (
      !activeDisputeShop ||
      !disputeDescription.trim() ||
      (requiresNonDeliveryConfirmation && !disputeConfirmed)
    )
      return
    setIsDisputeSubmitting(true)
    setDisputeError(null)
    try {
      const result = await openDispute({
        data: {
          shopOrderId: activeDisputeShop.shopOrderId,
          reason: disputeReason,
          description: disputeDescription.trim(),
        },
      })
      setOpenedDispute({ disputeId: result.id, shopOrderId: activeDisputeShop.shopOrderId })
      router.invalidate()
      handleCloseDispute()
    } catch (err) {
      if (err instanceof Response) {
        const body = await err.json().catch(() => ({ message: 'Unknown error' }))
        const errorMsg = getLocalizedErrorMessage(body.code || body.message)
        setDisputeError(errorMsg || 'Failed to open dispute')
      } else {
        setDisputeError('Failed to open dispute')
      }
    } finally {
      setIsDisputeSubmitting(false)
    }
  }

  const handleCloseReview = () => {
    setActiveReviewItem(null)
    setRating(0)
    setHoverRating(0)
    setComment('')
    setSubmitError(null)
  }

  const handleSubmitReview = async () => {
    if (!activeReviewItem || rating < 1 || rating > 5) return
    setIsSubmitting(true)
    setSubmitError(null)
    try {
      await createReview({
        data: {
          shopOrderId: activeReviewItem.shopOrderId,
          productId: activeReviewItem.productId,
          rating,
          comment: comment.trim() || null,
        },
      })
      const key = `${activeReviewItem.shopOrderId}-${activeReviewItem.productId}`
      setReviews((prev) => ({
        ...prev,
        [key]: { ...prev[key], hasReview: true },
      }))
      handleCloseReview()
    } catch (err) {
      if (err instanceof Response) {
        const body = await err.json().catch(() => ({ message: 'Unknown error' }))
        setSubmitError(body.message || 'Failed to submit review')
      } else {
        setSubmitError('Failed to submit review')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className='page-wrap px-4 pb-16 pt-14'>
      <div className='mx-auto max-w-3xl'>
        <div className='mb-6'>
          <Link
            to={backTo as never}
            className='inline-flex items-center gap-1 text-sm text-text-secondary hover:text-text-primary no-underline'
          >
            <ArrowLeft size={16} aria-hidden='true' />
            {m.orders_back_to_list()}
          </Link>
        </div>

        <div className='mb-6 flex flex-wrap items-start justify-between gap-4'>
          <div>
            <h1 className='display-title text-2xl font-semibold text-text-primary sm:text-3xl'>
              {m.order_detail_title()}
            </h1>
            <div className='mt-1 flex items-center gap-1.5'>
              <p className='font-mono text-sm text-text-secondary'>
                {m.orders_order_number()}: {order.orderNumber}
              </p>
              <CopyOrderNumberButton orderNumber={order.orderNumber} />
            </div>
          </div>
          <Badge variant={statusBadgeVariant(order.status)}>
            {getOrderStatusLabel(order.status)}
          </Badge>
        </div>

        <div className='island-shell rounded-2xl p-6'>
          <div className='mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-border-default pb-4'>
            <div>
              <p className='text-sm text-text-secondary'>{m.order_detail_date()}</p>
              <p className='text-sm font-medium text-text-primary'>{formatDate(order.createdAt)}</p>
            </div>
            <div className='text-right'>
              <p className='text-sm text-text-secondary'>{m.order_detail_total()}</p>
              <p className='text-lg font-bold text-text-primary'>
                {formatPriceEUR(order.totalCents)}
              </p>
            </div>
          </div>

          {isPending && (
            <div className='mb-6 rounded-lg border border-warning/20 bg-warning-subtle p-4'>
              <div className='flex items-start gap-3'>
                {order.paymentInitiationFailed ? (
                  <AlertCircle
                    className='size-5 text-warning flex-shrink-0 mt-0.5'
                    aria-hidden='true'
                  />
                ) : (
                  <Clock className='size-5 text-warning flex-shrink-0 mt-0.5' aria-hidden='true' />
                )}
                <div className='flex-1'>
                  <p className='font-medium text-warning'>
                    {order.paymentInitiationFailed
                      ? 'Payment could not be started'
                      : m.order_pending_title()}
                  </p>
                  <p className='mt-1 text-sm text-text-secondary'>
                    {order.paymentInitiationFailed
                      ? remainingSeconds > 0
                        ? `Your items are held for ${formatRemainingTime(remainingSeconds)}. Please submit payment again.`
                        : 'Your inventory reservation has expired. Please rebuild your cart to continue.'
                      : remainingSeconds > 0
                        ? `We are awaiting payment confirmation. Your items are held for ${formatRemainingTime(remainingSeconds)}.`
                        : 'Your inventory reservation has expired. Please rebuild your cart to continue.'}
                  </p>
                  <div className='mt-3 flex flex-wrap items-center gap-3'>
                    {remainingSeconds > 0 && (
                      <Button
                        size='sm'
                        onClick={() => void handleRetryPayment()}
                        isLoading={retryLoading}
                        disabled={retryLoading || cooldown.remaining > 0}
                      >
                        {cooldown.remaining > 0
                          ? `Retry payment (${cooldown.remaining}s)`
                          : m.order_pending_retry_payment()}
                      </Button>
                    )}
                    {remainingSeconds === 0 && (
                      <Button
                        size='sm'
                        onClick={() => void handleRebuildCart()}
                        isLoading={retryLoading}
                      >
                        {m.order_failed_rebuild_cart()}
                      </Button>
                    )}
                  </div>
                  {retryError && (
                    <p className='mt-2 text-sm text-error' role='alert'>
                      {retryError}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {isCancelled && (
            <div className='mb-6 rounded-lg border border-error/20 bg-error-subtle p-4'>
              <p className='font-medium text-error'>{m.order_detail_cancelled()}</p>
              {order.cancelledAt && (
                <p className='mt-1 text-sm text-error/80'>
                  {m.order_detail_cancelled_at({ date: formatDate(order.cancelledAt) })}
                </p>
              )}
              {order.cancellationReason && (
                <p className='mt-1 text-sm text-error/80'>
                  {m.order_detail_cancellation_reason({ reason: order.cancellationReason })}
                </p>
              )}
              <div className='mt-3 flex flex-wrap items-center gap-3'>
                <Button size='sm' onClick={() => void handleRebuildCart()} isLoading={retryLoading}>
                  {m.order_failed_rebuild_cart()}
                </Button>
                <a
                  href={`mailto:support@eurtisan.eu?subject=Payment issue for order ${order.orderNumber}`}
                  className='inline-flex items-center gap-1 text-sm font-medium text-error underline-offset-2 hover:underline'
                >
                  {m.order_detail_contact_support()}
                </a>
              </div>
              {retryError && (
                <p className='mt-2 text-sm text-error' role='alert'>
                  {retryError}
                </p>
              )}
            </div>
          )}

          {/* Shipping Address */}
          <div className='mb-6 border-b border-border-default pb-4'>
            <h2 className='mb-2 flex items-center gap-2 text-sm font-semibold text-text-primary'>
              <MapPin size={16} aria-hidden='true' />
              {m.order_detail_shipping_address()}
            </h2>
            <address className='not-italic text-sm text-text-secondary'>
              <p className='text-text-primary'>{order.shippingAddress.name}</p>
              <p>{order.shippingAddress.street}</p>
              <p>
                {order.shippingAddress.postalCode} {order.shippingAddress.city}
              </p>
              <p>{order.shippingAddress.country}</p>
              {order.shippingAddress.pickupPoint && (
                <div className='mt-3 p-3 rounded-lg border border-accent-secondary/20 bg-surface-inset not-italic'>
                  <p className='text-[10px] font-bold text-accent-primary uppercase tracking-wider mb-1'>
                    Pick-up Point
                  </p>
                  <p className='font-semibold text-text-primary'>
                    {order.shippingAddress.pickupPoint.name}
                  </p>
                  <p className='text-xs text-text-secondary'>
                    {order.shippingAddress.pickupPoint.street}
                  </p>
                  <p className='text-xs text-text-secondary'>
                    {order.shippingAddress.pickupPoint.postalCode}{' '}
                    {order.shippingAddress.pickupPoint.city},{' '}
                    {order.shippingAddress.pickupPoint.country}
                  </p>
                  <p className='text-[10px] text-text-muted mt-1.5 font-mono'>
                    ID: {order.shippingAddress.pickupPoint.id}
                  </p>
                </div>
              )}
            </address>
          </div>

          <h2 className='mb-4 text-lg font-semibold text-text-primary'>{m.order_detail_items()}</h2>

          <div className='space-y-6'>
            {order.shops.map((shop) => (
              <section key={shop.shopOrderId} className='space-y-3'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  {shop.shopSlug ? (
                    <Link
                      to='/shops/$shopSlug'
                      params={{ shopSlug: shop.shopSlug }}
                      className='text-sm font-semibold text-text-primary hover:text-accent-primary hover:underline'
                    >
                      {shop.shopName}
                    </Link>
                  ) : (
                    <h3 className='text-sm font-semibold text-text-primary'>{shop.shopName}</h3>
                  )}
                  <Badge variant={statusBadgeVariant(shop.status)}>
                    {getOrderStatusLabel(shop.status)}
                  </Badge>
                </div>

                {/* Items list first so buyers see what they paid for above the fold */}
                <ul className='divide-y divide-border-subtle'>
                  {shop.items.map((item) => (
                    <BuyerOrderItemRow
                      key={item.id}
                      item={item}
                      shopSlug={shop.shopSlug}
                      canReorder={!isCancelled && !isPending}
                    />
                  ))}
                </ul>

                <div className='flex flex-wrap items-center gap-4 text-xs text-text-secondary'>
                  <span className='inline-flex items-center gap-1'>
                    <Truck size={14} aria-hidden='true' />
                    {shop.shippingMethod}: {formatPriceEUR(shop.shippingCostCents)}
                  </span>
                  {shop.invoiceNumber && (
                    <Link
                      to='/invoices/$invoiceId'
                      params={{ invoiceId: shop.invoiceNumber }}
                      className='inline-flex items-center gap-1 text-accent-primary font-semibold hover:underline print:hidden'
                    >
                      <Download size={12} aria-hidden='true' />
                      Invoice
                    </Link>
                  )}
                </div>

                {/* Progress indicator for non-terminal statuses */}
                {!['cancelled', 'refunded', 'disputed', 'delivered', 'completed'].includes(
                  shop.status,
                ) && (
                  <div className='space-y-1'>
                    <progress
                      className='block h-2 w-full overflow-hidden rounded-full bg-surface-inset accent-accent-primary [&::-webkit-progress-bar]:bg-surface-inset [&::-webkit-progress-value]:bg-accent-primary [&::-moz-progress-bar]:bg-accent-primary'
                      max={100}
                      value={Math.round(getStatusProgress(shop.status))}
                      aria-label={`${shop.shopName} order progress`}
                    />
                    <p className='text-xs text-text-muted'>
                      {Math.round(getStatusProgress(shop.status))}% {m.order_detail_shop_status()}
                    </p>
                  </div>
                )}

                {/* Tracking Information */}
                {shop.shippingLabels.length > 0 ? (
                  <div className='space-y-2'>
                    {shop.shippingLabels.map((label, idx) => (
                      <div
                        key={label.createdAt.getTime()}
                        className='rounded-lg border border-border-default bg-surface-inset p-3 space-y-2'
                      >
                        <div className='flex flex-wrap items-center justify-between gap-2'>
                          <div className='space-y-0.5'>
                            <p className='text-sm font-semibold text-text-primary'>
                              {formatCarrierName(label.carrier)}
                              {shop.shippingLabels.length > 1 && (
                                <span className='ml-1 text-xs font-normal text-text-muted'>
                                  (Package {idx + 1})
                                </span>
                              )}
                            </p>
                            {label.trackingNumber && (
                              <p className='text-xs text-text-secondary'>
                                {m.order_detail_tracking()}:{' '}
                                <span className='font-mono text-text-primary'>
                                  {label.trackingNumber}
                                </span>
                              </p>
                            )}
                          </div>
                          {label.trackingNumber &&
                            (() => {
                              const trackingUrl = getCarrierTrackingUrl(
                                label.carrier,
                                label.trackingNumber,
                              )
                              if (!trackingUrl) return null
                              return (
                                <a
                                  href={trackingUrl}
                                  target='_blank'
                                  rel='noopener noreferrer'
                                  className='inline-flex items-center gap-1 rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-medium text-white transition hover:bg-accent-primary/90'
                                >
                                  <ExternalLink size={12} aria-hidden='true' />
                                  {m.order_detail_track_package()}
                                </a>
                              )
                            })()}
                        </div>
                        {idx === 0 && shop.trackingStatus && (
                          <div className='flex items-center gap-2'>
                            <Package size={14} aria-hidden='true' className='text-text-muted' />
                            <span
                              className={`text-xs font-medium ${trackingStatusColorClass(shop.trackingStatus)}`}
                            >
                              {formatTrackingStatus(shop.trackingStatus)}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : shop.trackingNumber ? (
                  <div className='rounded-lg border border-border-default bg-surface-inset p-3 space-y-2'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <p className='text-xs text-text-secondary'>
                        {m.order_detail_tracking()}:{' '}
                        <span className='font-mono text-text-primary'>{shop.trackingNumber}</span>
                      </p>
                      {isValidHttpUrl(shop.trackingUrl) && (
                        <a
                          href={shop.trackingUrl}
                          target='_blank'
                          rel='noopener noreferrer'
                          className='inline-flex items-center gap-1 rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-medium text-white transition hover:bg-accent-primary/90'
                        >
                          <ExternalLink size={12} aria-hidden='true' />
                          {m.order_detail_track_package()}
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  ![
                    'cancelled',
                    'refunded',
                    'pending_payment',
                    'paid',
                    'delivered',
                    'completed',
                  ].includes(shop.status) && (
                    <div className='rounded-lg border border-border-default bg-surface-inset p-3'>
                      <p className='text-xs text-text-muted'>{m.order_detail_not_yet_shipped()}</p>
                    </div>
                  )
                )}

                <div className='flex justify-between text-sm'>
                  <span className='text-text-secondary'>{m.cart_shop_subtotal()}</span>
                  <span className='font-medium text-text-primary'>
                    {formatPriceEUR(shop.subtotalCents)}
                  </span>
                </div>
                {(shop.vatAmountCents > 0 || shop.shippingVatAmountCents > 0) && (
                  <div className='flex justify-between text-sm'>
                    <span className='text-text-secondary'>Includes VAT</span>
                    <span className='font-medium text-text-primary'>
                      {formatPriceEUR(shop.vatAmountCents + shop.shippingVatAmountCents)}
                    </span>
                  </div>
                )}

                {/* Review CTA for delivered/completed items */}
                {(shop.status === 'delivered' || shop.status === 'completed') && (
                  <div className='rounded-lg border border-border-default bg-surface-inset p-3'>
                    {shop.items.map((item) => {
                      const reviewKey = `${shop.shopOrderId}-${item.productId}`
                      const reviewable = reviews[reviewKey]
                      if (!reviewable) return null
                      return (
                        <div
                          key={item.id}
                          className='flex items-center justify-between gap-2 py-1.5 first:pt-0 last:pb-0'
                        >
                          <span className='text-sm text-text-secondary truncate'>
                            {item.productName}
                          </span>
                          {reviewable.hasReview ? (
                            <span className='inline-flex items-center gap-1 text-xs font-medium text-success'>
                              <Star size={14} fill='currentColor' aria-hidden='true' />
                              {m.review_submitted()}
                            </span>
                          ) : reviewable.isEligible ? (
                            <Button
                              variant='secondary'
                              size='sm'
                              onClick={() => handleOpenReview(reviewable)}
                            >
                              <Star size={14} className='mr-1' aria-hidden='true' />
                              {m.order_detail_review()}
                            </Button>
                          ) : (
                            <Button
                              variant='secondary'
                              size='sm'
                              disabled
                              title={m.order_detail_review_disabled_tooltip({
                                days: String(reviewable.daysRemaining ?? 0),
                              })}
                            >
                              <Star size={14} className='mr-1' aria-hidden='true' />
                              {m.order_detail_review_disabled({
                                date: reviewable.daysRemaining
                                  ? m.review_days_remaining({
                                      days: String(reviewable.daysRemaining),
                                    })
                                  : '',
                              })}
                            </Button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {(shop.status === 'delivered' || shop.status === 'completed') && (
                  <div className='flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3'>
                    <div>
                      <p className='text-sm font-medium text-text-primary'>
                        {m.return_order_help_title()}
                      </p>
                      <p className='mt-1 text-xs text-text-muted'>{m.return_order_help()}</p>
                    </div>
                    <div className='flex flex-wrap gap-2'>
                      {returns
                        .filter((request) => request.shopOrderId === shop.shopOrderId)
                        .map((request) => (
                          <Link
                            key={request.id}
                            to='/returns/$returnRequestId'
                            params={{ returnRequestId: request.id }}
                            className='inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-accent-primary no-underline hover:bg-accent-primary/5'
                          >
                            {m.return_view_request()}
                          </Link>
                        ))}
                      <Link
                        to='/orders/$platformOrderId/returns/new'
                        params={{ platformOrderId: order.id }}
                        search={{ shopOrderId: shop.shopOrderId }}
                        className={buttonVariants({
                          variant: 'secondary',
                          size: 'sm',
                          className: 'min-h-11 no-underline',
                        })}
                      >
                        <Package size={15} aria-hidden='true' />
                        {m.return_start_request()}
                      </Link>
                    </div>
                  </div>
                )}

                {(shop.status === 'delivered' ||
                  shop.nonDeliveryEligibility ||
                  shop.disputeId ||
                  openedDispute?.shopOrderId === shop.shopOrderId) && (
                  <div className='flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3'>
                    <div className='max-w-xl' aria-live='polite'>
                      {shop.nonDeliveryEligibility && shop.status !== 'delivered' && (
                        <>
                          <p className='text-sm font-medium text-text-primary'>
                            {shop.nonDeliveryEligibility.eligible
                              ? m.order_non_delivery_eligible()
                              : shop.nonDeliveryEligibility.eligibleAt
                                ? m.order_non_delivery_eligible_date({
                                    date: formatDate(shop.nonDeliveryEligibility.eligibleAt),
                                  })
                                : m.order_non_delivery_unavailable()}
                          </p>
                          <p className='mt-1 text-xs text-text-muted'>
                            {m.order_non_delivery_evidence_guidance()}
                          </p>
                        </>
                      )}
                    </div>
                    {shop.disputeId ? (
                      <Link
                        to='/disputes/$disputeId'
                        params={{ disputeId: shop.disputeId }}
                        className='inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-accent-secondary transition-colors hover:bg-accent-secondary-subtle hover:text-accent-secondary-hover no-underline'
                      >
                        <MessageSquare size={14} aria-hidden='true' />
                        {m.order_detail_view_dispute()}
                      </Link>
                    ) : openedDispute?.shopOrderId === shop.shopOrderId ? (
                      <Link
                        to='/disputes/$disputeId'
                        params={{ disputeId: openedDispute.disputeId }}
                        className='inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-accent-secondary transition-colors hover:bg-accent-secondary-subtle hover:text-accent-secondary-hover no-underline'
                      >
                        <MessageSquare size={14} aria-hidden='true' />
                        {m.order_detail_view_dispute()}
                      </Link>
                    ) : shop.status === 'delivered' ? (
                      isDisputeEligible(shop.deliveredAt) ? (
                        <Button
                          variant='ghost'
                          size='sm'
                          onClick={() => handleOpenDispute(shop)}
                          className='text-error hover:bg-error/5 hover:text-error'
                        >
                          <AlertTriangle size={14} className='mr-1' aria-hidden='true' />
                          {m.order_detail_open_dispute()}
                        </Button>
                      ) : (
                        <Button
                          variant='ghost'
                          size='sm'
                          disabled
                          title={m.order_detail_dispute_disabled_tooltip()}
                          className='text-text-muted'
                        >
                          <AlertTriangle size={14} className='mr-1' aria-hidden='true' />
                          {m.order_detail_open_dispute()}
                        </Button>
                      )
                    ) : shop.nonDeliveryEligibility?.eligible ? (
                      <Button variant='secondary' size='sm' onClick={() => handleOpenDispute(shop)}>
                        <AlertTriangle size={14} className='mr-1' aria-hidden='true' />
                        {m.order_detail_open_dispute()}
                      </Button>
                    ) : null}
                  </div>
                )}
              </section>
            ))}
          </div>

          <div className='mt-6 border-t border-border-default pt-6 text-center'>
            <Link
              to='/category/all'
              className={buttonVariants({ size: 'lg', className: 'no-underline' })}
            >
              {m.order_success_continue_shopping()}
            </Link>
          </div>
        </div>
      </div>

      {/* Review Modal */}
      <Dialog
        open={activeReviewItem !== null}
        onOpenChange={(open) => !open && handleCloseReview()}
      >
        <DialogPortal>
          <DialogBackdrop />
          <DialogPopup className='max-w-md'>
            <div className='flex items-center justify-between'>
              <DialogTitle>{m.review_modal_title()}</DialogTitle>
              <button
                type='button'
                onClick={handleCloseReview}
                className='rounded-lg p-1 text-text-muted transition-colors hover:bg-bg-inset hover:text-text-primary'
                aria-label={m.review_modal_close()}
              >
                <X size={18} aria-hidden='true' />
              </button>
            </div>
            <DialogDescription>{m.review_modal_description()}</DialogDescription>

            {activeReviewItem && (
              <div className='mt-4 space-y-4'>
                <p className='text-sm font-medium text-text-primary'>
                  {activeReviewItem.productName}
                </p>

                {/* Star Rating */}
                <div className='flex items-center justify-center gap-1'>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type='button'
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      className='rounded p-0.5 transition-colors hover:bg-bg-inset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-secondary/40'
                      aria-label={m.review_star_label({ star: String(star) })}
                    >
                      <Star
                        size={28}
                        className={`transition-colors ${
                          (hoverRating ? star <= hoverRating : star <= rating)
                            ? 'fill-warning text-warning'
                            : 'text-text-muted'
                        }`}
                        aria-hidden='true'
                      />
                    </button>
                  ))}
                </div>
                <p className='text-center text-xs text-text-secondary'>
                  {rating > 0
                    ? m.review_rating_selected({ rating: String(rating) })
                    : m.review_rating_prompt()}
                </p>

                {/* Comment */}
                <div>
                  <label
                    htmlFor='review-comment'
                    className='mb-1 block text-sm font-medium text-text-primary'
                  >
                    {m.review_comment_label()}
                  </label>
                  <textarea
                    id='review-comment'
                    rows={4}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={m.review_comment_placeholder()}
                    aria-label={m.review_comment_label()}
                    className='w-full rounded-lg border border-border-default bg-surface-default px-3 py-2 text-sm text-text-primary placeholder:text-text-muted transition-colors focus-visible:outline-none focus-visible:border-accent-secondary focus-visible:ring-2 focus-visible:ring-accent-secondary/20 disabled:opacity-50 resize-none'
                    maxLength={2000}
                    disabled={isSubmitting}
                  />
                  <p className='mt-1 text-right text-xs text-text-muted'>{comment.length}/2000</p>
                </div>

                {submitError && <p className='text-sm text-error'>{submitError}</p>}

                <div className='flex justify-end gap-3'>
                  <Button variant='secondary' onClick={handleCloseReview} disabled={isSubmitting}>
                    {m.review_cancel()}
                  </Button>
                  <Button
                    onClick={handleSubmitReview}
                    isLoading={isSubmitting}
                    disabled={rating < 1 || isSubmitting}
                  >
                    {m.review_submit()}
                  </Button>
                </div>
              </div>
            )}
          </DialogPopup>
        </DialogPortal>
      </Dialog>

      {/* Dispute Modal */}
      <Dialog
        open={activeDisputeShop !== null}
        onOpenChange={(open) => !open && handleCloseDispute()}
      >
        <DialogPortal>
          <DialogBackdrop />
          <DialogPopup className='max-w-md'>
            <div className='flex items-center justify-between'>
              <DialogTitle>{m.dispute_modal_title()}</DialogTitle>
              <button
                type='button'
                onClick={handleCloseDispute}
                className='rounded-lg p-1 text-text-muted transition-colors hover:bg-bg-inset hover:text-text-primary'
                aria-label={m.dispute_modal_close()}
              >
                <X size={18} aria-hidden='true' />
              </button>
            </div>
            <DialogDescription>{m.dispute_modal_description()}</DialogDescription>

            {activeDisputeShop && (
              // eslint-disable-next-line
              <form
                className='mt-4 space-y-4'
                onSubmit={(e) => {
                  e.preventDefault()
                  handleSubmitDispute()
                }}
              >
                <div>
                  {activeDisputeShop.status === 'delivered' ? (
                    <>
                      <label
                        htmlFor='dispute-reason'
                        className='mb-1.5 block text-sm font-medium text-text-primary'
                      >
                        {m.dispute_reason_label()}
                      </label>
                      <select
                        id='dispute-reason'
                        value={disputeReason}
                        onChange={(e) => setDisputeReason(e.target.value)}
                        disabled={isDisputeSubmitting}
                        className='h-10 w-full rounded-lg border border-border-default bg-surface-default px-3 text-sm text-text-primary transition-colors focus-visible:outline-none focus-visible:border-accent-secondary focus-visible:ring-2 focus-visible:ring-accent-secondary/20 disabled:opacity-50'
                      >
                        <option value='item_not_received'>
                          {m.dispute_reason_item_not_received()}
                        </option>
                        <option value='not_as_described'>
                          {m.dispute_reason_not_as_described()}
                        </option>
                        <option value='damaged'>{m.dispute_reason_damaged()}</option>
                        <option value='other'>{m.dispute_reason_other()}</option>
                      </select>
                    </>
                  ) : (
                    <>
                      <p className='mb-1.5 text-sm font-medium text-text-primary'>
                        {m.dispute_reason_label()}
                      </p>
                      <p className='rounded-lg border border-border-default bg-surface-inset px-3 py-2 text-sm text-text-primary'>
                        {m.dispute_reason_item_not_received()}
                      </p>
                    </>
                  )}
                </div>

                <div>
                  <label
                    htmlFor='dispute-description'
                    className='mb-1.5 block text-sm font-medium text-text-primary'
                  >
                    {m.dispute_description_label()}
                  </label>
                  <textarea
                    id='dispute-description'
                    rows={4}
                    value={disputeDescription}
                    onChange={(e) => setDisputeDescription(e.target.value)}
                    placeholder={m.dispute_description_placeholder()}
                    aria-label={m.dispute_description_label()}
                    className='w-full rounded-lg border border-border-default bg-surface-default px-3 py-2 text-sm text-text-primary placeholder:text-text-muted transition-colors focus-visible:outline-none focus-visible:border-accent-secondary focus-visible:ring-2 focus-visible:ring-accent-secondary/20 disabled:opacity-50 resize-none'
                    maxLength={5000}
                    disabled={isDisputeSubmitting}
                    required
                  />
                  <p className='mt-1 text-right text-xs text-text-muted'>
                    {disputeDescription.length}/5000
                  </p>
                </div>

                {activeDisputeShop.status !== 'delivered' && (
                  <>
                    <p className='text-xs text-text-muted'>
                      {m.order_non_delivery_evidence_guidance()}
                    </p>

                    <label className='flex items-start gap-2 text-sm text-text-secondary'>
                      <input
                        type='checkbox'
                        checked={disputeConfirmed}
                        onChange={(event) => setDisputeConfirmed(event.target.checked)}
                        disabled={isDisputeSubmitting}
                        className='mt-1 size-4 accent-accent-primary'
                      />
                      <span>{m.order_non_delivery_confirmation()}</span>
                    </label>
                  </>
                )}

                <div className='min-h-5' aria-live='polite' aria-atomic='true'>
                  {disputeError && <p className='text-sm text-error'>{disputeError}</p>}
                </div>

                <div className='flex justify-end gap-3'>
                  <Button
                    variant='secondary'
                    onClick={handleCloseDispute}
                    disabled={isDisputeSubmitting}
                    type='button'
                  >
                    {m.dispute_cancel()}
                  </Button>
                  <Button
                    type='submit'
                    isLoading={isDisputeSubmitting}
                    disabled={
                      !disputeDescription.trim() ||
                      (activeDisputeShop.status !== 'delivered' && !disputeConfirmed) ||
                      isDisputeSubmitting
                    }
                  >
                    {m.dispute_submit()}
                  </Button>
                </div>
              </form>
            )}
          </DialogPopup>
        </DialogPortal>
      </Dialog>
    </main>
  )
}
