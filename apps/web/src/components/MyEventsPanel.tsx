import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import axios from 'axios'
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Edit3,
  Plus,
  RefreshCw,
  Send,
  Ticket,
  X,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

type Membership = {
  role: string
  status: string
  organizer: {
    id: string
    name: string
    status: string
  }
}

type Props = {
  accessToken: string | null
  memberships: Membership[]
}

type EventRecord = {
  id: string
  title: string
  description?: string | null
  status: string
  startsAt: string
  endsAt: string
  salesStartAt?: string | null
  salesEndAt?: string | null
  rejectionReason?: string | null
  category?: { id: string; name: string }
  venue?: { id: string; name: string; address?: string; city?: string } | null
  organizer: { id: string; name: string; status: string }
}

type Category = {
  id: string
  name: string
}

type Venue = {
  id: string
  name: string
  address: string
  city: string
}

type TicketTypeRecord = {
  id: string
  name: string
  description?: string | null
  price: number | string
  quantity: number
  soldQuantity: number
  reservedQuantity: number
  availableQuantity: number
  status: string
  minPerOrder: number
  maxPerOrder: number
}

type EventForm = {
  title: string
  description: string
  categoryId: string
  venueName: string
  venueAddress: string
  venueCity: string
  startsAt: string
  endsAt: string
  salesStartAt: string
  salesEndAt: string
}

type TicketForm = {
  name: string
  description: string
  price: string
  quantity: string
  minPerOrder: string
  maxPerOrder: string
}

const emptyEventForm: EventForm = {
  title: '',
  description: '',
  categoryId: '',
  venueName: '',
  venueAddress: '',
  venueCity: '',
  startsAt: '',
  endsAt: '',
  salesStartAt: '',
  salesEndAt: '',
}

const emptyTicketForm: TicketForm = {
  name: '',
  description: '',
  price: '0',
  quantity: '100',
  minPerOrder: '1',
  maxPerOrder: '10',
}

function toLocalDateTime(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 16)
}

function toIso(value: string) {
  return value ? new Date(value).toISOString() : undefined
}

function formatDate(value?: string | null) {
  if (!value) return 'Not set'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not set'
  return date.toLocaleString()
}

