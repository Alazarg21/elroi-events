
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import axios from 'axios'
import { CheckCircle2, Clock3, RefreshCw, Send, XCircle } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

type OrganizerRecord = {
  id: string
  name: string
  description?: string | null
  email?: string | null
  phone?: string | null
  status: string
  rejectionReason?: string | null
  createdAt?: string
}

type Props = {
  accessToken: string | null
  refreshUser: () => Promise<void>
}

type FormValues = {
  name: string
  description: string
  email: string
  phone: string
}

const emptyForm: FormValues = {
  name: '',
  description: '',
  email: '',
  phone: '',
}

const translations = {
  EN: {
    title: 'Become an Organizer',
    subtitle: 'Register your organization to start creating and managing events on Elroi Events.',
    name: 'Organization name',
    description: 'Description',
    email: 'Contact email',
    phone: 'Contact phone',
    namePlaceholder: 'Enter your organization name',
    descriptionPlaceholder: 'Tell us about your organization',
    emailPlaceholder: 'organization@example.com',
    phonePlaceholder: 'Your contact number',
    submit: 'Submit application',
    submitting: 'Submitting...',
    refresh: 'Refresh status',
    applications: 'Your applications',
    loading: 'Loading your applications...',
    noApplications: 'You have not submitted an organizer application yet.',
    pending: 'Pending review',
    underReview: 'Under review',
    verified: 'Approved',
    rejected: 'Rejected',
    rejectionReason: 'Reason',
    pendingInfo: 'Your application has been submitted. Please wait for the administration team to review it.',
    verifiedInfo: 'Your organization is approved. You can now access your organizer tools.',
    rejectedInfo: 'Your application was not approved. You may submit a new application after addressing the feedback.',
    success: 'Your organizer application was submitted successfully.',
    loadError: 'Could not load your applications. Please try again.',
    submitError: 'Could not submit your application. Please try again.',
    loginRequired: 'Please log in to register an organization.',
    required: 'Organization name is required.',
    dashboard: 'Your organizer access is ready. Refresh your profile to see your organizer tools.',
    noToken: 'Your session has expired. Please log in again.',
  },
  AM: {
    title: 'አዘጋጅ ይሁኑ',
    subtitle: 'በኤልሮይ ኢቨንትስ ዝግጅቶችን ለመፍጠርና ለማስተዳደር ድርጅትዎን ይመዝግቡ።',
    name: 'የድርጅት ስም',
    description: 'መግለጫ',
    email: 'የኢሜይል አድራሻ',
    phone: 'ስልክ ቁጥር',
    namePlaceholder: 'የድርጅትዎን ስም ያስገቡ',
    descriptionPlaceholder: 'ስለ ድርጅትዎ ይግለጹ',
    emailPlaceholder: 'organization@example.com',
    phonePlaceholder: 'የመገኛ ስልክ ቁጥር',
    submit: 'ማመልከቻ ያስገቡ',
    submitting: 'በመላክ ላይ...',
    refresh: 'ሁኔታን ያድሱ',
    applications: 'ማመልከቻዎችዎ',
    loading: 'ማመልከቻዎች በመጫን ላይ...',
    noApplications: 'እስካሁን የአዘጋጅነት ማመልከቻ አላስገቡም።',
    pending: 'ግምገማ በመጠባበቅ ላይ',
    underReview: 'በግምገማ ላይ',
    verified: 'ጸድቋል',
    rejected: 'ውድቅ ተደርጓል',
    rejectionReason: 'ምክንያት',
    pendingInfo: 'ማመልከቻዎ ተልኳል። እባክዎ የአስተዳደር ቡድኑ እስኪገመግመው ይጠብቁ።',
    verifiedInfo: 'ድርጅትዎ ጸድቋል። አሁን የአዘጋጅነት መሳሪያዎችን መጠቀም ይችላሉ።',
    rejectedInfo: 'ማመልከቻዎ አልጸደቀም። አስተያየቱን ካስተካከሉ በኋላ እንደገና ማመልከት ይችላሉ።',
    success: 'የአዘጋጅነት ማመልከቻዎ በተሳካ ሁኔታ ተልኳል።',
    loadError: 'ማመልከቻዎችን መጫን አልተቻለም። እንደገና ይሞክሩ።',
    submitError: 'ማመልከቻዎን መላክ አልተቻለም። እንደገና ይሞክሩ።',
    loginRequired: 'ድርጅት ለመመዝገብ እባክዎ ይግቡ።',
    required: 'የድርጅት ስም ያስፈልጋል።',
    dashboard: 'የአዘጋጅነት ፈቃድዎ ዝግጁ ነው። የአዘጋጅነት መሳሪያዎችን ለማየት መገለጫዎን ያድሱ።',
    noToken: 'የመግቢያ ጊዜዎ አብቅቷል። እንደገና ይግቡ።',
  },
  TI: {
    title: 'ኣዳላዊ ይኹኑ',
    subtitle: 'ኣብ ኤልሮይ ኢቨንትስ ፍጻመታት ንምፍጣርን ንምምሕዳርን ትካልኩም ይመዝግቡ።',
    name: 'ሽም ትካል',
    description: 'መግለጺ',
    email: 'ኢመይል መራኸቢ',
    phone: 'ቁጽሪ ተሌፎን',
    namePlaceholder: 'ሽም ትካልኩም የእትዉ',
    descriptionPlaceholder: 'ብዛዕባ ትካልኩም ግለጹ',
    emailPlaceholder: 'organization@example.com',
    phonePlaceholder: 'ቁጽሪ መራኸቢ',
    submit: 'መመልከቲ ስደዱ',
    submitting: 'ይስደድ ኣሎ...',
    refresh: 'ኩነታት ኣሐድሱ',
    applications: 'መመልከቲታትኩም',
    loading: 'መመልከቲታት ይጽዓኑ ኣለዉ...',
    noApplications: 'ገና መመልከቲ ኣዳላዊ ኣየቕረብኩምን።',
    pending: 'ገምጋም ይጽበ',
    underReview: 'ኣብ ገምጋም ይርከብ',
    verified: 'ጸዲቑ',
    rejected: 'ተነጺጉ',
    rejectionReason: 'ምኽንያት',
    pendingInfo: 'መመልከቲኹም ተላኢኹ ኣሎ። ብኽብረትኩም ክሳብ ምምሕዳር ይግምግሞ ተጸበዩ።',
    verifiedInfo: 'ትካልኩም ጸዲቑ ኣሎ። ሕጂ ናይ ኣዳላዊ መሳርሒታት ክትጥቀሙ ትኽእሉ።',
    rejectedInfo: 'መመልከቲኹም ኣይጸደቐን። ነቲ ርእይቶ ድሕሪ ምእራም እንደገና ክትልእኩ ትኽእሉ።',
    success: 'መመልከቲ ኣዳላዊኹም ብዓወት ተላኢኹ።',
    loadError: 'መመልከቲታት ምጽዓን ኣይተኻእለን። እንደገና ፈትኑ።',
    submitError: 'መመልከቲኹም ምስዳድ ኣይተኻእለን። እንደገና ፈትኑ።',
    loginRequired: 'ትካል ንምምዝጋብ ብኽብረትኩም እቶዉ።',
    required: 'ሽም ትካል የድሊ።',
    dashboard: 'ፍቓድ ኣዳላዊኹም ድሉው እዩ። ናይ ኣዳላዊ መሳርሒታት ንምርኣይ ፕሮፋይልኩም ኣሐድሱ።',
    noToken: 'ግዜ ክፍለግ ኣብቂዑ። እንደገና እቶዉ።',
  },
}

