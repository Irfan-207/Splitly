import { App } from '@capacitor/app'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { Network } from '@capacitor/network'
import { StatusBar, Style } from '@capacitor/status-bar'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppStore } from '../store/appStore'
import { getAuthErrorMessage } from '../services/authService'
import { requireSupabaseClient } from '../services/supabaseClient'

const authCallbackUrl = new URL('com.splitly.app://auth/callback')

export function useNativeApp() {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const navigate = useNavigate()
  const dark = useAppStore((state) => state.dark)
  const setAuthError = useAppStore((state) => state.setAuthError)
  const setPasswordRecovery = useAppStore((state) => state.setPasswordRecovery)
  const handledCallbacks = useRef(new Set<string>())

  const handleAppUrl = useCallback(
    async (url: string) => {
      let callback: URL
      try {
        callback = new URL(url)
      } catch {
        return
      }
      if (
        callback.protocol !== authCallbackUrl.protocol ||
        callback.host !== authCallbackUrl.host ||
        callback.pathname !== authCallbackUrl.pathname ||
        handledCallbacks.current.has(url)
      ) {
        return
      }
      handledCallbacks.current.add(url)

      const code = callback.searchParams.get('code')
      if (!code) {
        setAuthError(
          callback.searchParams.get('error_description') ||
            'Sign-in did not complete. Please try again.',
        )
        handledCallbacks.current.delete(url)
        return
      }

      try {
        const { error } = await requireSupabaseClient().auth.exchangeCodeForSession(code)
        if (error) {
          setAuthError(getAuthErrorMessage(error))
          handledCallbacks.current.delete(url)
          return
        }
        if (callback.searchParams.get('type') === 'recovery') setPasswordRecovery(true)
        setAuthError('')
        navigate('/', { replace: true })
      } catch (error) {
        handledCallbacks.current.delete(url)
        setAuthError(getAuthErrorMessage(error))
      }
    },
    [navigate, setAuthError, setPasswordRecovery],
  )

  useEffect(() => {
    const updateBrowserStatus = () => setIsOnline(navigator.onLine)
    window.addEventListener('online', updateBrowserStatus)
    window.addEventListener('offline', updateBrowserStatus)

    return () => {
      window.removeEventListener('online', updateBrowserStatus)
      window.removeEventListener('offline', updateBrowserStatus)
    }
  }, [])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return

    let active = true
    const listeners: PluginListenerHandle[] = []
    const reportNativeError = (action: string) => (error: unknown) => {
      console.error(`Unable to ${action}`, error)
    }

    const initializeNativeApp = async () => {
      try {
        const [urlListener, backListener, networkListener] = await Promise.all([
          App.addListener('appUrlOpen', ({ url }) => {
            void handleAppUrl(url)
          }),
          App.addListener('backButton', () => {
            if (useAppStore.getState().sheet) {
              useAppStore.getState().setSheet(null)
              return
            }
            const historyIndex = window.history.state?.idx
            if (typeof historyIndex === 'number' && historyIndex > 0) {
              navigate(-1)
              return
            }
            void App.minimizeApp().catch(reportNativeError('minimize the app'))
          }),
          Network.addListener('networkStatusChange', ({ connected }) => {
            if (active) setIsOnline(connected)
          }),
        ])
        listeners.push(urlListener, backListener, networkListener)

        const [networkStatus, launchUrl] = await Promise.all([
          Network.getStatus(),
          App.getLaunchUrl(),
          StatusBar.setOverlaysWebView({ overlay: false }),
        ])
        if (!active) return
        setIsOnline(networkStatus.connected)
        if (launchUrl?.url) await handleAppUrl(launchUrl.url)
      } catch (error) {
        reportNativeError('initialize native app integrations')(error)
      }
    }

    void initializeNativeApp()
    return () => {
      active = false
      for (const listener of listeners) {
        void listener.remove().catch(reportNativeError('remove native app listener'))
      }
    }
  }, [handleAppUrl, navigate])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    void StatusBar.setStyle({ style: dark ? Style.Light : Style.Dark }).catch((error) =>
      console.error('Unable to update the Android status bar style', error),
    )
    void StatusBar.setBackgroundColor({ color: dark ? '#111713' : '#f4f6f3' }).catch((error) =>
      console.error('Unable to update the Android status bar color', error),
    )
  }, [dark])

  return isOnline
}
