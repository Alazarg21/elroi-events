import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CheckCircle2, Save, UserRound } from 'lucide-react'
import axios from 'axios'
import { useAuth } from '../auth/AuthContext'

export default function ProfilePanel() {
  const { user, updateProfile } = useAuth()

  const [firstName, setFirstName] = useState(user?.firstName ?? '')
  const [lastName, setLastName] = useState(user?.lastName ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [language, setLanguage] = useState<'EN' | 'AM' | 'TI'>(
    user?.language ?? 'EN',
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (!user) return

    setFirstName(user.firstName)
    setLastName(user.lastName ?? '')
    setPhone(user.phone ?? '')
    setLanguage(user.language)
  }, [user])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (firstName.trim().length < 2) {
      setError('First name must contain at least 2 characters.')
      return
    }

    setSaving(true)

    try {
      await updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim() || null,
        phone: phone.trim() || null,
        language,
      })

      setSuccess('Your profile has been updated successfully.')
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const message = err.response?.data?.message
        setError(
          Array.isArray(message)
            ? message.join(' ')
            : message || 'Unable to update your profile. Please try again.',
        )
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to update your profile. Please try again.',
        )
      }
    } finally {
      setSaving(false)
    }
  }

  if (!user) {
    return (
      <section className="profile-page">
        <div className="profile-card">
          <p>Please log in to view your profile.</p>
        </div>
      </section>
    )
  }

  return (
    <section className="profile-page">
      <div className="profile-heading">
        <div className="profile-heading-icon">
          <UserRound size={23} />
        </div>
        <div>
          <span className="profile-eyebrow">ACCOUNT SETTINGS</span>
          <h1>My Profile</h1>
          <p>Manage your personal information and preferences.</p>
        </div>
      </div>

      <div className="profile-card">
        <div className="profile-card-heading">
          <div>
            <h2>Personal information</h2>
            <p>Keep your account details up to date.</p>
          </div>
        </div>

        <form className="profile-form" onSubmit={handleSubmit}>
          <div className="profile-form-grid">
            <div className="profile-field">
              <label htmlFor="profile-first-name">First name</label>
              <input
                id="profile-first-name"
                type="text"
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                minLength={2}
                maxLength={80}
                required
              />
            </div>

            <div className="profile-field">
              <label htmlFor="profile-last-name">Last name</label>
              <input
                id="profile-last-name"
                type="text"
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                maxLength={80}
              />
            </div>

            <div className="profile-field">
              <label htmlFor="profile-email">Email address</label>
              <input
                id="profile-email"
                type="email"
                value={user.email ?? ''}
                disabled
              />
              <span className="profile-field-help">
                Email address cannot be changed here.
              </span>
            </div>

            <div className="profile-field">
              <label htmlFor="profile-phone">Phone number</label>
              <input
                id="profile-phone"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+251..."
              />
            </div>

            <div className="profile-field">
              <label htmlFor="profile-language">Preferred language</label>
              <select
                id="profile-language"
                value={language}
                onChange={(event) =>
                  setLanguage(event.target.value as 'EN' | 'AM' | 'TI')
                }
              >
                <option value="EN">English</option>
                <option value="AM">Amharic</option>
                <option value="TI">Tigrinya</option>
              </select>
            </div>

            <div className="profile-field">
              <label htmlFor="profile-status">Account status</label>
              <input
                id="profile-status"
                type="text"
                value={user.status}
                disabled
              />
            </div>
          </div>

          {error && (
            <div className="profile-alert profile-alert-error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="profile-alert profile-alert-success" role="status">
              <CheckCircle2 size={17} />
              {success}
            </div>
          )}

          <div className="profile-form-actions">
            <button
              className="profile-save-button"
              type="submit"
              disabled={saving}
            >
              <Save size={16} />
              {saving ? 'Saving changes...' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
