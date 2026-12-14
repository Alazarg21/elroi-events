import { useState } from 'react'
import type { FormEvent } from 'react'
import axios from 'axios'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'

export default function ResetPasswordPage() {
  const { resetPassword } = useAuth()

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const token = new URLSearchParams(window.location.search).get('token') ?? ''

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')

    if (token.length < 40) {
      setError('This password reset link is invalid or incomplete.')
      return
    }

    if (password.length < 8) {
      setError('Your new password must contain at least 8 characters.')
      return
    }

    if (password !== confirmPassword) {
      setError('The passwords do not match.')
      return
    }

    setSubmitting(true)

    try {
      await resetPassword(token, password)
      setSuccess(true)
      setPassword('')
      setConfirmPassword('')
    } catch (submitError) {
      if (axios.isAxiosError(submitError)) {
        const message = submitError.response?.data?.message
        setError(
          Array.isArray(message)
            ? message.join(' ')
            : typeof message === 'string'
              ? message
              : 'Unable to reset your password. The link may have expired.',
        )
      } else {
        setError('Something went wrong. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="site-shell">
      <section className="auth-backdrop reset-password-page">
        <div className="event-modal auth-modal reset-password-card">
          <div className="auth-modal-content">
            <span className="eyebrow">ELROI EVENTS</span>

            {success ? (
              <>
                <CheckCircle2 size={42} />
                <h2>Your password has been reset.</h2>
                <p className="auth-intro">
                  Your password was changed successfully. You can now sign in
                  using your new password.
                </p>
                <a className="auth-submit reset-login-link" href="/">
                  Return to Elroi Events <ArrowRight size={17} />
                </a>
              </>
            ) : (
              <>
                <h2>Choose a new password.</h2>
                <p className="auth-intro">
                  Enter and confirm your new Elroi Events password.
                </p>

                {!token && (
                  <div className="auth-message auth-error" role="alert">
                    This password reset link is missing its token. Request a
                    new reset email from the login screen.
                  </div>
                )}

                {error && (
                  <div className="auth-message auth-error" role="alert">
                    {error}
                  </div>
                )}

                <form className="auth-form" onSubmit={handleSubmit}>
                  <label>
                    New password
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="At least 8 characters"
                      minLength={8}
                      maxLength={128}
                      required
                    />
                  </label>

                  <label>
                    Confirm new password
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      placeholder="Enter your new password again"
                      minLength={8}
                      maxLength={128}
                      required
                    />
                  </label>

                  <button
                    className="auth-submit"
                    type="submit"
                    disabled={submitting || !token}
                  >
                    {submitting ? 'Please wait...' : 'Reset password'}
                    {!submitting && <ArrowRight size={17} />}
                  </button>
                </form>

                <p className="auth-switch">
                  <a href="/">Return to Elroi Events</a>
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
