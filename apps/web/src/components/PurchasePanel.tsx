
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import axios from 'axios'
import { useLanguage } from '../i18n/LanguageContext'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

type PurchaseTicket = {
  id: string
  name: string
  description?: string | null
  price: string | number
  minPerOrder: number
  maxPerOrder: number
  availableQuantity: number
  isSoldOut: boolean
  salesStatus: 'NOT_STARTED' | 'ON_SALE' | 'ENDED'
  isOnSale: boolean
}

type ReceivingAccount = {
  id: string
  provider: string
  accountHolderName: string
  accountNumber: string
  instructions?: string | null
}

type CreatedOrder = {
  id: string
  orderNumber: string
  totalAmount: string | number
  reservationExpiresAt: string
  status: string
}

type Props = {
  eventId: string
  ticketTypes?: PurchaseTicket[]
  accessToken: string | null
  isAuthenticated: boolean
  onLoginRequest: () => void
}

function formatETB(value: number | string, locale: string) {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'ETB',
    maximumFractionDigits: 2,
  }).format(Number(value))
}

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message
    if (Array.isArray(message)) return message.join(', ')
    if (typeof message === 'string') return message
  }
  return fallback
}

export default function PurchasePanel({
  eventId,
  ticketTypes = [],
  accessToken,
  isAuthenticated,
  onLoginRequest,
}: Props) {
  const { language, t } = useLanguage()

  const locale =
    language === 'AM' ? 'am-ET' : language === 'TI' ? 'ti-ET' : 'en-ET'

  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [order, setOrder] = useState<CreatedOrder | null>(null)
  const [accounts, setAccounts] = useState<ReceivingAccount[]>([])
  const [accountId, setAccountId] = useState('')
  const [transactionReference, setTransactionReference] = useState('')
  const [proof, setProof] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const selectedItems = useMemo(
    () =>
      ticketTypes
        .filter((ticket) => (quantities[ticket.id] ?? 0) > 0)
        .map((ticket) => ({
          ticketTypeId: ticket.id,
          quantity: quantities[ticket.id],
        })),
    [ticketTypes, quantities],
  )

  const total = useMemo(
    () =>
      ticketTypes.reduce(
        (sum, ticket) =>
          sum + Number(ticket.price) * (quantities[ticket.id] ?? 0),
        0,
      ),
    [ticketTypes, quantities],
  )

  const updateQuantity = (ticket: PurchaseTicket, value: number) => {
    const maximum = Math.min(ticket.maxPerOrder, ticket.availableQuantity)
    const next = Math.max(0, Math.min(maximum, value))
    setQuantities((current) => ({ ...current, [ticket.id]: next }))
    setError('')
  }

  const createOrder = async () => {
    setError('')
    setSuccess('')

    if (!isAuthenticated || !accessToken) {
      onLoginRequest()
      return
    }

    if (selectedItems.length === 0) {
      setError(t('chooseTicket'))
      return
    }

    for (const item of selectedItems) {
      const ticket = ticketTypes.find(
        (candidate) => candidate.id === item.ticketTypeId,
      )

      if (ticket && item.quantity < ticket.minPerOrder) {
        setError(
          `${ticket.name} ${t('minimumTicketError')} ${ticket.minPerOrder} ${t('tickets')}`,
        )
        return
      }
    }

    setBusy(true)

    try {
      const response = await axios.post<CreatedOrder>(
        `${API_URL}/orders`,
        { eventId, items: selectedItems },
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )

      setOrder(response.data)

      const accountResponse = await axios.get<ReceivingAccount[]>(
        `${API_URL}/events/${encodeURIComponent(eventId)}/receiving-accounts`,
      )

      setAccounts(accountResponse.data)
      setAccountId(accountResponse.data[0]?.id ?? '')

      if (accountResponse.data.length === 0) {
        setError(t('orderReservedNoAccount'))
      }
    } catch (requestError) {
      setError(
        getErrorMessage(requestError, t('orderCreateFailed')),
      )
    } finally {
      setBusy(false)
    }
  }

  const submitPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (!order || !accessToken) {
      setError(t('signInAgain'))
      onLoginRequest()
      return
    }

    if (!accountId || !transactionReference.trim() || !proof) {
      setError(t('chooseAccountAndProof'))
      return
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(proof.type)) {
      setError(t('proofImageOnly'))
      return
    }

    if (proof.size > 5 * 1024 * 1024) {
      setError(t('proofSizeLimit'))
      return
    }

    const formData = new FormData()
    formData.append('receivingAccountId', accountId)
    formData.append('transactionReference', transactionReference.trim())
    formData.append('proof', proof)

    setBusy(true)

    try {
      await axios.post(
        `${API_URL}/payments/orders/${encodeURIComponent(order.id)}/submit`,
        formData,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )

      setSuccess(t('paymentProofSubmitted'))
      setOrder(null)
      setQuantities({})
      setTransactionReference('')
      setProof(null)
      setAccounts([])
      setAccountId('')
    } catch (requestError) {
      setError(
        getErrorMessage(requestError, t('paymentSubmitFailed')),
      )
    } finally {
      setBusy(false)
    }
  }

  if (success) {
    return (
      <div className="purchase-panel">
        <div className="purchase-success">
          <strong>{t('paymentProofSubmitted')}</strong>
          <p>{success}</p>
          <p>{t('ticketsAfterVerification')}</p>
        </div>
      </div>
    )
  }

  if (order) {
    return (
      <div className="purchase-panel">
        <div className="checkout-order-summary">
          <span>{t('orderNumber')}</span>
          <strong>{order.orderNumber}</strong>

          <span>{t('totalToPay')}</span>
          <strong>{formatETB(order.totalAmount, locale)}</strong>

          <span>{t('reservationExpires')}</span>
          <strong>
            {new Date(order.reservationExpiresAt).toLocaleString(locale, {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone: 'Africa/Addis_Ababa',
            })}
          </strong>
        </div>

        <h3>{t('payAndSubmitProof')}</h3>

        <p className="checkout-help">
          {t('paymentInstructions')}
        </p>

        {accounts.length > 0 ? (
          <form className="payment-proof-form" onSubmit={submitPayment}>
            <label htmlFor="receiving-account">
              {t('receivingAccount')}
            </label>

            <select
              id="receiving-account"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              required
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.provider} — {account.accountHolderName} — {account.accountNumber}
                </option>
              ))}
            </select>

            {accounts
              .filter((account) => account.id === accountId)
              .map((account) => (
                <div className="receiving-account-details" key={account.id}>
                  <strong>{account.accountHolderName}</strong>
                  <span>{account.provider}</span>
                  <span>{account.accountNumber}</span>
                  {account.instructions && <p>{account.instructions}</p>}
                </div>
              ))}

            <label htmlFor="transaction-reference">
              {t('transactionReference')}
            </label>

            <input
              id="transaction-reference"
              value={transactionReference}
              onChange={(event) => setTransactionReference(event.target.value)}
              maxLength={100}
              required
              placeholder={t('transactionPlaceholder')}
            />

            <label htmlFor="payment-proof">
              {t('paymentProofImage')}
            </label>

            <input
              id="payment-proof"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setProof(event.target.files?.[0] ?? null)}
              required
            />

            <span className="checkout-help">
              {t('fileRequirements')}
            </span>

            {error && <p className="purchase-error">{error}</p>}

            <button
              className="purchase-primary-button"
              type="submit"
              disabled={busy}
            >
              {busy ? t('submitting') : t('submitPaymentProof')}
            </button>
          </form>
        ) : (
          <p className="checkout-help">
            {t('noPaymentAccount')}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="purchase-panel">
      <div className="ticket-options">
        <h3>{t('availableTickets')}</h3>

        {ticketTypes.length > 0 ? (
          ticketTypes.map((ticket) => {
            const quantity = quantities[ticket.id] ?? 0
            const available = ticket.isOnSale && !ticket.isSoldOut

            return (
              <div
                className="ticket-option purchase-ticket-option"
                key={ticket.id}
              >
                <div>
                  <strong>{ticket.name}</strong>

                  {ticket.description && (
                    <span>{ticket.description}</span>
                  )}

                  <span>
                    {ticket.isSoldOut
                      ? t('soldOut')
                      : ticket.salesStatus === 'NOT_STARTED'
                        ? t('salesNotStarted')
                        : ticket.salesStatus === 'ENDED'
                          ? t('salesEnded')
                          : `${ticket.availableQuantity} ${t('available')}`}
                  </span>

                  <span>
                    {t('minimum')} {ticket.minPerOrder} · {t('maximum')}{' '}
                    {ticket.maxPerOrder}
                  </span>
                </div>

                <div className="ticket-option-price">
                  <strong>{formatETB(ticket.price, locale)}</strong>

                  <label className="quantity-control">
                    <span className="sr-only">
                      {t('minimum')} {ticket.name}
                    </span>

                    <input
                      type="number"
                      min={0}
                      max={Math.min(
                        ticket.maxPerOrder,
                        ticket.availableQuantity,
                      )}
                      value={quantity}
                      disabled={!available || busy}
                      onChange={(event) =>
                        updateQuantity(ticket, Number(event.target.value))
                      }
                    />
                  </label>
                </div>
              </div>
            )
          })
        ) : (
          <p className="no-ticket-info">
            {t('ticketInfoUnavailable')}
          </p>
        )}
      </div>

      <div className="purchase-total">
        <span>{t('orderTotal')}</span>
        <strong>{formatETB(total, locale)}</strong>
      </div>

      {error && <p className="purchase-error">{error}</p>}

      <button
        className="purchase-primary-button"
        type="button"
        onClick={createOrder}
        disabled={busy || ticketTypes.length === 0}
      >
        {busy
          ? t('creatingReservation')
          : t('continueToPayment')}
      </button>

      <p className="checkout-help">
        {t('reservationHelp')}
      </p>
    </div>
  )
}
