import { BrowserRouter } from 'react-router-dom'
import AppShell from './components/layout/AppShell'
import { useNativeApp } from './hooks/useNativeApp'
import { useAppStore } from './store/appStore'

function AppRuntime() {
  const isOnline = useNativeApp()
  const language = useAppStore((state) => state.language)

  return (
    <>
      {!isOnline && (
        <div className="network-banner" role="status" aria-live="polite">
          {language === 'bn'
            ? 'ইন্টারনেট সংযোগ নেই। আবার সংযোগ হলে স্বয়ংক্রিয়ভাবে চেষ্টা করা হবে।'
            : 'No internet connection. Splitly will reconnect when you are back online.'}
        </div>
      )}
      <AppShell />
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRuntime />
    </BrowserRouter>
  )
}
