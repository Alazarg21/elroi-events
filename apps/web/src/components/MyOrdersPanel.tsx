import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import {
  ArrowRight,
  CalendarDays,
  Clock3,
  RefreshCw,
  ShoppingBag,
  Ticket,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

type OrderItem = {
  id: string
  ticketTypeId: string
  ticketName: string
  quantity: number
  unitPrice: string | number
  lineTotal: string | number
}

type CustomerOrder = {
  id: string
  orderNumber: string
  status: string
  currency: string
  subtotal: string | number
  totalAmount: string | number
  createdAt: string
  event: {
    id: string
    title: string
    startsAt: string
    endsAt: string
    timezone: string
  }
  items: OrderItem[]
}

type Props = {
  accessToken: string | null
  onViewTickets?: () => void
}

function formatMoney(value: string | number, currency = 'ETB') {
  const amount = Number(value)

  if (!Number.isFinite(amount)) return `${value} ${currency}`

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

function formatDate(value: string) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return 'Date unavailable'

  return new Intl.DateTimeFormat('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Africa/Addis_Ababa',
  }).format(date)
}

function formatStatus(status: string) {
  return status.replaceAll('_', ' ')
}

function getStatusClass(status: string) {
  return status.toLowerCase().replaceAll('_', '-')
}

function getStatusDescription(status: string) {
  switch (status) {
    case 'PENDING_PAYMENT':
      return 'Your reservation is waiting for payment.'
    case 'PAYMENT_SUBMITTED':
      return 'Your payment has been submitted and is awaiting verification.'
    case 'PAID':
      return 'Your payment has been approved. Your tickets should be available.'
    case 'EXPIRED':
      return 'This reservation has expired.'
    case 'CANCELLED':
      return 'This order has been cancelled.'
    case 'PAYMENT_REJECTED':
      return 'Your submitted payment was rejected.'
    case 'REFUNDED':
      return 'This order has been refunded.'
    default:
      return 'Check your order status for the latest information.'
  }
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
      return 'Your account is not authorized to view these orders.'
    }
  }

  return 'Could not load your orders. Please try again.'
}

function MyOrdersPanel({ accessToken, onViewTickets }: Props) {
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadOrders = useCallback(async () => {
    if (!accessToken) {
      setOrders([])
      setLoading(false)
      setError('Please log in to view your orders.')
      return
    }

    setLoading(true)
    setError('')

    try {
      const response = await axios.get<CustomerOrder[]>(
        `${API_URL}/orders/mine`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      )

      setOrders(Array.isArray(response.data) ? response.data : [])
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [accessToken])

  useEffect(() => {
    void loadOrders()
  }, [loadOrders])

  return (
    <section className="my-orders-page">
      <div className="my-orders-heading">
        <div>
          <span className="eyebrow">YOUR ELROI EVENTS</span>
          <h1>My Orders</h1>
          <p>View your bookings, ticket selections, and order history.</p>
        </div>

        <button
          className="my-orders-refresh"
          type="button"
          onClick={() => void loadOrders()}
          disabled={loading}
        >
          <RefreshCw size={16} />
          {loading ? 'Refreshing...' : 'Refresh orders'}
        </button>
      </div>

      {loading ? (
        <div className="my-orders-message">Loading your orders...</div>
      ) : error ? (
        <div className="my-orders-message my-orders-error">
          <p>{error}</p>
          <button type="button" onClick={() => void loadOrders()}>
            Try again
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="my-orders-empty">
          <ShoppingBag size={40} />
          <h2>No orders yet</h2>
          <p>
            When you book tickets for an event, your orders will appear here.
          </p>
        </div>
      ) : (
        <div className="my-orders-list">
          {orders.map((order) => (
            <article className="my-order-card" key={order.id}>
              <div className="my-order-top">
                <div>
                  <span className="my-order-reference">ORDER NUMBER</span>
                  <strong>{order.orderNumber}</strong>
                </div>

                <span
                  className={`my-order-status order-status-${getStatusClass(order.status)}`}
                >
                  {formatStatus(order.status)}
                </span>
              </div>

              <div className="my-order-event">
                <span className="my-order-event-label">EVENT</span>
                <h2>{order.event?.title || 'Event unavailable'}</h2>

                <div className="my-order-event-date">
                  <CalendarDays size={16} />
                  <span>
                    {order.event?.startsAt
                      ? formatDate(order.event.startsAt)
                      : 'Event date unavailable'}
                  </span>
                </div>
              </div>

              <div className="my-order-items">
                <div className="my-order-items-heading">
                  <Ticket size={17} />
                  <strong>Ticket details</strong>
                </div>

                {order.items?.map((item) => (
                  <div className="my-order-item" key={item.id}>
                    <div>
                      <strong>{item.ticketName}</strong>
                      <span>
                        {item.quantity} × {formatMoney(item.unitPrice, order.currency)}
                      </span>
                    </div>
                    <strong>
                      {formatMoney(item.lineTotal, order.currency)}
                    </strong>
                  </div>
                ))}
              </div>

              <div className="my-order-bottom">
                <div className="my-order-created">
                  <Clock3 size={15} />
                  <span>Booked {formatDate(order.createdAt)}</span>
                </div>

                <div className="my-order-total">
                  <span>Total amount</span>
                  <strong>
                    {formatMoney(order.totalAmount, order.currency)}
                  </strong>
                </div>
              </div>

              <p className="my-order-status-description">
                {getStatusDescription(order.status)}
              </p>

              {order.status === 'PAID' && onViewTickets && (
                <button
                  className="my-order-tickets-link"
                  type="button"
                  onClick={onViewTickets}
                >
                  View my tickets
                  <ArrowRight size={16} />
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

export default MyOrdersPanel
