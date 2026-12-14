import { useEffect, useState } from 'react'
import axios from 'axios'
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Coins,
  RefreshCw,
  ShieldCheck,
  Ticket,
  XCircle,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

type OrganizerMembership = {
  role: string
  status: string
  organizer: {
    id: string
    name: string
    status: string
  }
}

type DashboardData = {
  organizer: {
    id: string
    name: string
    status: string
  }
  permissions: {
    role: string
    canManageEvents: boolean
    canViewFinancials: boolean
  }
  statistics: {
    totalEvents: number
    eventsByStatus: {
      draft: number
      pendingApproval: number
      approved: number
      published: number
      rejected: number
    }
    ticketsSold: number
    confirmedRevenue: number | null
    currency: string
  }
}

type Props = {
  accessToken: string | null
  memberships: OrganizerMembership[]
}

const formatMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-ET', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount)

export default function OrganizerDashboard({
  accessToken,
  memberships,
}: Props) {
  const eligibleMemberships = memberships.filter(
    (membership) =>
      membership.status === 'ACTIVE' &&
      membership.organizer.status === 'VERIFIED' &&
      ['OWNER', 'MANAGER', 'PAYMENT_VERIFIER'].includes(membership.role),
  )

  const [selectedOrganizerId, setSelectedOrganizerId] = useState(
    eligibleMemberships[0]?.organizer.id ?? '',
  )
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    if (!eligibleMemberships.some(
      (membership) => membership.organizer.id === selectedOrganizerId,
    )) {
      setSelectedOrganizerId(eligibleMemberships[0]?.organizer.id ?? '')
    }
  }, [selectedOrganizerId, eligibleMemberships])

  useEffect(() => {
    if (!accessToken || !selectedOrganizerId) {
      setDashboard(null)
      return
    }

    let cancelled = false

    const loadDashboard = async () => {
      setLoading(true)
      setError('')
      setDashboard(null)

      try {
        const response = await axios.get<DashboardData>(
          `${API_URL}/organizers/${selectedOrganizerId}/dashboard`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          },
        )

        if (!cancelled) {
          setDashboard(response.data)
        }
      } catch (err) {
        if (!cancelled) {
          if (axios.isAxiosError(err)) {
            const message = err.response?.data?.message
            setError(
              Array.isArray(message)
                ? message.join(' ')
                : message || 'Unable to load your organizer dashboard.',
            )
          } else {
            setError('Unable to load your organizer dashboard.')
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadDashboard()

    return () => {
      cancelled = true
    }
  }, [accessToken, selectedOrganizerId, retryKey])

  if (!accessToken) {
    return (
      <section className="organizer-dashboard">
        <div className="organizer-dashboard-state">
          Please log in to view your organizer dashboard.
        </div>
      </section>
    )
  }

  if (eligibleMemberships.length === 0) {
    return (
      <section className="organizer-dashboard">
        <div className="organizer-dashboard-heading">
          <span className="organizer-dashboard-eyebrow">
            ORGANIZER CENTRE
          </span>
          <h1>Organizer Dashboard</h1>
        </div>
        <div className="organizer-dashboard-state">
          You do not currently have an active membership in a verified
          organizer account.
        </div>
      </section>
    )
  }

  const statistics = dashboard?.statistics
  const permissions = dashboard?.permissions

  return (
    <section className="organizer-dashboard">
      <div className="organizer-dashboard-heading">
        <div>
          <span className="organizer-dashboard-eyebrow">
            ORGANIZER CENTRE
          </span>
          <h1>Organizer Dashboard</h1>
          <p>Monitor your events and track your organizer activity.</p>
        </div>

        <ShieldCheck size={30} />
      </div>

      {eligibleMemberships.length > 1 && (
        <div className="organizer-dashboard-selector">
          <label htmlFor="organizer-dashboard-select">
            Select organizer
          </label>
          <select
            id="organizer-dashboard-select"
            value={selectedOrganizerId}
            onChange={(event) => setSelectedOrganizerId(event.target.value)}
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

      {loading ? (
        <div className="organizer-dashboard-state">
          Loading organizer statistics...
        </div>
      ) : error ? (
        <div className="organizer-dashboard-state organizer-dashboard-error">
          <p>{error}</p>
          <button
            type="button"
            className="organizer-dashboard-retry"
            onClick={() => setRetryKey((key) => key + 1)}
          >
            <RefreshCw size={16} />
            Retry
          </button>
        </div>
      ) : dashboard && statistics && permissions ? (
        <>
          <div className="organizer-dashboard-welcome">
            <div>
              <h2>{dashboard.organizer.name}</h2>
              <p>
                {permissions.role.replaceAll('_', ' ')} �{' '}
                {dashboard.organizer.status}
              </p>
            </div>
            <span className="organizer-dashboard-verified">
              <CheckCircle2 size={15} />
              Verified
            </span>
          </div>

          <div className="organizer-stat-grid">
            <article className="organizer-stat-card">
              <span className="organizer-stat-icon">
                <CalendarDays size={21} />
              </span>
              <p>Total events</p>
              <strong>{statistics.totalEvents}</strong>
            </article>

            <article className="organizer-stat-card">
              <span className="organizer-stat-icon">
                <Ticket size={21} />
              </span>
              <p>Tickets sold</p>
              <strong>{statistics.ticketsSold}</strong>
            </article>

            {permissions.canViewFinancials && (
              <article className="organizer-stat-card">
                <span className="organizer-stat-icon">
                  <Coins size={21} />
                </span>
                <p>Confirmed revenue</p>
                <strong>
                  {statistics.confirmedRevenue === null
                    ? '�'
                    : formatMoney(
                        statistics.confirmedRevenue,
                        statistics.currency,
                      )}
                </strong>
              </article>
            )}
          </div>

          <div className="organizer-dashboard-card">
            <div className="organizer-dashboard-card-heading">
              <div>
                <h2>Event overview</h2>
                <p>Track your events through the approval process.</p>
              </div>
            </div>

            <div className="organizer-status-grid">
              <div className="organizer-status-item">
                <span>Draft</span>
                <strong>{statistics.eventsByStatus.draft}</strong>
              </div>
              <div className="organizer-status-item">
                <span>
                  <Clock3 size={15} /> Pending approval
                </span>
                <strong>{statistics.eventsByStatus.pendingApproval}</strong>
              </div>
              <div className="organizer-status-item">
                <span>
                  <CheckCircle2 size={15} /> Approved
                </span>
                <strong>{statistics.eventsByStatus.approved}</strong>
              </div>
              <div className="organizer-status-item">
                <span>
                  <Ticket size={15} /> Published
                </span>
                <strong>{statistics.eventsByStatus.published}</strong>
              </div>
              <div className="organizer-status-item">
                <span>
                  <XCircle size={15} /> Rejected
                </span>
                <strong>{statistics.eventsByStatus.rejected}</strong>
              </div>
            </div>
          </div>

          <div className="organizer-dashboard-permissions">
            <ShieldCheck size={18} />
            <span>
              {permissions.canManageEvents
                ? 'You can manage events for this organizer.'
                : 'You have read-only event access.'}
              {permissions.canViewFinancials
                ? ' You can view financial summaries.'
                : ' Financial summaries are restricted for your role.'}
            </span>
          </div>
        </>
      ) : null}
    </section>
  )
}