export default function OrganizerRegistrationPanel({
  accessToken,
  refreshUser,
}: Props) {
  const { language } = useLanguage()
  const copy = translations[language]
  const [form, setForm] = useState<FormValues>(emptyForm)
  const [applications, setApplications] = useState<OrganizerRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [pageError, setPageError] = useState('')
  const [notice, setNotice] = useState('')

  const loadApplications = useCallback(async () => {
    if (!accessToken) {
      setPageError(copy.loginRequired)
      setLoading(false)
      return
    }

    setLoading(true)
    setPageError('')

    try {
      const response = await axios.get<OrganizerRecord[]>(
        `${API_URL}/organizers/mine`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      )

      const records = Array.isArray(response.data) ? response.data : []
      setApplications(records)

      if (records.some((item) => item.status === 'VERIFIED')) {
        try {
          await refreshUser()
        } catch {
          // The application status remains visible even if profile refresh fails.
        }
      }
    } catch {
      setPageError(copy.loadError)
    } finally {
      setLoading(false)
    }
  }, [accessToken, copy.loginRequired, copy.loadError, refreshUser])

  useEffect(() => {
    void loadApplications()
  }, [loadApplications])

  const hasActiveApplication = applications.some(
    (item) => ['PENDING', 'UNDER_REVIEW', 'VERIFIED'].includes(item.status),
  )

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setNotice('')
    setPageError('')

    if (!accessToken) {
      setPageError(copy.loginRequired)
      return
    }

    if (form.name.trim().length < 2) {
      setPageError(copy.required)
      return
    }

    setSubmitting(true)

    try {
      await axios.post(
        `${API_URL}/organizers`,
        {
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          email: form.email.trim() || undefined,
          phone: form.phone.trim() || undefined,
        },
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      )

      setForm(emptyForm)
      setNotice(copy.success)
      await loadApplications()
    } catch (error) {
      const message = axios.isAxiosError(error)
        ? error.response?.data?.message
        : null

      setPageError(
        typeof message === 'string'
          ? message
          : Array.isArray(message)
            ? message.join(', ')
            : copy.submitError,
      )
    } finally {
      setSubmitting(false)
    }
  }

  const statusText = (status: string) => {
    if (status === 'PENDING') return copy.pending
    if (status === 'UNDER_REVIEW') return copy.underReview
    if (status === 'VERIFIED') return copy.verified
    if (status === 'REJECTED') return copy.rejected
    return status.replaceAll('_', ' ')
  }

  const statusIcon = (status: string) => {
    if (status === 'VERIFIED') return <CheckCircle2 size={18} />
    if (status === 'REJECTED') return <XCircle size={18} />
    return <Clock3 size={18} />
  }

  return (
    <section className="organizer-registration">
      <div className="organizer-registration-header">
        <div>
          <p className="section-eyebrow">ELROI EVENTS</p>
          <h2>{copy.title}</h2>
          <p>{copy.subtitle}</p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadApplications()}
          disabled={loading}
        >
          <RefreshCw size={16} />
          {copy.refresh}
        </button>
      </div>

      {pageError && (
        <div className="organizer-registration-message error" role="alert">
          {pageError}
        </div>
      )}

      {notice && (
        <div className="organizer-registration-message success" role="status">
          {notice}
        </div>
      )}

      <div className="organizer-registration-grid">
        {!hasActiveApplication && (
          <form className="organizer-registration-form" onSubmit={handleSubmit}>
            <h3>{copy.title}</h3>

            <label>
              {copy.name} *
              <input
                type="text"
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, name: event.target.value }))
                }
                placeholder={copy.namePlaceholder}
                minLength={2}
                maxLength={120}
                required
              />
            </label>

            <label>
              {copy.description}
              <textarea
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                placeholder={copy.descriptionPlaceholder}
                maxLength={2000}
                rows={4}
              />
            </label>

            <label>
              {copy.email}
              <input
                type="email"
                value={form.email}
                onChange={(event) =>
                  setForm((current) => ({ ...current, email: event.target.value }))
                }
                placeholder={copy.emailPlaceholder}
                maxLength={255}
              />
            </label>

            <label>
              {copy.phone}
              <input
                type="tel"
                value={form.phone}
                onChange={(event) =>
                  setForm((current) => ({ ...current, phone: event.target.value }))
                }
                placeholder={copy.phonePlaceholder}
                maxLength={30}
              />
            </label>

            <button
              type="submit"
              className="primary-button"
              disabled={submitting || loading}
            >
              <Send size={16} />
              {submitting ? copy.submitting : copy.submit}
            </button>
          </form>
        )}

        <div className="organizer-registration-applications">
          <h3>{copy.applications}</h3>

          {loading ? (
            <p>{copy.loading}</p>
          ) : applications.length === 0 ? (
            <p>{copy.noApplications}</p>
          ) : (
            applications.map((application) => (
              <article
                className="organizer-application-card"
                key={application.id}
              >
                <div className="organizer-application-heading">
                  <h4>{application.name}</h4>
                  <span
                    className={`organizer-application-status status-${application.status.toLowerCase()}`}
                  >
                    {statusIcon(application.status)}
                    {statusText(application.status)}
                  </span>
                </div>

                {application.description && <p>{application.description}</p>}

                {application.status === 'PENDING' ||
                application.status === 'UNDER_REVIEW' ? (
                  <p>{copy.pendingInfo}</p>
                ) : null}

                {application.status === 'VERIFIED' && (
                  <p>{copy.verifiedInfo}</p>
                )}

                {application.status === 'REJECTED' && (
                  <>
                    <p>{copy.rejectedInfo}</p>
                    {application.rejectionReason && (
                      <p>
                        <strong>{copy.rejectionReason}:</strong>{' '}
                        {application.rejectionReason}
                      </p>
                    )}
                  </>
                )}
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
