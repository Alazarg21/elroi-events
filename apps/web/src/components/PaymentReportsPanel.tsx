import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { AlertCircle, BarChart3, RefreshCw } from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

interface PaymentReport {
  id: string
  status: string
  amount: number
  currency: string
  provider?: string | null
  transactionReference?: string | null
  submittedAt?: string | null
  reviewedAt?: string | null
  rejectionReason?: string | null
  verificationOwnerType: string
  orderNumber: string
  eventTitle: string
  organizerName?: string | null
}

interface CurrencySummary {
  currency: string
  paymentCount: number
  totalAmount: number
}

interface ReportsResponse {
  summary: {
    totalPayments: number
    byStatus: Record<string, number>
    byCurrency: CurrencySummary[]
  }
  payments: PaymentReport[]
}

interface PaymentReportsPanelProps {
  accessToken: string | null
}

function formatMoney(amount: number, currency = 'ETB') {
  try {
    return new Intl.NumberFormat('en-ET', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${amount.toLocaleString('en-ET')} ${currency}`
  }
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
    if (error.response?.status === 401) {
      return 'Your session has expired. Please log in again.'
    }
    if (error.response?.status === 403) {
      return 'Your account is not authorized to view these reports.'
    }
  }

  return 'Unable to load payment reports. Please try again.'
}

export default function PaymentReportsPanel({
  accessToken,
}: PaymentReportsPanelProps) {
  const [reports, setReports] = useState<ReportsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadReports = useCallback(async () => {
    if (!accessToken) {
      setReports(null)
      setError('Please log in to view payment reports.')
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')

    try {
      const response = await axios.get<ReportsResponse>(
        `${API_URL}/payments/reports`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      )

      setReports(response.data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [accessToken])

  useEffect(() => {
    void loadReports()
  }, [loadReports])

  const statusEntries = Object.entries(reports?.summary.byStatus ?? {})

  return (
    <section className="payment-review-page">
      <div className="payment-review-heading">
        <div>
          <span className="eyebrow">
            <BarChart3 size={14} />
            Payment management
          </span>
          <h1>Payment reports</h1>
          <p>
            Read-only overview of organizer-owned payment activity.
          </p>
        </div>

        <button
          className="payment-refresh-button"
          type="button"
          onClick={() => void loadReports()}
          disabled={loading}
        >
          <RefreshCw
            size={16}
            className={loading ? 'payment-loading-icon' : ''}
          />
          Refresh reports
        </button>
      </div>

      {error && (
        <div className="payment-alert payment-alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="payment-empty-state">
          <RefreshCw size={25} className="payment-loading-icon" />
          <h2>Loading payment reports</h2>
          <p>Please wait while we retrieve the latest report data.</p>
        </div>
      ) : reports ? (
        <>
          <div className="payment-review-summary">
            <BarChart3 size={22} />
            <div>
              <strong>{reports.summary.totalPayments} payments recorded</strong>
              <span>
                Report data is read-only. Payment approval and proof review
                are handled separately.
              </span>
            </div>
          </div>

          <div className="payment-report-summary-grid">
            {statusEntries.map(([status, count]) => (
              <article className="payment-report-summary-card" key={status}>
                <span>{status.replaceAll('_', ' ')}</span>
                <strong>{count}</strong>
              </article>
            ))}
          </div>

          <section className="payment-report-section">
            <h2>Totals by currency</h2>

            {reports.summary.byCurrency.length === 0 ? (
              <p className="payment-report-muted">
                No payment totals are available yet.
              </p>
            ) : (
              <div className="payment-report-summary-grid">
                {reports.summary.byCurrency.map((item) => (
                  <article
                    className="payment-report-summary-card"
                    key={item.currency}
                  >
                    <span>{item.currency}</span>
                    <strong>
                      {formatMoney(item.totalAmount, item.currency)}
                    </strong>
                    <small>{item.paymentCount} payments</small>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="payment-report-section">
            <h2>Payment history</h2>

            {reports.payments.length === 0 ? (
              <div className="payment-empty-state">
                <BarChart3 size={25} />
                <h2>No payment records yet</h2>
                <p>Organizer payment activity will appear here.</p>
              </div>
            ) : (
              <div className="payment-report-list">
                {reports.payments.map((payment) => (
                  <article
                    className="payment-report-card"
                    key={payment.id}
                  >
                    <div className="payment-report-card-top">
                      <div>
                        <strong>{payment.eventTitle}</strong>
                        <span>{payment.orderNumber}</span>
                      </div>
                      <span className="payment-report-status">
                        {payment.status.replaceAll('_', ' ')}
                      </span>
                    </div>

                    <div className="payment-report-details">
                      <div>
                        <span>Amount</span>
                        <strong>
                          {formatMoney(payment.amount, payment.currency)}
                        </strong>
                      </div>
                      <div>
                        <span>Organizer</span>
                        <strong>{payment.organizerName || 'Platform'}</strong>
                      </div>
                      <div>
                        <span>Provider</span>
                        <strong>{payment.provider || 'Not available'}</strong>
                      </div>
                      <div>
                        <span>Transaction reference</span>
                        <strong>
                          {payment.transactionReference || 'Not available'}
                        </strong>
                      </div>
                      <div>
                        <span>Submitted</span>
                        <strong>{formatDate(payment.submittedAt)}</strong>
                      </div>
                      <div>
                        <span>Reviewed</span>
                        <strong>{formatDate(payment.reviewedAt)}</strong>
                      </div>
                    </div>

                    {payment.rejectionReason && (
                      <p className="payment-report-rejection">
                        Rejection reason: {payment.rejectionReason}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </section>
  )
}