function statusLabel(status: string) {
  return status.replaceAll('_', ' ').toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function statusClass(status: string) {
  return `my-events-status my-events-status-${status.toLowerCase()}`
}

export default function MyEventsPanel({ accessToken, memberships }: Props) {
  const eligibleMemberships = useMemo(
    () =>
      memberships.filter(
        (membership) =>
          membership.status === 'ACTIVE' &&
          ['OWNER', 'MANAGER'].includes(membership.role) &&
          membership.organizer.status === 'VERIFIED',
      ),
    [memberships],
  )

  const [selectedOrganizerId, setSelectedOrganizerId] = useState(
    eligibleMemberships[0]?.organizer.id ?? '',
  )
  const [events, setEvents] = useState<EventRecord[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [venues, setVenues] = useState<Venue[]>([])
  const [loading, setLoading] = useState(false)
  const [pageError, setPageError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const [formOpen, setFormOpen] = useState(false)
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [eventForm, setEventForm] = useState<EventForm>(emptyEventForm)
  const [savingEvent, setSavingEvent] = useState(false)

  const [ticketEvent, setTicketEvent] = useState<EventRecord | null>(null)
  const [ticketTypes, setTicketTypes] = useState<TicketTypeRecord[]>([])
  const [ticketLoading, setTicketLoading] = useState(false)
  const [ticketError, setTicketError] = useState('')
  const [ticketNotice, setTicketNotice] = useState('')
  const [ticketForm, setTicketForm] = useState<TicketForm>(emptyTicketForm)
  const [savingTicket, setSavingTicket] = useState(false)

  const headers = useMemo(
    () => ({
      Authorization: `Bearer ${accessToken}`,
    }),
    [accessToken],
  )

  useEffect(() => {
    if (
      selectedOrganizerId &&
      !eligibleMemberships.some(
        (membership) => membership.organizer.id === selectedOrganizerId,
      )
    ) {
      setSelectedOrganizerId(eligibleMemberships[0]?.organizer.id ?? '')
    }
  }, [eligibleMemberships, selectedOrganizerId])

  const loadPage = useCallback(async () => {
    if (!accessToken || !selectedOrganizerId) {
      setEvents([])
      setCategories([])
      setVenues([])
      return
    }

    setLoading(true)
    setPageError('')

    try {
      const [eventResponse, categoryResponse, venueResponse] =
        await Promise.all([
          axios.get<EventRecord[]>(`${API_URL}/events/mine`, { headers }),
          axios.get<Category[]>(`${API_URL}/categories`),
          axios.get<Venue[]>(`${API_URL}/venues/mine`, {
            headers,
            params: { organizerId: selectedOrganizerId },
          }),
        ])

      setEvents(
        eventResponse.data.filter(
          (event) => event.organizer.id === selectedOrganizerId,
        ),
      )
      setCategories(categoryResponse.data)
      setVenues(venueResponse.data)
    } catch (error) {
      setPageError(
        axios.isAxiosError(error)
          ? error.response?.data?.message || 'Could not load your events.'
          : 'Could not load your events.',
      )
    } finally {
      setLoading(false)
    }
  }, [accessToken, headers, selectedOrganizerId])

  useEffect(() => {
    void loadPage()
  }, [loadPage, refreshKey])

  const updateEventField = (
    field: keyof EventForm,
    value: string,
  ) => {
    setEventForm((current) => ({ ...current, [field]: value }))
  }

  function openCreateForm() {
    setEditingEventId(null)
    setEventForm(emptyEventForm)
    setPageError('')
    setNotice('')
    setFormOpen(true)
  }

  function openEditForm(event: EventRecord) {
    setEditingEventId(event.id)
    setEventForm({
      title: event.title,
      description: event.description ?? '',
      categoryId: event.category?.id ?? '',
      venueName: event.venue?.name ?? '',
      venueAddress: event.venue?.address ?? '',
      venueCity: event.venue?.city ?? '',
      startsAt: toLocalDateTime(event.startsAt),
      endsAt: toLocalDateTime(event.endsAt),
      salesStartAt: toLocalDateTime(event.salesStartAt),
      salesEndAt: toLocalDateTime(event.salesEndAt),
    })
    setPageError('')
    setNotice('')
    setFormOpen(true)
  }
  async function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!accessToken || !selectedOrganizerId) return

    if (new Date(eventForm.endsAt) <= new Date(eventForm.startsAt)) {
      setPageError('The event end date must be after the start date.')
      return
    }

    const venueName = eventForm.venueName.trim()
    const venueAddress = eventForm.venueAddress.trim()
    const venueCity = eventForm.venueCity.trim()

    const venueFieldsFilled = [venueName, venueAddress, venueCity].filter(Boolean).length

    if (venueFieldsFilled > 0 && venueFieldsFilled < 3) {
      setPageError('Please enter the venue name, address, and city, or leave all three fields empty.')
      return
    }

    setSavingEvent(true)
    setPageError('')

    try {
      let venueId: string | null = null

      if (venueName && venueAddress && venueCity) {
        const normalize = (value: string) => value.trim().toLowerCase()

        const existingVenue = venues.find(
          (venue) =>
            normalize(venue.name) === normalize(venueName) &&
            normalize(venue.address) === normalize(venueAddress) &&
            normalize(venue.city) === normalize(venueCity),
        )

        if (existingVenue) {
          venueId = existingVenue.id
        } else {
          const venueResponse = await axios.post(
            `${API_URL}/venues`,
            {
              organizerId: selectedOrganizerId,
              name: venueName,
              address: venueAddress,
              city: venueCity,
              country: 'Ethiopia',
            },
            { headers },
          )

          venueId = venueResponse.data.id
        }
      }

      const payload = {
        title: eventForm.title.trim(),
        description: eventForm.description.trim() || undefined,
        categoryId: eventForm.categoryId,
        venueId,
        startsAt: toIso(eventForm.startsAt),
        endsAt: toIso(eventForm.endsAt),
        salesStartAt: toIso(eventForm.salesStartAt),
        salesEndAt: toIso(eventForm.salesEndAt),
        ...(!editingEventId ? { organizerId: selectedOrganizerId } : {}),
      }

      if (editingEventId) {
        await axios.patch(
          `${API_URL}/events/${editingEventId}`,
          payload,
          { headers },
        )
        setNotice('Event updated successfully.')
      } else {
        await axios.post(`${API_URL}/events`, payload, { headers })
        setNotice('Event draft created successfully.')
      }

      setFormOpen(false)
      setEditingEventId(null)
      setEventForm(emptyEventForm)
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setPageError(
        axios.isAxiosError(error)
          ? error.response?.data?.message || 'Could not save the event.'
          : 'Could not save the event.',
      )
    } finally {
      setSavingEvent(false)
    }
  }
  async function submitForApproval(event: EventRecord) {
    if (!accessToken) return

    const confirmed = window.confirm(
      `Submit "${event.title}" for administrator approval?`,
    )
    if (!confirmed) return

    setPageError('')
    setNotice('')

    try {
      await axios.post(
        `${API_URL}/events/${event.id}/submit`,
        {},
        { headers },
      )
      setNotice('Event submitted for approval.')
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setPageError(
        axios.isAxiosError(error)
          ? error.response?.data?.message || 'Could not submit the event.'
          : 'Could not submit the event.',
      )
    }
  }

  async function publishEvent(event: EventRecord) {
    if (!accessToken) return

    const confirmed = window.confirm(
      `Publish "${event.title}"? It will become visible to customers.`,
    )
    if (!confirmed) return

    setPageError('')
    setNotice('')

    try {
      await axios.patch(
        `${API_URL}/events/${event.id}/publish`,
        {},
        { headers },
      )
      setNotice('Event published successfully.')
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setPageError(
        axios.isAxiosError(error)
          ? error.response?.data?.message || 'Could not publish the event.'
          : 'Could not publish the event.',
      )
    }
  }

  async function openTicketManager(event: EventRecord) {
    if (!accessToken) return

    setTicketEvent(event)
    setTicketTypes([])
    setTicketError('')
    setTicketNotice('')
    setTicketLoading(true)

    try {
      const response = await axios.get<TicketTypeRecord[]>(
        `${API_URL}/events/${event.id}/ticket-types/manage`,
        { headers },
      )
      setTicketTypes(response.data)
    } catch (error) {
      setTicketError(
        axios.isAxiosError(error)
          ? error.response?.data?.message || 'Could not load ticket types.'
          : 'Could not load ticket types.',
      )
    } finally {
      setTicketLoading(false)
    }
  }

  async function createTicketType(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!accessToken || !ticketEvent) return

    setSavingTicket(true)
    setTicketError('')
    setTicketNotice('')

    try {
      await axios.post(
        `${API_URL}/events/${ticketEvent.id}/ticket-types`,
        {
          name: ticketForm.name.trim(),
          description: ticketForm.description.trim() || undefined,
          price: Number(ticketForm.price),
          quantity: Number(ticketForm.quantity),
          minPerOrder: Number(ticketForm.minPerOrder),
          maxPerOrder: Number(ticketForm.maxPerOrder),
        },
        { headers },
      )

      const response = await axios.get<TicketTypeRecord[]>(
        `${API_URL}/events/${ticketEvent.id}/ticket-types/manage`,
        { headers },
      )
      setTicketTypes(response.data)
      setTicketForm(emptyTicketForm)
      setTicketNotice('Ticket type created successfully.')
    } catch (error) {
      setTicketError(
        axios.isAxiosError(error)
          ? error.response?.data?.message || 'Could not create ticket type.'
          : 'Could not create ticket type.',
      )
    } finally {
      setSavingTicket(false)
    }
  }

  async function deactivateTicketType(ticketType: TicketTypeRecord) {
    if (!accessToken || !ticketEvent) return

    if (!window.confirm(`Deactivate "${ticketType.name}"?`)) return

    setTicketError('')
    setTicketNotice('')

    try {
      await axios.patch(
        `${API_URL}/ticket-types/${ticketType.id}/deactivate`,
        {},
        { headers },
      )
      const response = await axios.get<TicketTypeRecord[]>(
        `${API_URL}/events/${ticketEvent.id}/ticket-types/manage`,
        { headers },
      )
      setTicketTypes(response.data)
      setTicketNotice('Ticket type deactivated.')
    } catch (error) {
      setTicketError(
        axios.isAxiosError(error)
          ? error.response?.data?.message || 'Could not deactivate ticket type.'
          : 'Could not deactivate ticket type.',
      )
    }
  }

  if (eligibleMemberships.length === 0) {
    return (
      <section className="my-events-page">
        <div className="my-events-empty">
          <CalendarDays size={34} />
          <h2>Organizer access required</h2>
          <p>
            My Events is available to active owners and managers of verified
            organizers.
          </p>
        </div>
      </section>
    )
  }

  return (
    <section className="my-events-page">
      <div className="my-events-heading">
        <div>
          <span className="my-events-eyebrow">ORGANIZER WORKSPACE</span>
          <h1>My Events</h1>
          <p>Create events, manage ticket types, and follow approval status.</p>
        </div>
        <button
          className="my-events-primary-button"
          type="button"
          onClick={openCreateForm}
          disabled={!selectedOrganizerId}
        >
          <Plus size={17} /> Create event
        </button>
      </div>

      {eligibleMemberships.length > 1 && (
        <div className="my-events-organizer-select">
          <label htmlFor="my-events-organizer">Organizer</label>
          <select
            id="my-events-organizer"
            value={selectedOrganizerId}
            onChange={(event) => {
              setSelectedOrganizerId(event.target.value)
              setTicketEvent(null)
              setFormOpen(false)
              setNotice('')
            }}
          >
            {eligibleMemberships.map((membership) => (
              <option
                key={membership.organizer.id}
                value={membership.organizer.id}
              >
                {membership.organizer.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {pageError && <div className="my-events-alert error">{pageError}</div>}
      {notice && <div className="my-events-alert success">{notice}</div>}

      {formOpen && (
        <div className="my-events-form-card">
          <div className="my-events-form-heading">
            <h2>{editingEventId ? 'Edit event' : 'Create event draft'}</h2>
            <button
              type="button"
              className="my-events-icon-button"
              onClick={() => setFormOpen(false)}
              aria-label="Close event form"
            >
              <X size={19} />
            </button>
          </div>

          <form onSubmit={saveEvent} className="my-events-form">
            <label>
              Event title *
              <input
                required
                minLength={3}
                maxLength={180}
                value={eventForm.title}
                onChange={(event) =>
                  updateEventField('title', event.target.value)
                }
                placeholder="Enter event title"
              />
            </label>

            <label>
              Description
              <textarea
                rows={4}
                maxLength={10000}
                value={eventForm.description}
                onChange={(event) =>
                  updateEventField('description', event.target.value)
                }
                placeholder="Describe your event"
              />
            </label>

            <div className="my-events-form-grid">
              <label>
                Category *
                <select
                  required
                  value={eventForm.categoryId}
                  onChange={(event) =>
                    updateEventField('categoryId', event.target.value)
                  }
                >
                  <option value="">Choose a category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Venue name
                <input
                  type="text"
                  value={eventForm.venueName}
                  onChange={(event) => updateEventField('venueName', event.target.value)}
                  placeholder="e.g. Addis Ababa Stadium"
                />
              </label>

              <label>
                Venue address
                <input
                  type="text"
                  value={eventForm.venueAddress}
                  onChange={(event) => updateEventField('venueAddress', event.target.value)}
                  placeholder="Street, area, or landmark"
                />
              </label>

              <label>
                City
                <input
                  type="text"
                  value={eventForm.venueCity}
                  onChange={(event) => updateEventField('venueCity', event.target.value)}
                  placeholder="e.g. Addis Ababa"
                />
              </label>

              <label>
                Event starts *
                <input
                  required
                  type="datetime-local"
                  value={eventForm.startsAt}
                  onChange={(event) =>
                    updateEventField('startsAt', event.target.value)
                  }
                />
              </label>

              <label>
                Event ends *
                <input
                  required
                  type="datetime-local"
                  value={eventForm.endsAt}
                  onChange={(event) =>
                    updateEventField('endsAt', event.target.value)
                  }
                />
              </label>

              <label>
                Ticket sales start
                <input
                  type="datetime-local"
                  value={eventForm.salesStartAt}
                  onChange={(event) =>
                    updateEventField('salesStartAt', event.target.value)
                  }
                />
              </label>

              <label>
                Ticket sales end
                <input
                  type="datetime-local"
                  value={eventForm.salesEndAt}
                  onChange={(event) =>
                    updateEventField('salesEndAt', event.target.value)
                  }
                />
              </label>
            </div>

            <div className="my-events-form-actions">
              <button
                type="button"
                className="my-events-secondary-button"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="my-events-primary-button"
                disabled={savingEvent}
              >
                {savingEvent ? 'Saving...' : 'Save draft'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="my-events-list-heading">
        <h2>Your events</h2>
        <button
          type="button"
          className="my-events-refresh"
          onClick={() => setRefreshKey((key) => key + 1)}
          disabled={loading}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="my-events-loading">Loading your events...</div>
      ) : events.length === 0 ? (
        <div className="my-events-empty">
          <CalendarDays size={34} />
          <h3>No events yet</h3>
          <p>Create your first event draft to get started.</p>
          <button
            type="button"
            className="my-events-primary-button"
            onClick={openCreateForm}
          >
            <Plus size={17} /> Create your first event
          </button>
        </div>
      ) : (
        <div className="my-events-list">
          {events.map((event) => (
            <article className="my-events-card" key={event.id}>
              <div className="my-events-card-top">
                <div>
                  <span className={statusClass(event.status)}>
                    {statusLabel(event.status)}
                  </span>
                  <h3>{event.title}</h3>
                  <p className="my-events-category">
                    {event.category?.name ?? 'Uncategorized'}
                    {event.venue?.name ? ` · ${event.venue.name}` : ''}
                  </p>
                </div>
              </div>

              <div className="my-events-dates">
                <span><CalendarDays size={15} /> Starts: {formatDate(event.startsAt)}</span>
                <span><Clock3 size={15} /> Ends: {formatDate(event.endsAt)}</span>
              </div>

              {event.status === 'REJECTED' && event.rejectionReason && (
                <div className="my-events-rejection">
                  <strong>Review feedback:</strong> {event.rejectionReason}
                </div>
              )}

              <div className="my-events-card-actions">
                {['DRAFT', 'REJECTED'].includes(event.status) && (
                  <>
                    <button
                      type="button"
                      className="my-events-secondary-button"
                      onClick={() => openEditForm(event)}
                    >
                      <Edit3 size={15} /> Edit
                    </button>
                    <button
                      type="button"
                      className="my-events-primary-button"
                      onClick={() => void submitForApproval(event)}
                    >
                      <Send size={15} /> Submit for approval
                    </button>
                  </>
                )}

                {event.status === 'PENDING_APPROVAL' && (
                  <span className="my-events-action-note">
                    <Clock3 size={16} /> Waiting for administrator review
                  </span>
                )}

                {event.status === 'APPROVED' && (
                  <button
                    type="button"
                    className="my-events-primary-button"
                    onClick={() => void publishEvent(event)}
                  >
                    <CheckCircle2 size={16} /> Publish event
                  </button>
                )}

                {event.status === 'PUBLISHED' && (
                  <span className="my-events-action-note">
                    <CheckCircle2 size={16} /> Visible to customers
                  </span>
                )}

                {!['CANCELLED', 'COMPLETED'].includes(event.status) && (
                  <button
                    type="button"
                    className="my-events-secondary-button"
                    onClick={() => void openTicketManager(event)}
                  >
                    <Ticket size={15} /> Manage tickets
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {ticketEvent && (
        <div className="my-events-modal-backdrop">
          <section
            className="my-events-ticket-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="my-events-ticket-title"
          >
            <div className="my-events-form-heading">
              <div>
                <span className="my-events-eyebrow">TICKET INVENTORY</span>
                <h2 id="my-events-ticket-title">{ticketEvent.title}</h2>
              </div>
              <button
                type="button"
                className="my-events-icon-button"
                onClick={() => setTicketEvent(null)}
                aria-label="Close ticket manager"
              >
                <X size={19} />
              </button>
            </div>

            {ticketError && (
              <div className="my-events-alert error">{ticketError}</div>
            )}
            {ticketNotice && (
              <div className="my-events-alert success">{ticketNotice}</div>
            )}

            {ticketLoading ? (
              <div className="my-events-loading">Loading ticket types...</div>
            ) : (
              <>
                <div className="my-events-ticket-list">
                  {ticketTypes.length === 0 ? (
                    <p>No ticket types have been created for this event.</p>
                  ) : (
                    ticketTypes.map((ticketType) => (
                      <div className="my-events-ticket-row" key={ticketType.id}>
                        <div>
                          <strong>{ticketType.name}</strong>
                          <span>
                            ETB {Number(ticketType.price).toFixed(2)} ·{' '}
                            {ticketType.availableQuantity} available
                          </span>
                          <small>
                            Sold: {ticketType.soldQuantity} · Reserved:{' '}
                            {ticketType.reservedQuantity} · {ticketType.status}
                          </small>
                        </div>
                        {ticketType.status === 'ACTIVE' && (
                          <button
                            type="button"
                            className="my-events-text-danger"
                            onClick={() => void deactivateTicketType(ticketType)}
                          >
                            Deactivate
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <form
                  className="my-events-form my-events-ticket-form"
                  onSubmit={createTicketType}
                >
                  <h3>Add ticket type</h3>
                  <div className="my-events-form-grid">
                    <label>
                      Ticket name *
                      <input
                        required
                        minLength={2}
                        maxLength={100}
                        value={ticketForm.name}
                        onChange={(event) =>
                          setTicketForm((current) => ({
                            ...current,
                            name: event.target.value,
                          }))
                        }
                        placeholder="e.g. Regular"
                      />
                    </label>
                    <label>
                      Price (ETB) *
                      <input
                        required
                        type="number"
                        min="0"
                        step="0.01"
                        value={ticketForm.price}
                        onChange={(event) =>
                          setTicketForm((current) => ({
                            ...current,
                            price: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label>
                      Quantity *
                      <input
                        required
                        type="number"
                        min="1"
                        step="1"
                        value={ticketForm.quantity}
                        onChange={(event) =>
                          setTicketForm((current) => ({
                            ...current,
                            quantity: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label>
                      Minimum per order
                      <input
                        required
                        type="number"
                        min="1"
                        step="1"
                        value={ticketForm.minPerOrder}
                        onChange={(event) =>
                          setTicketForm((current) => ({
                            ...current,
                            minPerOrder: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label>
                      Maximum per order
                      <input
                        required
                        type="number"
                        min="1"
                        step="1"
                        value={ticketForm.maxPerOrder}
                        onChange={(event) =>
                          setTicketForm((current) => ({
                            ...current,
                            maxPerOrder: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label>
                      Description
                      <input
                        maxLength={2000}
                        value={ticketForm.description}
                        onChange={(event) =>
                          setTicketForm((current) => ({
                            ...current,
                            description: event.target.value,
                          }))
                        }
                        placeholder="Optional details"
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="my-events-primary-button"
                    disabled={savingTicket}
                  >
                    <Plus size={16} />
                    {savingTicket ? 'Adding...' : 'Add ticket type'}
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </section>
  )
}
