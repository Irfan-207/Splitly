import { useState, type FormEvent } from 'react'
import { CircleDollarSign } from 'lucide-react'
import { useAppStore } from '../../store/appStore'
import { isSupabaseConfigured } from '../../services/supabaseClient'
import { updatePassword } from '../../services/authService'

export default function AuthPage({ passwordRecovery = false }: { passwordRecovery?: boolean }) {
  const language = useAppStore((state) => state.language)
  const setLanguage = useAppStore((state) => state.setLanguage)
  const authError = useAppStore((state) => state.authError)
  const setPasswordRecovery = useAppStore((state) => state.setPasswordRecovery)
  const notify = useAppStore((state) => state.notify)
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'recovery'>(
    passwordRecovery ? 'recovery' : 'login',
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const copy = {
    login: language === 'bn' ? 'লগ ইন' : 'Welcome back',
    register: language === 'bn' ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create your account',
    forgot: language === 'bn' ? 'পাসওয়ার্ড রিসেট (ডেমো)' : 'Reset password (demo only)',
    recovery: language === 'bn' ? 'নতুন পাসওয়ার্ড' : 'Choose a new password',
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setMessage('')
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
    if (mode !== 'recovery') {
      setMessage(
        language === 'bn'
          ? mode === 'forgot'
            ? 'ডেমো মাত্র: পাসওয়ার্ড রিসেট সংযুক্ত নয়। কোনো ইমেইল পাঠানো হয়নি।'
            : mode === 'register'
              ? 'ডেমো মাত্র: অ্যাকাউন্ট তৈরি সংযুক্ত নয়। কোনো অ্যাকাউন্ট তৈরি হয়নি।'
              : 'ডেমো মাত্র: লগ ইন সংযুক্ত নয়।'
          : mode === 'forgot'
            ? 'Demo only: password reset is not connected. No email was sent.'
            : mode === 'register'
              ? 'Demo only: account creation is not connected. No account was created.'
              : 'Demo only: login is not connected.',
      )
      return
    }
    if (!isSupabaseConfigured) {
      setError(
        language === 'bn'
          ? 'পাসওয়ার্ড পরিবর্তনের জন্য Supabase সংযোগ প্রয়োজন।'
          : 'Password update requires a Supabase connection.',
      )
      return
    }
    setBusy(true)
    try {
      await updatePassword(password)
      setPasswordRecovery(false)
      notify(language === 'bn' ? 'পাসওয়ার্ড আপডেট হয়েছে' : 'Password updated')
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : language === 'bn'
            ? 'পাসওয়ার্ড পরিবর্তন করা যায়নি'
            : 'Unable to update password',
      )
    } finally {
      setBusy(false)
    }
  }

  const signInGoogle = async () => {
    setError('')
    setMessage(
      language === 'bn'
        ? 'ডেমো মাত্র: Google দিয়ে লগ ইন সংযুক্ত নয়।'
        : 'Demo only: Google sign-in is not connected.',
    )
  }

  return (
    <main className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark">
            <CircleDollarSign size={22} />
          </div>
          <strong>Splitly</strong>
        </div>
        <button
          className="auth-language"
          type="button"
          onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
        >
          {language === 'bn' ? 'English' : 'বাংলা'}
        </button>
        <h1>{copy[mode]}</h1>
        {mode !== 'recovery' && (
          <div className="auth-message" role="note">
            {language === 'bn'
              ? 'ডেমো মাত্র: লগ ইন, Google সাইন-ইন ও পাসওয়ার্ড রিসেট সংযুক্ত নয়।'
              : 'Demo only: login, Google sign-in, and password reset are not connected.'}
          </div>
        )}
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
                  ? 'ডেমো: কোনো রিসেট ইমেইল পাঠানো হবে না'
                  : 'Demo only: no password reset email will be sent'}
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
                  ? 'লগ ইন (ডেমো)'
                  : 'Log in (demo only)'
                : mode === 'register'
                  ? language === 'bn'
                    ? 'অ্যাকাউন্ট তৈরি (ডেমো)'
                    : 'Create account (demo only)'
                  : mode === 'recovery'
                    ? language === 'bn'
                      ? 'পাসওয়ার্ড আপডেট'
                      : 'Update password'
                    : language === 'bn'
                      ? 'পাসওয়ার্ড রিসেট (ডেমো)'
                      : 'Reset password (demo only)'}
          </button>
        </form>
        {mode === 'login' && (
          <>
            <button className="auth-link" type="button" onClick={() => setMode('forgot')}>
              {language === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন? (ডেমো)' : 'Forgot password? (demo only)'}
            </button>
            <div className="auth-divider">
              <span>{language === 'bn' ? 'অথবা' : 'or'}</span>
            </div>
            <button
              className="google-button"
              type="button"
              onClick={() => void signInGoogle()}
              disabled={busy}
            >
              <span className="google-g">G</span>
              {language === 'bn'
                ? 'Google দিয়ে চালিয়ে যান (ডেমো)'
                : 'Continue with Google (demo only)'}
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
