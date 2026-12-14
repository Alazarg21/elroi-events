import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import axios from 'axios'
import { Landmark, Plus, RefreshCw, ShieldCheck, X } from 'lucide-react'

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

type ReceivingAccount = {
  id: string
  provider: string
  accountHolderName: string
  accountNumber: string
  instructions?: string | null
  isActive: boolean
}

type AccountForm = {
  provider: string
  accountHolderName: string
  accountNumber: string
  instructions: string
}

type Props = {
  accessToken: string | null
  memberships: Membership[]
}

const emptyForm: AccountForm = {
  provider: '',
  accountHolderName: '',
  accountNumber: '',
  instructions: '',
}

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message
    if (Array.isArray(message)) return message.join(' ')
    if (typeof message === 'string') {
      if (error.response?.status === 409) {
        return `${message} If this account has already received payments, deactivate it and add a replacement account.`
      }
      return message
    }
  }
  return 'Something went wrong. Please try again.'
}

export default function OrganizerBankAccountsPanel({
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
  const [accounts, setAccounts] = useState<ReceivingAccount[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null)
  const [form, setForm] = useState<AccountForm>(emptyForm)

  useEffect(() => {
    if (!eligibleMemberships.some(
      (membership) => membership.organizer.id === selectedOrganizerId,
    )) {
      setSelectedOrganizerId(eligibleMemberships[0]?.organizer.id ?? '')
    }
  }, [eligibleMemberships, selectedOrganizerId])

  useEffect(() => {
    if (!accessToken || !selectedOrganizerId) {
      setAccounts([])
      return
    }

    let cancelled = false

    const loadAccounts = async () => {
      setLoading(true)
      setError('')
      setNotice('')

      try {
        const response = await axios.get<ReceivingAccount[]>(
          `${API_URL}/organizers/${selectedOrganizerId}/receiving-accounts`,
          { headers: { Authorization: `Bearer ${accessToken}` } },
        )

        if (!cancelled) {
          const data = response.data
          setAccounts(Array.isArray(data) ? data : [])
        }
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadAccounts()
    return () => {
      cancelled = true
    }
  }, [accessToken, selectedOrganizerId, refreshKey])

  const resetForm = () => {
    setForm(emptyForm)
    setEditingAccountId(null)
    setFormOpen(false)
  }

  const startEdit = (account: ReceivingAccount) => {
    setEditingAccountId(account.id)
    setForm({
      provider: account.provider,
      accountHolderName: account.accountHolderName,
      accountNumber: account.accountNumber,
      instructions: account.instructions ?? '',
    })
    setFormOpen(true)
    setError('')
    setNotice('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!accessToken || !selectedOrganizerId) return

    setSaving(true)
    setError('')
    setNotice('')

    const payload = {
      provider: form.provider.trim(),
      accountHolderName: form.accountHolderName.trim(),
      accountNumber: form.accountNumber.trim(),
      instructions: form.instructions.trim() || undefined,
    }

    try {
      const url = `${API_URL}/organizers/${selectedOrganizerId}/receiving-accounts`
      const headers = { Authorization: `Bearer ${accessToken}` }

      if (editingAccountId) {
        await axios.patch(`${url}/${editingAccountId}`, payload, { headers })
        setNotice('Bank account details updated.')
      } else {
        await axios.post(url, payload, { headers })
        setNotice('Bank account added successfully.')
      }

      resetForm()
      setRefreshKey((value) => value + 1)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (account: ReceivingAccount) => {
    if (!accessToken || !selectedOrganizerId) return

    setError('')
    setNotice('')

    try {
      await axios.patch(
        `${API_URL}/organizers/${selectedOrganizerId}/receiving-accounts/${account.id}`,
        { isActive: !account.isActive },
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )
      setNotice(
        account.isActive
          ? 'Bank account deactivated. It will no longer appear at checkout.'
          : 'Bank account activated. It can now appear at checkout.',
      )
      setRefreshKey((value) => value + 1)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  if (!accessToken) {
    return (
      <section className="organizer-dashboard">
        <div className="organizer-dashboard-state">
          Please log in to manage organizer bank accounts.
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
            <h1>Bank Accounts</h1>
          </div>
        </div>
        <div className="organizer-dashboard-state">
          Only an owner of an active, verified organizer can manage its bank accounts.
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
          <h1>Bank Accounts</h1>
          <p>Manage the accounts customers can use when paying for your events.</p>
        </div>
        <Landmark size={34} />
      </div>

      {eligibleMemberships.length > 1 && (
        <div className="organizer-dashboard-selector">
          <label htmlFor="bank-account-organizer">Organizer</label>
          <select
            id="bank-account-organizer"
            value={selectedOrganizerId}
            onChange={(event) => {
              setSelectedOrganizerId(event.target.value)
              resetForm()
            }}
          >
            {eligibleMemberships.map((membership) => (
              <option key={membership.organizer.id} value={membership.organizer.id}>
                {membership.organizer.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="organizer-dashboard-welcome">
        <div>
          <h2>{selectedOrganizer?.name ?? 'Your organizer'}</h2>
          <p>RECEIVING ACCOUNTS</p>
        </div>
        <span className="organizer-dashboard-verified">
          <ShieldCheck size={16} /> Owner access
        </span>
      </div>

      {error && <div className="my-events-alert error">{error}</div>}
      {notice && <div className="my-events-alert success">{notice}</div>}

      <div className="bank-accounts-toolbar">
        <div>
          <h2>Your bank accounts</h2>
          <p>Add more than one account. Customers can select an active account at checkout.</p>
        </div>
        <div className="bank-accounts-actions">
          <button
            className="my-events-secondary-button"
            type="button"
            disabled={loading}
            onClick={() => setRefreshKey((value) => value + 1)}
          >
            <RefreshCw size={15} /> Refresh
          </button>
          <button
            className="my-events-primary-button"
            type="button"
            onClick={() => {
              setForm(emptyForm)
              setEditingAccountId(null)
              setFormOpen((open) => !open)
              setError('')
              setNotice('')
            }}
          >
            <Plus size={16} /> Add bank account
          </button>
        </div>
      </div>

      {formOpen && (
        <div className="my-events-form-card bank-account-form-card">
          <div className="my-events-form-heading">
            <h2>{editingAccountId ? 'Edit bank account' : 'Add a bank account'}</h2>
            <button
              className="my-events-icon-button"
              type="button"
              aria-label="Close form"
              onClick={resetForm}
            >
              <X size={18} />
            </button>
          </div>

          {editingAccountId && (
            <p className="bank-account-help">
              If payments have already been linked to this account, its bank details
              may be locked. You can still deactivate it and add a replacement.
            </p>
          )}

          <form className="my-events-form" onSubmit={handleSubmit}>
            <div className="my-events-form-grid">
              <label>
                Bank or payment provider *
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={form.provider}
                  onChange={(event) => setForm({ ...form, provider: event.target.value })}
                  placeholder="e.g. Commercial Bank of Ethiopia"
                />
              </label>
              <label>
                Account holder name *
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={form.accountHolderName}
                  onChange={(event) => setForm({ ...form, accountHolderName: event.target.value })}
                  placeholder="Name registered on the account"
                />
              </label>
              <label>
                Account number *
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={form.accountNumber}
                  onChange={(event) => setForm({ ...form, accountNumber: event.target.value })}
                  placeholder="Enter account number"
                />
              </label>
            </div>
            <label>
              Payment instructions (optional)
              <textarea
                maxLength={500}
                value={form.instructions}
                onChange={(event) => setForm({ ...form, instructions: event.target.value })}
                placeholder="Optional instructions for customers"
              />
            </label>
            <div className="my-events-form-actions">
              <button className="my-events-secondary-button" type="button" onClick={resetForm}>
                Cancel
              </button>
              <button className="my-events-primary-button" type="submit" disabled={saving}>
                {saving ? 'Saving...' : editingAccountId ? 'Save changes' : 'Add account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="my-events-loading">Loading bank accounts...</div>
      ) : accounts.length === 0 ? (
        <div className="my-events-empty">
          <Landmark size={30} />
          <h3>No bank accounts added yet</h3>
          <p>Add an account so customers can see your payment details when they order tickets.</p>
          {!formOpen && (
            <button
              className="my-events-primary-button"
              type="button"
              onClick={() => setFormOpen(true)}
            >
              <Plus size={16} /> Add your first account
            </button>
          )}
        </div>
      ) : (
        <div className="bank-accounts-list">
          {accounts.map((account) => (
            <article className="bank-account-card" key={account.id}>
              <div className="bank-account-card-top">
                <div className="bank-account-icon"><Landmark size={21} /></div>
                <span className={`my-events-status ${account.isActive ? 'my-events-status-published' : 'my-events-status-draft'}`}>
                  {account.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <h3>{account.provider}</h3>
              <dl>
                <div><dt>Account holder</dt><dd>{account.accountHolderName}</dd></div>
                <div><dt>Account number</dt><dd>{account.accountNumber}</dd></div>
              </dl>
              {account.instructions && <p className="bank-account-instructions">{account.instructions}</p>}
              <div className="bank-account-card-actions">
                <button
                  className="my-events-secondary-button"
                  type="button"
                  onClick={() => startEdit(account)}
                >
                  Edit details
                </button>
                <button
                  className={account.isActive ? 'my-events-text-danger' : 'my-events-primary-button'}
                  type="button"
                  onClick={() => void toggleActive(account)}
                >
                  {account.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
