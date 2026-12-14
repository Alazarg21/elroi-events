import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import axios from 'axios'
import { ArrowRight, X } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'

const errorMessage = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message

    if (Array.isArray(message)) return message.join(' ')
    if (typeof message === 'string') return message

    if (error.response?.status === 409) {
      return 'An account with these details already exists.'
    }

    if (error.response?.status === 403) {
      return 'This account is not currently allowed to sign in.'
    }
  }

  return 'Something went wrong. Please try again.'
}

export type AuthMode = 'login' | 'register'

type ModalMode = AuthMode | 'forgot'

type AuthModalProps = {
  open: boolean
  initialMode: AuthMode
  onClose: () => void
}

export default function AuthModal({
  open,
  initialMode,
  onClose,
}: AuthModalProps) {
  const {
    login,
    register,
    forgotPassword,
    isLoading: sessionLoading,
  } = useAuth()

  const [mode, setMode] = useState<ModalMode>(initialMode)
  const [identifier, setIdentifier] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [password, setPassword] = useState('')
  const [language, setLanguage] = useState<'EN' | 'AM' | 'TI'>('EN')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (open) {
      setMode(initialMode)
      setError('')
      setSuccess('')
      setPassword('')
    }
  }, [open, initialMode])

  if (!open) return null

  const switchMode = (nextMode: ModalMode) => {
    setMode(nextMode)
    setError('')
    setSuccess('')
    setPassword('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (mode === 'forgot') {
      if (!email.trim()) {
        setError('Enter your registered email address.')
        return
      }

      setSubmitting(true)

      try {
        const message = await forgotPassword(email)
        setSuccess(message)
      } catch (submitError) {
        setError(errorMessage(submitError))
      } finally {
        setSubmitting(false)
      }

      return
    }

    if (password.length < 8) {
      setError('Your password must contain at least 8 characters.')
      return
    }

    if (mode === 'login' && !identifier.trim()) {
      setError('Enter your email address or phone number.')
      return
    }

    if (mode === 'register') {
      if (firstName.trim().length < 2) {
        setError('Your first name must contain at least 2 characters.')
        return
      }

      if (!email.trim() && !phone.trim()) {
        setError('Provide an email address or phone number.')
        return
      }
    }

    setSubmitting(true)

    try {
      if (mode === 'login') {
        await login(identifier, password)
        onClose()
      } else {
        await register({
          ...(email.trim()
            ? { email: email.trim().toLowerCase() }
            : {}),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          firstName: firstName.trim(),
          ...(lastName.trim() ? { lastName: lastName.trim() } : {}),
          password,
          language,
        })

        setSuccess('Registration successful. You can now log in.')
        setIdentifier(email.trim() || phone.trim())
        setPassword('')
      }
    } catch (submitError) {
      setError(errorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  const title =
    mode === 'login'
      ? 'Welcome back.'
      : mode === 'register'
        ? 'Create your account.'
        : 'Reset your password.'

  const intro =
    mode === 'login'
      ? 'Sign in to continue to your events and tickets.'
      : mode === 'register'
        ? 'Join Elroi Events and keep your experiences together.'
        : 'Enter the email address associated with your account. We will send password reset instructions if an account matches.'

  return (
    <div
      className="modal-backdrop auth-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="event-modal auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <button
          className="modal-close"
          type="button"
          onClick={onClose}
          aria-label="Close authentication"
        >
          <X size={21} />
        </button>

        <div className="auth-modal-content">
          <span className="eyebrow">WELCOME TO ELROI EVENTS</span>

          <h2 id="auth-modal-title">{title}</h2>

          <p className="auth-intro">{intro}</p>

          {error && (
            <div className="auth-message auth-error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="auth-message auth-success" role="status">
              {success}
              {mode === 'register' && (
                <button
                  type="button"
                  className="auth-switch-link"
                  onClick={() => switchMode('login')}
                >
                  Go to log in
                </button>
              )}
            </div>
          )}

          {!(mode === 'forgot' && success) && (
            <form className="auth-form" onSubmit={handleSubmit}>
              {mode === 'forgot' ? (
                <label>
                  Email address
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    maxLength={254}
                    required
                  />
                </label>
              ) : mode === 'login' ? (
                <label>
                  Email address or phone number
                  <input
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    placeholder="Email or phone number"
                    required
                  />
                </label>
              ) : (
                <>
                  <label>
                    First name
                    <input
                      type="text"
                      autoComplete="given-name"
                      value={firstName}
                      onChange={(event) => setFirstName(event.target.value)}
                      placeholder="Your first name"
                      minLength={2}
                      maxLength={80}
                      required
                    />
                  </label>

                  <label>
                    Last name <span className="auth-optional">(optional)</span>
                    <input
                      type="text"
                      autoComplete="family-name"
                      value={lastName}
                      onChange={(event) => setLastName(event.target.value)}
                      placeholder="Your last name"
                      maxLength={80}
                    />
                  </label>

                  <label>
                    Email address <span className="auth-optional">(optional)</span>
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@example.com"
                      maxLength={254}
                    />
                  </label>

                  <label>
                    Phone number <span className="auth-optional">(optional)</span>
                    <input
                      type="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="+251..."
                    />
                  </label>

                  <label>
                    Preferred language
                    <select
                      value={language}
                      onChange={(event) =>
                        setLanguage(event.target.value as 'EN' | 'AM' | 'TI')
                      }
                    >
                      <option value="EN">English</option>
                      <option value="AM">Amharic</option>
                      <option value="TI">Tigrinya</option>
                    </select>
                  </label>
                </>
              )}

              {mode !== 'forgot' && (
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete={
                      mode === 'login' ? 'current-password' : 'new-password'
                    }
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="At least 8 characters"
                    minLength={8}
                    maxLength={128}
                    required
                  />
                </label>
              )}

              {mode === 'login' && (
                <div className="auth-forgot-row">
                  <button
                    type="button"
                    className="auth-switch-link"
                    onClick={() => {
                      setEmail(identifier.includes('@') ? identifier : '')
                      switchMode('forgot')
                    }}
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                className="auth-submit"
                type="submit"
                disabled={submitting || sessionLoading}
              >
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Log in'
                    : mode === 'register'
                      ? 'Create account'
                      : 'Send reset instructions'}
                {!submitting && <ArrowRight size={17} />}
              </button>
            </form>
          )}

          <p className="auth-switch">
            {mode === 'login' ? (
              <>
                Don't have an account?
                <button
                  type="button"
                  className="auth-switch-link"
                  onClick={() => switchMode('register')}
                >
                  Create account
                </button>
              </>
            ) : mode === 'register' ? (
              <>
                Already have an account?
                <button
                  type="button"
                  className="auth-switch-link"
                  onClick={() => switchMode('login')}
                >
                  Log in
                </button>
              </>
            ) : (
              <button
                type="button"
                className="auth-switch-link"
                onClick={() => switchMode('login')}
              >
                Back to log in
              </button>
            )}
          </p>
        </div>
      </section>
    </div>
  )
}
