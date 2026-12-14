import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { AlertCircle, CheckCircle2, Clock3, ExternalLink, Eye, RefreshCw, ShieldCheck, X } from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

interface PaymentItem {
  ticketName: string
  quantity: number
  unitPrice: number
  lineTotal: number
}

interface PendingPayment {
  id: string
  status: string
  verificationOwnerType: 'PLATFORM' | 'ORGANIZER'
  amount: number
  currency: string
  provider?: string | null
  transactionReference?: string | null
  submittedAt?: string | null
  reviewDeadline?: string | null
  receivingAccount?: {
    provider?: string | null
    accountHolderName?: string | null
    accountNumber?: string | null
  } | null
  order: {
    id: string
    orderNumber: string
    totalAmount: number
    currency: string
    customer: {
      firstName: string
      lastName: string
      email: string
    } | null
  }
  event: {
    id: string
    title: string
    organizer?: {
      id: string
      name: string
    } | null
  }
  items: PaymentItem[]
}

interface PaymentReviewPanelProps {
  accessToken: string | null
}

function formatMoney(amount: number, currency = 'ETB') {
  return new Intl.NumberFormat('en-ET', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount)
}

function formatDate(value?: string | null) {
  if (!value) return 'Not available'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not available'
  return date.toLocaleString('en-ET', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message
    if (Array.isArray(message)) return message.join(', ')
    if (typeof message === 'string') return message
    if (error.response?.status === 401) return 'Your session has expired. Please log in again.'
    if (error.response?.status === 403) return 'Your account is not authorized to review these payments.'
  }
  return 'Something went wrong. Please try again.'
}

