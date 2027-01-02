import { useState, type FormEvent } from 'react'
import { CircleDollarSign } from 'lucide-react'
import {
  getAuthErrorMessage,
  sendPasswordReset,
  signInWithGoogle,
  signInWithPassword,
  signUpWithPassword,
  updatePassword,
} from '../../services/authService'
import { isSupabaseConfigured } from '../../services/supabaseClient'
import { useAppStore } from '../../store/appStore'
import AndroidDownloadButton from '../../components/common/AndroidDownloadButton'

type AuthMode = 'login' | 'register' | 'forgot' | 'recovery'

export default function AuthPage({ passwordRecovery = false }: { passwordRecovery?: boolean }) {
  const language = useAppStore((state) => state.language)
  const setLanguage = useAppStore((state) => state.setLanguage)
  const authError = useAppStore((state) => state.authError)
  const setAuthError = useAppStore((state) => state.setAuthError)
  const setPasswordRecovery = useAppStore((state) => state.setPasswordRecovery)
  const notify = useAppStore((state) => state.notify)
  const [selectedMode, setMode] = useState<AuthMode>('login')
  const mode: AuthMode = passwordRecovery ? 'recovery' : selectedMode
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const copy = {
    login: language === 'bn' ? 'লগ ইন' : 'Welcome back',
    register: language === 'bn' ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create your account',
    forgot: language === 'bn' ? 'পাসওয়ার্ড রিসেট' : 'Reset password',
    recovery: language === 'bn' ? 'নতুন পাসওয়ার্ড' : 'Choose a new password',
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setMessage('')
    setAuthError('')

    if (mode !== 'recovery' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(language === 'bn' ? 'সঠিক ইমেইল দিন' : 'Enter a valid email')
      return
    }
    if (mode === 'register' && !name.trim()) {
      setError(language === 'bn' ? 'আপনার নাম দিন' : 'Enter your full name')
      return
    }
    if (mode !== 'forgot' && password.length < 6) {
      setError(
        language === 'bn'
          ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে'
          : 'Password must be at least 6 characters',
      )
      return
    }

    setBusy(true)
    try {
      if (mode === 'login') {
        await signInWithPassword(email.trim(), password)
      } else if (mode === 'register') {
        const hasSession = await signUpWithPassword(email.trim(), password, name.trim())
        if (!hasSession) {
          setMessage(
            language === 'bn'
              ? 'নিবন্ধন সম্পন্ন হয়েছে। ইমেইল যাচাই প্রয়োজন হলে আপনার ইনবক্স দেখুন।'
              : 'Registration submitted. If email confirmation is enabled, check your inbox.',
          )
        }
      } else if (mode === 'forgot') {
        await sendPasswordReset(email.trim())
        setMessage(
          language === 'bn'
            ? 'এই ইমেইলে অ্যাকাউন্ট থাকলে পাসওয়ার্ড রিসেটের নির্দেশনা পাঠানো হবে।'
            : 'If an account exists for this email, reset instructions will be sent.',
        )
      } else {
        await updatePassword(password)
        setPasswordRecovery(false)
        notify(language === 'bn' ? 'পাসওয়ার্ড আপডেট হয়েছে' : 'Password updated')
      }
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  const handleGoogleSignIn = async () => {
    setError('')
    setMessage('')
    setAuthError('')
    setBusy(true)
    try {
      await signInWithGoogle()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark">
            <CircleDollarSign size={22} />
          </div>
          <strong>Splitly</strong>
          <AndroidDownloadButton />
        </div>
        <button
          className="auth-language"
          type="button"
          onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
        >
          {language === 'bn' ? 'English' : 'বাংলা'}
        </button>
        <h1>{copy[mode]}</h1>
        {authError && (
          <div className="auth-error" role="alert">
            {authError}
          </div>
        )}
        <p className="auth-subtitle">
          {mode === 'login'
            ? language === 'bn'
              ? 'আপনার খরচ ও হিসাব পরিচালনা করুন'
              : 'Sign in to manage your shared expenses'
            : mode === 'register'
              ? language === 'bn'
                ? 'খরচ ভাগ করতে একটি অ্যাকাউন্ট শুরু করুন'
                : 'Start sharing expenses with friends'
              : mode === 'recovery'
                ? language === 'bn'
                  ? 'আপনার অ্যাকাউন্টের জন্য নতুন পাসওয়ার্ড দিন'
                  : 'Enter a new password for your account'
                : language === 'bn'
                  ? 'আপনার অ্যাকাউন্টের ইমেইল দিন'
                  : 'Enter your account email to receive reset instructions'}
        </p>
        <form className="auth-form" onSubmit={submit}>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="auth-name">{language === 'bn' ? 'পূর্ণ নাম' : 'Full name'}</label>
              <input
                id="auth-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={language === 'bn' ? 'ইরফান আহমেদ' : 'Irfan Ahmed'}
                autoComplete="name"
                required
              />
            </div>
          )}
          {mode !== 'recovery' && (
            <div className="field">
              <label htmlFor="auth-email">{language === 'bn' ? 'ইমেইল' : 'Email'}</label>
              <input
                id="auth-email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </div>
          )}
          {mode !== 'forgot' && (
            <div className="field">
              <label htmlFor="auth-password">
                {mode === 'recovery'
                  ? language === 'bn'
                    ? 'নতুন পাসওয়ার্ড'
                    : 'New password'
                  : language === 'bn'
                    ? 'পাসওয়ার্ড'
                    : 'Password'}
              </label>
              <input
                id="auth-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                placeholder="••••••••"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
              />
            </div>
          )}
          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}
          {message && (
            <div className="auth-message" role="status">
              {message}
            </div>
          )}
          <button
            className="primary-button full-button"
            type="submit"
            disabled={busy || (mode === 'recovery' && !isSupabaseConfigured)}
          >
            {busy
              ? language === 'bn'
                ? 'অপেক্ষা করুন…'
                : 'Please wait…'
              : mode === 'login'
                ? language === 'bn'
                  ? 'লগ ইন'
                  : 'Log in'
                : mode === 'register'
                  ? language === 'bn'
                    ? 'অ্যাকাউন্ট তৈরি করুন'
                    : 'Create account'
                  : mode === 'recovery'
                    ? language === 'bn'
                      ? 'পাসওয়ার্ড আপডেট'
                      : 'Update password'
                    : language === 'bn'
                      ? 'পাসওয়ার্ড রিসেট'
                      : 'Send reset instructions'}
          </button>
        </form>
        {mode === 'login' && (
          <>
            <button className="auth-link" type="button" onClick={() => setMode('forgot')}>
              {language === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
            </button>
            <div className="auth-divider">
              <span>{language === 'bn' ? 'অথবা' : 'or'}</span>
            </div>
            <button
              className="google-button"
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={busy}
            >
              <span className="google-g">G</span>
              {language === 'bn' ? 'Google দিয়ে চালিয়ে যান' : 'Continue with Google'}
            </button>
          </>
        )}
        {mode === 'forgot' && (
          <button className="auth-link" type="button" onClick={() => setMode('login')}>
            {language === 'bn' ? 'লগ ইন ফিরে যান' : 'Back to login'}
          </button>
        )}
        {mode === 'register' && (
          <>
            <p className="auth-switch">
              {language === 'bn' ? 'ইতিমধ্যে অ্যাকাউন্ট আছে?' : 'Already have an account?'}
            </p>
            <button className="auth-link" type="button" onClick={() => setMode('login')}>
              {language === 'bn' ? 'লগ ইন করুন' : 'Log in'}
            </button>
          </>
        )}
        {mode === 'login' && (
          <>
            <p className="auth-switch">
              {language === 'bn' ? 'নতুন ব্যবহারকারী?' : 'New to Splitly?'}
            </p>
            <button className="auth-link" type="button" onClick={() => setMode('register')}>
              {language === 'bn' ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create an account'}
            </button>
          </>
        )}
      </div>
    </main>
  )
}
