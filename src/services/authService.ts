import { requireSupabaseClient } from './supabaseClient'

export function getAuthErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'The authentication request could not be completed'
  const message = error.message.trim()
  if (
    /failed to fetch|networkerror|network request failed|name[_ -]?not[_ -]?resolved/i.test(message)
  ) {
    return 'Cannot reach the authentication server. Check VITE_SUPABASE_URL and your internet connection.'
  }
  return message || 'The authentication request could not be completed'
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await requireSupabaseClient().auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function signUpWithPassword(
  email: string,
  password: string,
  name: string,
): Promise<boolean> {
  const { data, error } = await requireSupabaseClient().auth.signUp({
    email,
    password,
    options: { data: { display_name: name.trim() } },
  })
  if (error) throw error
  return Boolean(data.session)
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await requireSupabaseClient().auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  })
  if (error) throw error
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await requireSupabaseClient().auth.updateUser({ password })
  if (error) throw error
}

export async function signInWithGoogle(): Promise<void> {
  const { data, error } = await requireSupabaseClient().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  })
  if (error) throw error
  if (!data.url) throw new Error('Supabase did not return a Google OAuth redirect URL')
}

export async function signOut(): Promise<void> {
  const { error } = await requireSupabaseClient().auth.signOut()
  if (error) throw error
}
