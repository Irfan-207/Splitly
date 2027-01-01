import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../services/supabaseClient'
import { useAppStore } from '../store/appStore'
import { getErrorMessage } from '../utils/errors'

export function useAuthSession() {
  const { hash, search } = useLocation()
  const setAuthStatus = useAppStore((state) => state.setAuthStatus)
  const setAuthError = useAppStore((state) => state.setAuthError)
  const setPasswordRecovery = useAppStore((state) => state.setPasswordRecovery)
  const setSession = useAppStore((state) => state.setSession)

  useEffect(() => {
    const recoveryLink =
      new URLSearchParams(hash.slice(1)).get('type') === 'recovery' ||
      new URLSearchParams(search).get('type') === 'recovery'
    if (recoveryLink) setPasswordRecovery(true)
  }, [hash, search, setPasswordRecovery])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthStatus('unconfigured')
      return
    }

    let active = true
    let authStateChanged = false
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      if (event !== 'INITIAL_SESSION') authStateChanged = true
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      if (event === 'SIGNED_OUT') setPasswordRecovery(false)
      const user = session?.user
      setSession(
        user
          ? {
              id: user.id,
              email: user.email || '',
              name: String(
                user.user_metadata.display_name ||
                  user.user_metadata.full_name ||
                  user.email?.split('@')[0] ||
                  'Splitly user',
              ),
            }
          : null,
      )
    })

    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active || authStateChanged) return
        if (error) {
          setSession(null)
          setAuthError(getErrorMessage(error, 'Unable to restore your Supabase session'))
          return
        }
        const user = data.session?.user
        setSession(
          user
            ? {
                id: user.id,
                email: user.email || '',
                name: String(
                  user.user_metadata.display_name ||
                    user.user_metadata.full_name ||
                    user.email?.split('@')[0] ||
                    'Splitly user',
                ),
              }
            : null,
        )
      })
      .catch((error) => {
        if (!active || authStateChanged) return
        setSession(null)
        setAuthError(getErrorMessage(error, 'Unable to restore your Supabase session'))
      })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [setAuthError, setAuthStatus, setPasswordRecovery, setSession])
}
