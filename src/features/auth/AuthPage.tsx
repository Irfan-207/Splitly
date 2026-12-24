import { useState, type FormEvent } from 'react'
import { CircleDollarSign } from 'lucide-react'
import { useAppStore } from '../../store/appStore'
import { isSupabaseConfigured } from '../../services/supabaseClient'
import { getAuthErrorMessage, sendPasswordReset, signInWithGoogle, signInWithPassword, signUpWithPassword, updatePassword } from '../../services/authService'

export default function AuthPage({ passwordRecovery = false }: { passwordRecovery?: boolean }) {
  const language = useAppStore(state => state.language)
  const setLanguage = useAppStore(state => state.setLanguage)
  const authError = useAppStore(state => state.authError)
  const setPasswordRecovery = useAppStore(state => state.setPasswordRecovery)
  const notify = useAppStore(state => state.notify)
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'recovery'>(passwordRecovery ? 'recovery' : 'login')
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
    if (mode !== 'recovery' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(language === 'bn' ? 'সঠিক ইমেইল দিন' : 'Enter a valid email')
      return
    }
    if (mode === 'register' && !name.trim()) {
      setError(language === 'bn' ? 'আপনার নাম দিন' : 'Enter your full name')
      return
    }
    if (mode !== 'forgot' && password.length < 6) {
      setError(language === 'bn' ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে' : 'Password must be at least 6 characters')
      return
    }
    if (!isSupabaseConfigured) {
      setError(language === 'bn' ? 'Supabase কনফিগার করা নেই। .env.local ফাইলে প্রয়োজনীয় সেটিংস যোগ করুন।' : 'Supabase is not configured. Add the required settings to .env.local.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'forgot') {
        await sendPasswordReset(email.trim())
        setMessage(language === 'bn'
          ? 'এই ইমেইলে অ্যাকাউন্ট থাকলে পাসওয়ার্ড রিসেটের নির্দেশনা পাঠানো হবে'
          : 'If an account exists for this email, password reset instructions will be sent')
      } else if (mode === 'register') {
        const hasSession = await signUpWithPassword(email.trim(), password, name)
        setMessage(hasSession
          ? (language === 'bn' ? 'অ্যাকাউন্ট তৈরি হয়েছে' : 'Account created')
          : (language === 'bn'
            ? 'এই ইমেইলে অ্যাকাউন্ট তৈরি করা গেলে নিশ্চিতকরণ নির্দেশনা পাঠানো হবে'
            : 'If an account can be created with this email, confirmation instructions will be sent'))
      } else if (mode === 'recovery') {
        await updatePassword(password)
        setPasswordRecovery(false)
        notify(language === 'bn' ? 'পাসওয়ার্ড আপডেট হয়েছে' : 'Password updated')
      } else {
        await signInWithPassword(email.trim(), password)
      }
    } catch (requestError) {
      const message = getAuthErrorMessage(requestError)
      setError(language === 'bn'
        ? (message === 'Cannot reach the authentication server. Check VITE_SUPABASE_URL and your internet connection.'
          ? 'অথেন্টিকেশন সার্ভারে পৌঁছানো যাচ্ছে না। VITE_SUPABASE_URL এবং ইন্টারনেট সংযোগ পরীক্ষা করুন।'
          : message)
        : message)
    } finally {
      setBusy(false)
    }
  }

  const signInGoogle = async () => {
    setError('')
    if (!isSupabaseConfigured) {
      setError(language === 'bn' ? 'Supabase কনফিগার করা নেই। .env.local ফাইলে প্রয়োজনীয় সেটিংস যোগ করুন।' : 'Supabase is not configured. Add the required settings to .env.local.')
      return
    }
    setBusy(true)
    try {
      await signInWithGoogle()
    } catch (requestError) {
      setError(language === 'bn'
        ? (getAuthErrorMessage(requestError) === 'Cannot reach the authentication server. Check VITE_SUPABASE_URL and your internet connection.'
          ? 'অথেন্টিকেশন সার্ভারে পৌঁছানো যাচ্ছে না। VITE_SUPABASE_URL এবং ইন্টারনেট সংযোগ পরীক্ষা করুন।'
          : getAuthErrorMessage(requestError))
        : getAuthErrorMessage(requestError))
      setBusy(false)
    }
  }

  return <main className="auth-shell">
    <div className="auth-card">
      <div className="auth-brand"><div className="brand-mark"><CircleDollarSign size={22} /></div><strong>Splitly</strong></div>
      <button className="auth-language" type="button" onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}>{language === 'bn' ? 'English' : 'বাংলা'}</button>
      <h1>{copy[mode]}</h1>
      {!isSupabaseConfigured && <div className="auth-error" role="alert">{language === 'bn' ? 'অ্যাপ চালাতে Supabase URL ও anon key .env.local ফাইলে যোগ করুন।' : 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local to connect the app.'}</div>}
      {authError && <div className="auth-error" role="alert">{authError}</div>}
      <p className="auth-subtitle">{mode === 'login'
        ? (language === 'bn' ? 'আপনার খরচ ও হিসাব পরিচালনা করুন' : 'Sign in to manage your shared expenses')
        : mode === 'register'
          ? (language === 'bn' ? 'খরচ ভাগ করতে একটি অ্যাকাউন্ট শুরু করুন' : 'Start sharing expenses with friends')
          : mode === 'recovery'
            ? (language === 'bn' ? 'আপনার অ্যাকাউন্টের জন্য নতুন পাসওয়ার্ড দিন' : 'Enter a new password for your account')
            : (language === 'bn' ? 'ইমেইলে রিসেট নির্দেশনা পাঠান' : 'Enter your email to receive reset instructions')}</p>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'register' && <div className="field"><label htmlFor="auth-name">{language === 'bn' ? 'পূর্ণ নাম' : 'Full name'}</label><input id="auth-name" value={name} onChange={event => setName(event.target.value)} placeholder={language === 'bn' ? 'ইরফান আহমেদ' : 'Irfan Ahmed'} autoComplete="name" required /></div>}
        {mode !== 'recovery' && <div className="field"><label htmlFor="auth-email">{language === 'bn' ? 'ইমেইল' : 'Email'}</label><input id="auth-email" value={email} onChange={event => setEmail(event.target.value)} type="email" placeholder="you@example.com" autoComplete="email" required /></div>}
        {mode !== 'forgot' && <div className="field"><label htmlFor="auth-password">{mode === 'recovery' ? (language === 'bn' ? 'নতুন পাসওয়ার্ড' : 'New password') : (language === 'bn' ? 'পাসওয়ার্ড' : 'Password')}</label><input id="auth-password" value={password} onChange={event => setPassword(event.target.value)} type="password" placeholder="••••••••" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required /></div>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        {message && <div className="auth-message" role="status">{message}</div>}
        <button className="primary-button full-button" type="submit" disabled={busy || !isSupabaseConfigured}>{busy ? (language === 'bn' ? 'অপেক্ষা করুন…' : 'Please wait…') : mode === 'login' ? (language === 'bn' ? 'লগ ইন' : 'Log in') : mode === 'register' ? (language === 'bn' ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create account') : (language === 'bn' ? 'রিসেট লিংক পাঠান' : 'Send reset link')}</button>
      </form>
      {mode === 'login' && <>
        <button className="auth-link" type="button" onClick={() => setMode('forgot')}>{language === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}</button>
        <div className="auth-divider"><span>{language === 'bn' ? 'অথবা' : 'or'}</span></div>
        <button className="google-button" type="button" onClick={() => void signInGoogle()} disabled={busy || !isSupabaseConfigured}><span className="google-g">G</span>{language === 'bn' ? 'Google দিয়ে চালিয়ে যান' : 'Continue with Google'}</button>
      </>}
      {mode === 'forgot' && <button className="auth-link" type="button" onClick={() => setMode('login')}>{language === 'bn' ? 'লগ ইন ফিরে যান' : 'Back to login'}</button>}
      {mode === 'register' && <><p className="auth-switch">{language === 'bn' ? 'ইতিমধ্যে অ্যাকাউন্ট আছে?' : 'Already have an account?'}</p><button className="auth-link" type="button" onClick={() => setMode('login')}>{language === 'bn' ? 'লগ ইন করুন' : 'Log in'}</button></>}
      {mode === 'login' && <><p className="auth-switch">{language === 'bn' ? 'নতুন ব্যবহারকারী?' : 'New to Splitly?'}</p><button className="auth-link" type="button" onClick={() => setMode('register')}>{language === 'bn' ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create an account'}</button></>}
    </div>
  </main>
}
