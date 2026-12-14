import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { QRCodeSVG } from 'qrcode.react'
import { CalendarDays, RefreshCw, Ticket } from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

type CustomerTicket = {
  id: string
  ticketCode: string
  status: 'ACTIVE' | 'USED' | 'CANCELLED' | 'REFUNDED' | string
  issuedAt: string
  usedAt: string | null
  isValid: boolean
  qrToken: string | null
  event: {
    id: string
    title: string
    startsAt: string
    endsAt: string
    timezone: string
  }
  ticketType: {
    id: string
    name: string
    price: string | number
  }
  ticketName: string
  order: {
    orderNumber: string
    status: string
  }
}

type TicketsResponse = {
  tickets: CustomerTicket[]
  total: number
}

type Props = {
  accessToken: string | null
}

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Africa/Addis_Ababa',
  }).format(new Date(value))

function MyTicketsPanel({ accessToken }: Props) {
  const [tickets, setTickets] = useState<CustomerTicket[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadTickets = useCallback(async () => {
    if (!accessToken) {
      setTickets([])
      setLoading(false)
      setError('Please log in to view your tickets.')
      return
    }

    setLoading(true)
    setError('')

    try {
      const response = await axios.get<TicketsResponse>(
        `${API_URL}/tickets/mine`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      )

      setTickets(
        Array.isArray(response.data?.tickets)
          ? response.data.tickets
          : [],
      )
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'Could not load your tickets. Please try again.'
          : 'Could not load your tickets. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }, [accessToken])

  useEffect(() => {
    void loadTickets()
  }, [loadTickets])

  return (
    <section className="my-tickets-page">
      <div className="my-tickets-heading">
        <div>
          <span className="eyebrow">YOUR ELROI EVENTS</span>
          <h1>My Tickets</h1>
          <p>Your event tickets and entry QR codes in one place.</p>
        </div>

        <button
          className="my-tickets-refresh"
          type="button"
          onClick={() => void loadTickets()}
          disabled={loading}
        >
          <RefreshCw size={16} />
          {loading ? 'Refreshing...' : 'Refresh tickets'}
        </button>
      </div>

      {loading ? (
        <div className="my-tickets-message">Loading your tickets...</div>
      ) : error ? (
        <div className="my-tickets-message my-tickets-error">
          <p>{error}</p>
          <button type="button" onClick={() => void loadTickets()}>
            Try again
          </button>
        </div>
      ) : tickets.length === 0 ? (
        <div className="my-tickets-empty">
          <Ticket size={38} />
          <h2>No tickets yet</h2>
          <p>
            Your tickets will appear here after your payment has been
            verified and approved.
          </p>
        </div>
      ) : (
        <div className="my-tickets-list">
          {tickets.map((ticket) => {
            const canDisplayQr =
              ticket.isValid &&
              ticket.status === 'ACTIVE' &&
              ticket.order.status === 'PAID' &&
              typeof ticket.qrToken === 'string' &&
              ticket.qrToken.length > 0

            return (
              <article className="my-ticket-card" key={ticket.id}>
                <div className="my-ticket-information">
                  <div className="my-ticket-topline">
                    <span className="my-ticket-type">
                      {ticket.ticketName || ticket.ticketType.name}
                    </span>
                    <span
                      className={`my-ticket-status ${canDisplayQr ? 'ticket-status-active' : 'ticket-status-inactive'}`}
                    >
                      {ticket.status.replaceAll('_', ' ')}
                    </span>
                  </div>

                  <h2>{ticket.event.title}</h2>

                  <div className="my-ticket-meta">
                    <span>
                      <CalendarDays size={16} />
                      {formatDate(ticket.event.startsAt)}
                    </span>
                    <span>
                      <Ticket size={16} />
                      {ticket.ticketCode}
                    </span>
                  </div>

                  <div className="my-ticket-order">
                    Order: {ticket.order.orderNumber}
                  </div>

                  {ticket.status === 'USED' && ticket.usedAt && (
                    <p className="my-ticket-used">
                      Checked in on {formatDate(ticket.usedAt)}. This QR code
                      has already been used and cannot be scanned again.
                    </p>
                  )}

                  {!canDisplayQr && ticket.status !== 'USED' && (
                    <p className="my-ticket-not-valid">
                      This ticket is not currently valid for entry.
                    </p>
                  )}
                </div>

                <div className="my-ticket-qr">
                  {canDisplayQr && ticket.qrToken ? (
                    <>
                      <QRCodeSVG
                        value={ticket.qrToken}
                        size={190}
                        level="H"
                        marginSize={2}
                        title={`Entry QR code for ${ticket.event.title}`}
                      />
                      <strong>Scan for entry</strong>
                      <small>Keep this code private.</small>
                    </>
                  ) : (
                    <div className="my-ticket-qr-disabled">
                      <Ticket size={32} />
                      <strong>
                        {ticket.status === 'USED'
                          ? 'Already checked in'
                          : 'QR unavailable'}
                      </strong>
                      <small>
                        {ticket.status === 'USED'
                          ? 'This ticket cannot be used again.'
                          : 'This ticket is not valid for entry.'}
                      </small>
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default MyTicketsPanel
