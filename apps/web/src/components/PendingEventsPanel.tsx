import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import axios from 'axios'
import {
  CheckCircle2,
  ChevronDown,
  Clock3,
  RefreshCw,
  XCircle,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

type PendingEvent = {
  id: string
  title: string
  description?: string | null
  startsAt: string
  endsAt?: string | null
  createdAt: string
  timezone?: string
  category?: {
    id: string
    name: string
  } | null
  venue?: {
    name: string
    address?: string
    city?: string
    country?: string
  } | null
  organizer?: {
    id: string
    name: string
  } | null
  creator?: {
    id: string
    firstName: string
    lastName: string
    email: string
  } | null
}

type Props = {
  accessToken: string | null
}

const formatDate = (value?: string | null) => {
  if (!value) return 'Not specified'

  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Addis_Ababa',
  }).format(new Date(value))
}

export default function PendingEventsPanel({ accessToken }: Props) {
  const [events, setEvents] = useState<PendingEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [processingId, setProcessingId] = useState<string | null>(null)

  const loadEvents = useCallback(async (manual = false) => {
    if (!accessToken) {
      setError('Please sign in with an authorized administrator account.')
      setLoading(false)
      return
    }

    if (manual) setRefreshing(true)
    else setLoading(true)

    setError('')

    try {
      const response = await axios.get<PendingEvent[]>(
        `${API_URL}/events/admin/pending`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      )

      setEvents(Array.isArray(response.data) ? response.data : [])
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'Could not load pending events.'
          : 'Could not load pending events.',
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [accessToken])

  useEffect(() => {
    void loadEvents()
  }, [loadEvents])

  async function approveEvent(event: PendingEvent) {
    if (!accessToken) return

    const confirmed = window.confirm(
      `Approve "${event.title}"? The organizer will then be able to publish it.`,
    )

    if (!confirmed) return

    setProcessingId(event.id)
    setError('')
    setNotice('')

    try {
      await axios.patch(
        `${API_URL}/events/${event.id}/approve`,
        {},
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )

      setEvents((current) => current.filter((item) => item.id !== event.id))
      setExpandedId(null)
      setNotice(`"${event.title}" was approved successfully.`)
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'Could not approve this event.'
          : 'Could not approve this event.',
      )
    } finally {
      setProcessingId(null)
    }
  }

  async function rejectEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!accessToken || !rejectingId) return

    const reason = rejectionReason.trim()

    if (reason.length < 3 || reason.length > 1000) {
      setError('The rejection reason must contain between 3 and 1,000 characters.')
      return
    }

    const eventId = rejectingId
    const selectedEvent = events.find((item) => item.id === eventId)

    setProcessingId(eventId)
    setError('')
    setNotice('')

    try {
      await axios.patch(
        `${API_URL}/events/${eventId}/reject`,
        { reason },
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )

      setEvents((current) => current.filter((item) => item.id !== eventId))
      setRejectingId(null)
      setRejectionReason('')
      setExpandedId(null)
      setNotice(
        selectedEvent
          ? `"${selectedEvent.title}" was rejected.`
          : 'Event rejected successfully.',
      )
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'Could not reject this event.'
          : 'Could not reject this event.',
      )
    } finally {
      setProcessingId(null)
    }
  }

  return (
    <section className="pending-events-page">
      <div className="pending-events-header">
        <div>
          <span className="eyebrow">EVENT MODERATION</span>
          <h1>Pending Events</h1>
          <p>Review submitted events before they become available to customers.</p>
        </div>

        <button
          type="button"
          className="pending-refresh-button"
          onClick={() => void loadEvents(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw size={17} className={refreshing ? 'pending-spinning' : ''} />
          Refresh
        </button>
      </div>

      <div className="pending-events-summary">
        <Clock3 size={21} />
        <div>
          <strong>{events.length}</strong>
          <span>Events awaiting review</span>
        </div>
      </div>

      {notice && (
        <div className="pending-notice" role="status">
          <CheckCircle2 size={18} />
          {notice}
        </div>
      )}

      {error && (
        <div className="pending-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="pending-empty-state">Loading pending events...</div>
      ) : events.length === 0 ? (
        <div className="pending-empty-state">
          <CheckCircle2 size={34} />
          <h2>No pending events</h2>
          <p>There are currently no events waiting for approval.</p>
        </div>
      ) : (
        <div className="pending-events-list">
          {events.map((event) => (
            <article className="pending-event-card" key={event.id}>
              <div className="pending-event-main">
                <div className="pending-event-info">
                  <span className="pending-status">Pending approval</span>
                  <h2>{event.title}</h2>
                  <p>
                    {event.category?.name || 'Uncategorized'}
                    {' · '}
                    {event.organizer?.name || 'Unknown organizer'}
                  </p>
                  <span className="pending-submitted">
                    Submitted: {formatDate(event.createdAt)}
                  </span>
                </div>

                <button
                  type="button"
                  className="pending-details-button"
                  onClick={() =>
                    setExpandedId(expandedId === event.id ? null : event.id)
                  }
                >
                  {expandedId === event.id ? 'Hide details' : 'Review details'}
                  <ChevronDown
                    size={17}
                    className={expandedId === event.id ? 'pending-chevron-open' : ''}
                  />
                </button>
              </div>

              {expandedId === event.id && (
                <div className="pending-event-details">
                  <div>
                    <span>Description</span>
                    <p>{event.description || 'No description provided.'}</p>
                  </div>

                  <div>
                    <span>Event schedule</span>
                    <p>Starts: {formatDate(event.startsAt)}</p>
                    <p>Ends: {formatDate(event.endsAt)}</p>
                  </div>

                  <div>
                    <span>Venue</span>
                    <p>{event.venue?.name || 'No venue specified'}</p>
                    {event.venue?.address && <p>{event.venue.address}</p>}
                    {event.venue?.city && <p>{event.venue.city}</p>}
                  </div>

                  <div>
                    <span>Organizer</span>
                    <p>{event.organizer?.name || 'Unknown organizer'}</p>
                  </div>

                  <div>
                    <span>Submitted by</span>
                    <p>
                      {event.creator
                        ? `${event.creator.firstName} ${event.creator.lastName}`
                        : 'Unknown creator'}
                    </p>
                    {event.creator?.email && <p>{event.creator.email}</p>}
                  </div>

                  <div className="pending-event-actions">
                    <button
                      type="button"
                      className="pending-approve-button"
                      disabled={processingId === event.id}
                      onClick={() => void approveEvent(event)}
                    >
                      <CheckCircle2 size={17} />
                      {processingId === event.id ? 'Processing...' : 'Approve event'}
                    </button>

                    <button
                      type="button"
                      className="pending-reject-button"
                      disabled={processingId === event.id}
                      onClick={() => {
                        setRejectingId(rejectingId === event.id ? null : event.id)
                        setRejectionReason('')
                        setError('')
                      }}
                    >
                      <XCircle size={17} />
                      Reject event
                    </button>
                  </div>

                  {rejectingId === event.id && (
                    <form className="pending-rejection-form" onSubmit={rejectEvent}>
                      <label htmlFor={`rejection-reason-${event.id}`}>
                        Reason for rejection
                      </label>
                      <textarea
                        id={`rejection-reason-${event.id}`}
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        minLength={3}
                        maxLength={1000}
                        rows={4}
                        required
                        placeholder="Explain why this event cannot be approved..."
                      />
                      <span>{rejectionReason.length}/1000 characters</span>
                      <div>
                        <button
                          type="submit"
                          className="pending-reject-button"
                          disabled={processingId === event.id}
                        >
                          {processingId === event.id ? 'Processing...' : 'Confirm rejection'}
                        </button>
                        <button
                          type="button"
                          className="pending-cancel-button"
                          onClick={() => {
                            setRejectingId(null)
                            setRejectionReason('')
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}