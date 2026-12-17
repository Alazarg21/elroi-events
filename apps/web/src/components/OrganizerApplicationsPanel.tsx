import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  Building2,
  CalendarDays,
  CheckCircle2,
  Mail,
  Phone,
  RefreshCw,
  XCircle,
} from 'lucide-react'

const API_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

type OrganizerStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'

type OrganizerMember = {
  id: string
  role: string
  status: string
  user: {
    id: string
    firstName: string
    lastName: string
    email: string
    phone?: string | null
  }
}

type OrganizerApplication = {
  id: string
  name: string
  slug: string
  description?: string | null
  email?: string | null
  phone?: string | null
  status: OrganizerStatus
  rejectionReason?: string | null
  createdAt: string
  members: OrganizerMember[]
}

type Props = {
  accessToken: string | null
}

export default function OrganizerApplicationsPanel({
  accessToken,
}: Props) {
  const [applications, setApplications] = useState<OrganizerApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState<'PENDING' | 'ALL'>('PENDING')
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [submittingId, setSubmittingId] = useState<string | null>(null)

  const loadApplications = useCallback(async (isRefresh = false) => {
    if (!accessToken) {
      setError('You must be logged in to view organizer applications.')
      setLoading(false)
      return
    }

    if (isRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }

    setError('')

    try {
      const response = await axios.get<OrganizerApplication[]>(
        `${API_URL}/organizers`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      )

      setApplications(Array.isArray(response.data) ? response.data : [])
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.status === 403
            ? 'You do not have permission to manage organizer applications.'
            : err.response?.data?.message ||
                'Unable to load organizer applications.',
        )
      } else {
        setError('Unable to load organizer applications.')
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [accessToken])

  useEffect(() => {
    void loadApplications()
  }, [loadApplications])

  const approveApplication = async (application: OrganizerApplication) => {
    const confirmed = window.confirm(
      `Approve "${application.name}" as an organizer?`,
    )

    if (!confirmed || !accessToken) return

    setSubmittingId(application.id)
    setError('')
    setNotice('')

    try {
      await axios.patch(
        `${API_URL}/organizers/${application.id}/approve`,
        {},
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      )

      setNotice(`${application.name} has been approved.`)
      await loadApplications(true)
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'Approval failed.'
          : 'Approval failed.',
      )
    } finally {
      setSubmittingId(null)
    }
  }

  const rejectApplication = async (application: OrganizerApplication) => {
    const reason = rejectionReason.trim()

    if (reason.length < 3) {
      setError('Please enter a rejection reason of at least 3 characters.')
      return
    }

    if (!accessToken) return

    setSubmittingId(application.id)
    setError('')
    setNotice('')

    try {
      await axios.patch(
        `${API_URL}/organizers/${application.id}/reject`,
        { reason },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      )

      setNotice(`${application.name} has been rejected.`)
      setRejectingId(null)
      setRejectionReason('')
      await loadApplications(true)
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'Rejection failed.'
          : 'Rejection failed.',
      )
    } finally {
      setSubmittingId(null)
    }
  }

  const visibleApplications = applications.filter((application) => {
    if (filter === 'PENDING') {
      return (
        application.status === 'PENDING' ||
        application.status === 'UNDER_REVIEW'
      )
    }

    return true
  })

  const getOwner = (application: OrganizerApplication) =>
    application.members?.find((member) => member.role === 'OWNER')?.user

  const formatDate = (date: string) =>
    new Intl.DateTimeFormat('en-ET', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(date))

  return (
    <section className="organizer-applications">
      <div className="organizer-applications-header">
        <div>
          <span className="organizer-applications-eyebrow">
            SUPER ADMIN
          </span>
          <h2>Organizer Applications</h2>
          <p>Review and manage requests to become verified organizers.</p>
        </div>

        <button
          type="button"
          className="organizer-applications-refresh"
          onClick={() => void loadApplications(true)}
          disabled={refreshing || loading}
        >
          <RefreshCw size={16} className={refreshing ? 'is-spinning' : ''} />
          Refresh
        </button>
      </div>

      <div className="organizer-applications-toolbar">
        <div className="organizer-applications-count">
          <strong>{applications.length}</strong>
          <span>Total applications</span>
        </div>

        <div className="organizer-applications-filters">
          <button
            type="button"
            className={filter === 'PENDING' ? 'active' : ''}
            onClick={() => setFilter('PENDING')}
          >
            Pending
          </button>
          <button
            type="button"
            className={filter === 'ALL' ? 'active' : ''}
            onClick={() => setFilter('ALL')}
          >
            All applications
          </button>
        </div>
      </div>

      {error && (
        <div className="organizer-applications-message error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="organizer-applications-message success">
          <CheckCircle2 size={18} />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="organizer-applications-empty">
          Loading organizer applications...
        </div>
      ) : visibleApplications.length === 0 ? (
        <div className="organizer-applications-empty">
          <Building2 size={30} />
          <h3>No applications found</h3>
          <p>
            {filter === 'PENDING'
              ? 'There are no applications waiting for review.'
              : 'No organizer applications have been submitted yet.'}
          </p>
        </div>
      ) : (
        <div className="organizer-applications-list">
          {visibleApplications.map((application) => {
            const owner = getOwner(application)
            const isPending =
              application.status === 'PENDING' ||
              application.status === 'UNDER_REVIEW'
            const isSubmitting = submittingId === application.id

            return (
              <article
                className="organizer-application-card"
                key={application.id}
              >
                <div className="organizer-application-card-header">
                  <div className="organizer-application-title">
                    <div className="organizer-application-icon">
                      <Building2 size={21} />
                    </div>
                    <div>
                      <h3>{application.name}</h3>
                      <span>{application.slug}</span>
                    </div>
                  </div>

                  <span
                    className={`organizer-application-status ${application.status.toLowerCase()}`}
                  >
                    {application.status.replace('_', ' ')}
                  </span>
                </div>

                {application.description && (
                  <p className="organizer-application-description">
                    {application.description}
                  </p>
                )}

                <div className="organizer-application-details">
                  <div>
                    <strong>Applicant</strong>
                    <span>
                      {owner
                        ? `${owner.firstName} ${owner.lastName}`
                        : 'Applicant information unavailable'}
                    </span>
                  </div>

                  <div>
                    <strong>
                      <Mail size={14} /> Email
                    </strong>
                    <span>{owner?.email || application.email || '—'}</span>
                  </div>

                  <div>
                    <strong>
                      <Phone size={14} /> Phone
                    </strong>
                    <span>{owner?.phone || application.phone || '—'}</span>
                  </div>

                  <div>
                    <strong>
                      <CalendarDays size={14} /> Submitted
                    </strong>
                    <span>{formatDate(application.createdAt)}</span>
                  </div>
                </div>

                {application.status === 'REJECTED' &&
                  application.rejectionReason && (
                    <div className="organizer-application-rejection">
                      <strong>Rejection reason</strong>
                      <p>{application.rejectionReason}</p>
                    </div>
                  )}

                {isPending && (
                  <div className="organizer-application-actions">
                    {rejectingId === application.id ? (
                      <div className="organizer-application-reject-form">
                        <label htmlFor={`reason-${application.id}`}>
                          Rejection reason
                        </label>
                        <textarea
                          id={`reason-${application.id}`}
                          value={rejectionReason}
                          onChange={(event) =>
                            setRejectionReason(event.target.value)
                          }
                          placeholder="Explain why this application is being rejected..."
                          rows={3}
                          maxLength={1000}
                        />
                        <div className="organizer-application-reject-buttons">
                          <button
                            type="button"
                            className="organizer-application-cancel"
                            onClick={() => {
                              setRejectingId(null)
                              setRejectionReason('')
                              setError('')
                            }}
                            disabled={isSubmitting}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="organizer-application-reject"
                            onClick={() =>
                              void rejectApplication(application)
                            }
                            disabled={isSubmitting}
                          >
                            <XCircle size={16} />
                            {isSubmitting
                              ? 'Submitting...'
                              : 'Confirm rejection'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="organizer-application-approve"
                          onClick={() => void approveApplication(application)}
                          disabled={isSubmitting}
                        >
                          <CheckCircle2 size={16} />
                          {isSubmitting ? 'Processing...' : 'Approve'}
                        </button>

                        <button
                          type="button"
                          className="organizer-application-reject"
                          onClick={() => {
                            setRejectingId(application.id)
                            setRejectionReason('')
                            setError('')
                          }}
                          disabled={isSubmitting}
                        >
                          <XCircle size={16} />
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
