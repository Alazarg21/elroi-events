import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import axios from 'axios'
import {
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Users,
  UserRoundX,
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

type OrganizerMember = {
  id: string
  role: 'OWNER' | 'MANAGER' | 'PAYMENT_VERIFIER'
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED'
  createdAt: string
  user: {
    id: string
    email: string
    firstName?: string | null
    lastName?: string | null
    phone?: string | null
    status?: string
  }
}

type Props = {
  accessToken: string | null
  memberships: Membership[]
}

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message
    if (Array.isArray(message)) return message.join(' ')
    if (typeof message === 'string') return message
  }

  return 'Something went wrong. Please try again.'
}

export default function OrganizerTeamPanel({
  accessToken,
  memberships,
}: Props) {
  const eligibleMemberships = useMemo(
    () =>
      memberships.filter(
        (membership) =>
          membership.status === 'ACTIVE' &&
          membership.role === 'OWNER' &&
          membership.organizer.status === 'VERIFIED',
      ),
    [memberships],
  )

  const [selectedOrganizerId, setSelectedOrganizerId] = useState(
    eligibleMemberships[0]?.organizer.id ?? '',
  )
  const [members, setMembers] = useState<OrganizerMember[]>([])
  const [selectedRoles, setSelectedRoles] = useState<Record<string, string>>({})
  const [email, setEmail] = useState('')
  const [newRole, setNewRole] = useState<'MANAGER' | 'PAYMENT_VERIFIER'>('MANAGER')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savingMemberId, setSavingMemberId] = useState<string | null>(null)
  const [deactivatingMemberId, setDeactivatingMemberId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (
      !eligibleMemberships.some(
        (membership) => membership.organizer.id === selectedOrganizerId,
      )
    ) {
      setSelectedOrganizerId(eligibleMemberships[0]?.organizer.id ?? '')
    }
  }, [eligibleMemberships, selectedOrganizerId])

  useEffect(() => {
    if (!accessToken || !selectedOrganizerId) {
      setMembers([])
      return
    }

    let cancelled = false

    const loadMembers = async () => {
      setLoading(true)
      setError('')
      setNotice('')

      try {
        const response = await axios.get<OrganizerMember[]>(
          `${API_URL}/organizers/${selectedOrganizerId}/members`,
          { headers: { Authorization: `Bearer ${accessToken}` } },
        )

        if (!cancelled) {
          const data = Array.isArray(response.data) ? response.data : []
          setMembers(data)

          setSelectedRoles(
            Object.fromEntries(
              data.map((member) => [member.id, member.role]),
            ),
          )
        }
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadMembers()

    return () => {
      cancelled = true
    }
  }, [accessToken, selectedOrganizerId, refreshKey])

  const refreshMembers = () => {
    setRefreshKey((value) => value + 1)
  }

  const handleAddMember = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!accessToken || !selectedOrganizerId) return

    setSaving(true)
    setError('')
    setNotice('')

    try {
      await axios.post(
        `${API_URL}/organizers/${selectedOrganizerId}/members`,
        {
          email: email.trim(),
          role: newRole,
        },
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )

      setEmail('')
      setNewRole('MANAGER')
      setNotice('Team member added successfully.')
      refreshMembers()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleRoleSave = async (member: OrganizerMember) => {
    if (!accessToken || !selectedOrganizerId) return

    const role = selectedRoles[member.id]
    if (
      role !== 'MANAGER' &&
      role !== 'PAYMENT_VERIFIER'
    ) {
      return
    }

    setSavingMemberId(member.id)
    setError('')
    setNotice('')

    try {
      await axios.patch(
        `${API_URL}/organizers/${selectedOrganizerId}/members/${member.id}`,
        { role },
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )

      setNotice(`Role updated for ${member.user.email}.`)
      refreshMembers()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSavingMemberId(null)
    }
  }

  const handleDeactivate = async (member: OrganizerMember) => {
    if (!accessToken || !selectedOrganizerId) return

    setDeactivatingMemberId(member.id)
    setError('')
    setNotice('')

    try {
      await axios.patch(
        `${API_URL}/organizers/${selectedOrganizerId}/members/${member.id}/deactivate`,
        {},
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )

      setNotice(`${member.user.email} has been deactivated.`)
      refreshMembers()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setDeactivatingMemberId(null)
    }
  }

  if (!accessToken) {
    return (
      <section className="organizer-dashboard">
        <div className="organizer-dashboard-state">
          Please log in to manage your organizer team.
        </div>
      </section>
    )
  }

  if (eligibleMemberships.length === 0) {
    return (
      <section className="organizer-dashboard">
        <div className="organizer-dashboard-heading">
          <div>
            <span className="organizer-dashboard-eyebrow">ORGANIZER CENTRE</span>
            <h1>Team Management</h1>
          </div>
        </div>
        <div className="organizer-dashboard-state">
          Only an owner of an active, verified organizer can manage its team.
        </div>
      </section>
    )
  }

  const selectedOrganizer = eligibleMemberships.find(
    (membership) => membership.organizer.id === selectedOrganizerId,
  )?.organizer

  return (
    <section className="organizer-dashboard bank-accounts-page">
      <div className="organizer-dashboard-heading">
        <div>
          <span className="organizer-dashboard-eyebrow">ORGANIZER CENTRE</span>
          <h1>Team Management</h1>
          <p>Manage the people who help operate your events.</p>
        </div>
        <Users size={34} />
      </div>

      {eligibleMemberships.length > 1 && (
        <div className="organizer-dashboard-selector">
          <label htmlFor="team-organizer">Organizer</label>
          <select
            id="team-organizer"
            value={selectedOrganizerId}
            onChange={(event) => {
              setSelectedOrganizerId(event.target.value)
              setEmail('')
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

      <div className="organizer-dashboard-welcome">
        <div>
          <h2>{selectedOrganizer?.name ?? 'Your organizer'}</h2>
          <p>ORGANIZER TEAM</p>
        </div>
        <span className="organizer-dashboard-verified">
          <ShieldCheck size={16} /> Owner access
        </span>
      </div>

      {error && <div className="my-events-alert error">{error}</div>}
      {notice && <div className="my-events-alert success">{notice}</div>}

      <div className="my-events-form-card">
        <div className="my-events-form-heading">
          <h2><UserPlus size={19} /> Add a team member</h2>
        </div>
        <p className="bank-account-help">
          Enter the email address of an existing Elroi Events user. The member
          will be added to this organizer immediately.
        </p>

        <form className="my-events-form" onSubmit={handleAddMember}>
          <div className="my-events-form-grid">
            <label>
              Registered user's email *
              <input
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
              />
            </label>

            <label>
              Organizer role *
              <select
                value={newRole}
                onChange={(event) =>
                  setNewRole(event.target.value as 'MANAGER' | 'PAYMENT_VERIFIER')
                }
              >
                <option value="MANAGER">Manager</option>
                <option value="PAYMENT_VERIFIER">Payment Verifier</option>
              </select>
            </label>
          </div>

          <div className="my-events-form-actions">
            <button
              className="my-events-primary-button"
              type="submit"
              disabled={saving}
            >
              <UserPlus size={16} />
              {saving ? 'Adding member...' : 'Add team member'}
            </button>
          </div>
        </form>
      </div>

      <div className="bank-accounts-toolbar">
        <div>
          <h2>Team members</h2>
          <p>Manage member roles and access to this organizer.</p>
        </div>
        <button
          className="my-events-secondary-button"
          type="button"
          disabled={loading}
          onClick={refreshMembers}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="my-events-loading">Loading team members...</div>
      ) : members.length === 0 ? (
        <div className="my-events-empty">
          <Users size={30} />
          <h3>No team members found</h3>
          <p>Add an existing Elroi Events user to help manage this organizer.</p>
        </div>
      ) : (
        <div className="bank-accounts-list">
          {members.map((member) => {
            const fullName = [
              member.user.firstName,
              member.user.lastName,
            ].filter(Boolean).join(' ')

            const isOwner = member.role === 'OWNER'

            return (
              <article className="bank-account-card" key={member.id}>
                <div className="bank-account-card-top">
                  <div className="bank-account-icon">
                    <Users size={21} />
                  </div>
                  <span
                    className={`my-events-status ${
                      member.status === 'ACTIVE'
                        ? 'my-events-status-published'
                        : 'my-events-status-draft'
                    }`}
                  >
                    {member.status}
                  </span>
                </div>

                <h3>{fullName || member.user.email}</h3>
                <p>{member.user.email}</p>
                {member.user.phone && <p>{member.user.phone}</p>}

                <dl>
                  <div>
                    <dt>Role</dt>
                    <dd>
                      {member.role === 'PAYMENT_VERIFIER'
                        ? 'Payment Verifier'
                        : member.role === 'OWNER'
                          ? 'Owner'
                          : 'Manager'}
                    </dd>
                  </div>
                  <div>
                    <dt>Member since</dt>
                    <dd>
                      {new Date(member.createdAt).toLocaleDateString()}
                    </dd>
                  </div>
                </dl>

                {isOwner ? (
                  <p className="bank-account-help">
                    Owner access is protected and cannot be changed here.
                  </p>
                ) : (
                  <div className="bank-account-card-actions">
                    <label className="team-role-control">
                      <span>Change role</span>
                      <select
                        value={selectedRoles[member.id] ?? member.role}
                        onChange={(event) =>
                          setSelectedRoles((current) => ({
                            ...current,
                            [member.id]: event.target.value,
                          }))
                        }
                      >
                        <option value="MANAGER">Manager</option>
                        <option value="PAYMENT_VERIFIER">Payment Verifier</option>
                      </select>
                    </label>

                    <button
                      className="my-events-secondary-button"
                      type="button"
                      disabled={
                        savingMemberId === member.id ||
                        selectedRoles[member.id] === member.role
                      }
                      onClick={() => void handleRoleSave(member)}
                    >
                      {savingMemberId === member.id ? 'Saving...' : 'Save role'}
                    </button>

                    {member.status !== 'SUSPENDED' && (
                      <button
                        className="my-events-text-danger"
                        type="button"
                        disabled={deactivatingMemberId === member.id}
                        onClick={() => void handleDeactivate(member)}
                      >
                        <UserRoundX size={15} />
                        {deactivatingMemberId === member.id
                          ? 'Deactivating...'
                          : 'Deactivate'}
                      </button>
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