export default function PaymentReviewPanel({ accessToken }: PaymentReviewPanelProps) {
  const [payments, setPayments] = useState<PendingPayment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [proofPaymentId, setProofPaymentId] = useState<string | null>(null)
  const [proofUrl, setProofUrl] = useState('')
  const [proofLoading, setProofLoading] = useState(false)
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')

  const loadPayments = useCallback(async () => {
    if (!accessToken) {
      setPayments([])
      setError('Please log in to view payment reviews.')
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')

    try {
      const response = await axios.get<PendingPayment[]>(
        `${API_URL}/payments/review/pending`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )
      setPayments(Array.isArray(response.data) ? response.data : [])
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [accessToken])

  useEffect(() => {
    void loadPayments()
  }, [loadPayments])

  const viewProof = async (paymentId: string) => {
    setProofPaymentId(paymentId)
    setProofUrl('')
    setProofLoading(true)
    setError('')

    try {
      const response = await axios.post(
        `${API_URL}/payments/${paymentId}/proof`,
        {},
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )
      const url = response.data?.proofUrl || response.data?.url
      if (typeof url !== 'string' || !url) {
        throw new Error('The proof link was not returned by the server.')
      }
      setProofUrl(url)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
      setProofPaymentId(null)
    } finally {
      setProofLoading(false)
    }
  }

  const approvePayment = async (payment: PendingPayment) => {
    const confirmed = window.confirm(
      `Approve payment for order ${payment.order.orderNumber}? This will mark the order as paid and issue its tickets.`,
    )
    if (!confirmed) return

    setProcessingId(payment.id)
    setError('')
    setNotice('')

    try {
      await axios.post(
        `${API_URL}/payments/${payment.id}/approve`,
        {},
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )
      setNotice(`Payment for order ${payment.order.orderNumber} was approved successfully.`)
      setRejectingId(null)
      setProofPaymentId(null)
      await loadPayments()
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setProcessingId(null)
    }
  }

  const rejectPayment = async (payment: PendingPayment) => {
    if (!rejectionReason.trim()) {
      setError('Enter a reason before rejecting this payment.')
      return
    }

    setProcessingId(payment.id)
    setError('')
    setNotice('')

    try {
      await axios.post(
        `${API_URL}/payments/${payment.id}/reject`,
        { reason: rejectionReason.trim() },
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )
      setNotice(`Payment for order ${payment.order.orderNumber} was rejected.`)
      setRejectingId(null)
      setRejectionReason('')
      setProofPaymentId(null)
      await loadPayments()
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setProcessingId(null)
    }
  }

  return (
    <section className="payment-review-page">
      <div className="payment-review-heading">
        <div>
          <span className="eyebrow">PAYMENT MANAGEMENT</span>
          <h1>Payment reviews</h1>
          <p>Check submitted payment proofs and confirm or reject payments.</p>
        </div>
        <button
          className="payment-refresh-button"
          type="button"
          onClick={() => void loadPayments()}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <div className="payment-review-summary">
        <div className="payment-summary-icon"><ShieldCheck size={22} /></div>
        <div>
          <strong>{payments.length} pending {payments.length === 1 ? 'payment' : 'payments'}</strong>
          <span>Platform payments and payments assigned to your authorized organizers are shown here.</span>
        </div>
      </div>

      {notice && (
        <div className="payment-alert payment-alert-success" role="status">
          <CheckCircle2 size={18} />
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message"><X size={16} /></button>
        </div>
      )}

      {error && (
        <div className="payment-alert payment-alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button>
        </div>
      )}

      {loading ? (
        <div className="payment-empty-state">
          <RefreshCw className="payment-loading-icon" size={25} />
          <h2>Loading payment reviews</h2>
          <p>Retrieving submitted payments...</p>
        </div>
      ) : payments.length === 0 ? (
        <div className="payment-empty-state">
          <CheckCircle2 size={30} />
          <h2>No pending payments</h2>
          <p>There are no submitted payments waiting for your review.</p>
        </div>
      ) : (
        <div className="payment-review-list">
          {payments.map((payment) => (
            <article className="payment-review-card" key={payment.id}>
              <div className="payment-card-top">
                <div>
                  <div className="payment-card-labels">
                    <span className="payment-pending-label">
                      <Clock3 size={13} /> Awaiting review
                    </span>
                    <span
                      className={`payment-owner-label ${
                        payment.verificationOwnerType === 'PLATFORM'
                          ? 'payment-owner-platform'
                          : 'payment-owner-organizer'
                      }`}
                    >
                      {payment.verificationOwnerType === 'PLATFORM'
                        ? 'Platform payment'
                        : 'Organizer payment'}
                    </span>
                  </div>
                  <h2>{payment.event?.title || 'Event'}</h2>
                  <p className="payment-order-number">Order {payment.order.orderNumber}</p>
                </div>
                <strong className="payment-amount">
                  {formatMoney(payment.amount, payment.currency || payment.order.currency)}
                </strong>
              </div>

              <div className="payment-detail-grid">
                <div>
                  <span className="payment-detail-label">Customer</span>
                  <strong>
                    {payment.order.customer
                      ? `${payment.order.customer.firstName} ${payment.order.customer.lastName}`
                      : 'Customer information unavailable'}
                  </strong>
                  <small>{payment.order.customer?.email || 'No email available'}</small>
                </div>
                <div>
                  <span className="payment-detail-label">Transaction reference</span>
                  <strong>{payment.transactionReference || 'Not provided'}</strong>
                </div>
                <div>
                  <span className="payment-detail-label">Payment provider</span>
                  <strong>{payment.provider || 'Not specified'}</strong>
                </div>
                <div>
                  <span className="payment-detail-label">Submitted</span>
                  <strong>{formatDate(payment.submittedAt)}</strong>
                </div>
                <div>
                  <span className="payment-detail-label">Review deadline</span>
                  <strong>{formatDate(payment.reviewDeadline)}</strong>
                </div>
                <div>
                  <span className="payment-detail-label">Receiving account</span>
                  <strong>{payment.receivingAccount?.provider || 'Not specified'}</strong>
                  <small>
                    {payment.receivingAccount?.accountHolderName || ''}
                    {payment.receivingAccount?.accountNumber ? ` · ${payment.receivingAccount.accountNumber}` : ''}
                  </small>
                </div>
              </div>

              <div className="payment-items">
                <span className="payment-detail-label">Order items</span>
                {payment.items?.map((item, index) => (
                  <div className="payment-item-row" key={`${payment.id}-${index}`}>
                    <span>{item.ticketName} × {item.quantity}</span>
                    <strong>{formatMoney(item.lineTotal, payment.order.currency)}</strong>
                  </div>
                ))}
              </div>

              <div className="payment-card-actions">
                <button
                  className="payment-proof-button"
                  type="button"
                  onClick={() => void viewProof(payment.id)}
                  disabled={proofLoading && proofPaymentId === payment.id}
                >
                  <Eye size={16} />
                  {proofLoading && proofPaymentId === payment.id ? 'Loading proof...' : 'View payment proof'}
                </button>
                <button
                  className="payment-approve-button"
                  type="button"
                  onClick={() => void approvePayment(payment)}
                  disabled={processingId !== null}
                >
                  <CheckCircle2 size={16} />
                  {processingId === payment.id ? 'Processing...' : 'Approve payment'}
                </button>
                <button
                  className="payment-reject-button"
                  type="button"
                  onClick={() => {
                    setRejectingId(rejectingId === payment.id ? null : payment.id)
                    setRejectionReason('')
                    setError('')
                  }}
                  disabled={processingId !== null}
                >
                  <X size={16} />
                  Reject
                </button>
              </div>

              {rejectingId === payment.id && (
                <div className="payment-rejection-form">
                  <label htmlFor={`reject-reason-${payment.id}`}>Reason for rejection</label>
                  <textarea
                    id={`reject-reason-${payment.id}`}
                    value={rejectionReason}
                    onChange={(event) => setRejectionReason(event.target.value)}
                    placeholder="Explain why this payment cannot be accepted..."
                    rows={3}
                  />
                  <div>
                    <button
                      className="payment-reject-button"
                      type="button"
                      onClick={() => void rejectPayment(payment)}
                      disabled={processingId !== null || !rejectionReason.trim()}
                    >
                      Confirm rejection
                    </button>
                    <button
                      className="payment-cancel-button"
                      type="button"
                      onClick={() => setRejectingId(null)}
                      disabled={processingId !== null}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {proofPaymentId === payment.id && (
                <div className="payment-proof-preview">
                  <div className="payment-proof-heading">
                    <strong>Uploaded payment proof</strong>
                    <button type="button" onClick={() => { setProofPaymentId(null); setProofUrl('') }} aria-label="Close proof"><X size={18} /></button>
                  </div>
                  {proofLoading ? (
                    <p>Loading secure proof link...</p>
                  ) : proofUrl ? (
                    <>
                      <img src={proofUrl} alt={`Payment proof for order ${payment.order.orderNumber}`} />
                      <a href={proofUrl} target="_blank" rel="noreferrer">
                        Open proof in a new tab <ExternalLink size={14} />
                      </a>
                    </>
                  ) : null}
                  <small>This is a temporary private link to the uploaded proof.</small>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
