import { useRef, useState, type ChangeEvent } from 'react'
import { Bell, ChevronRight, LogOut, Moon, Save, Settings, Sun, Trash2, WalletCards } from 'lucide-react'
import { t } from '../../i18n'
import { Avatar } from '../../components/common/Avatar'
import { useAppStore } from '../../store/appStore'
import { getErrorMessage } from '../../utils/errors'
import { signOut } from '../../services/authService'
import {
  PROFILE_PHOTO_MAX_BYTES,
  removeProfilePhoto,
  updateOwnProfile,
  uploadProfilePhoto,
} from '../../services/appDataService'

export default function ProfilePage() {
  const dark = useAppStore((state) => state.dark)
  const setDark = useAppStore((state) => state.setDark)
  const language = useAppStore((state) => state.language)
  const setLanguage = useAppStore((state) => state.setLanguage)
  const currentUser = useAppStore((state) => state.currentUser)
  const profiles = useAppStore((state) => state.profiles)
  const setProfiles = useAppStore((state) => state.setProfiles)
  const refreshData = useAppStore((state) => state.refreshData)
  const notify = useAppStore((state) => state.notify)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const profile = profiles.find((person) => person.id === currentUser?.id)
  const [name, setName] = useState(profile?.name || currentUser?.name || '')
  const [username, setUsername] = useState(profile?.username || '')
  const [busy, setBusy] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoInstructionOpen, setPhotoInstructionOpen] = useState(false)
  const [error, setError] = useState('')

  const saveProfilePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file || !currentUser || busy || photoBusy) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('')
      setPhotoInstructionOpen(true)
      return
    }
    if (file.size > PROFILE_PHOTO_MAX_BYTES) {
      setError('')
      setPhotoInstructionOpen(true)
      return
    }

    setPhotoBusy(true)
    setError('')
    try {
      const avatarUrl = await uploadProfilePhoto(currentUser.id, file)
      setProfiles((previous) =>
        previous.map((person) =>
          person.id === currentUser.id ? { ...person, avatarUrl } : person,
        ),
      )
      notify(t(language, 'photoSaved'))
      void refreshData(currentUser.id).catch((refreshError) => {
        const message = getErrorMessage(refreshError, '')
        notify(
          message
            ? `Photo saved, but refresh failed: ${message}`
            : 'Photo saved, but could not refresh data',
        )
      })
    } catch (photoError) {
      setError(getErrorMessage(photoError, 'Unable to save profile photo'))
    } finally {
      setPhotoBusy(false)
    }
  }

  const deleteProfilePhoto = async () => {
    if (!currentUser || !profile?.avatarUrl || busy || photoBusy) return
    setPhotoBusy(true)
    setError('')
    try {
      await removeProfilePhoto(currentUser.id)
      setProfiles((previous) =>
        previous.map((person) =>
          person.id === currentUser.id ? { ...person, avatarUrl: null } : person,
        ),
      )
      notify(language === 'bn' ? 'প্রোফাইল ছবি সরানো হয়েছে' : 'Profile photo removed')
      void refreshData(currentUser.id).catch((refreshError) => {
        const message = getErrorMessage(refreshError, '')
        notify(message ? `Photo removed, but refresh failed: ${message}` : 'Photo removed, but could not refresh data')
      })
    } catch (photoError) {
      setError(getErrorMessage(photoError, 'Unable to remove profile photo'))
    } finally {
      setPhotoBusy(false)
    }
  }

  const enableBrowserNotifications = async () => {
    if (!('Notification' in window)) {
      notify(
        language === 'bn'
          ? 'এই ব্রাউজারে বিজ্ঞপ্তি সমর্থিত নয়'
          : 'Notifications are not supported in this browser',
      )
      return
    }
    try {
      const permission = await Notification.requestPermission()
      if (permission === 'denied')
        notify(
          language === 'bn' ? 'বিজ্ঞপ্তির অনুমতি দেওয়া হয়নি' : 'Notification permission was denied',
        )
    } catch (requestError) {
      notify(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to request notification permission',
      )
    }
  }
  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!currentUser || !name.trim() || !/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
      setError(
        language === 'bn'
          ? 'নাম দিন এবং ৩–৩০ অক্ষরের বৈধ ইউজারনেম লিখুন'
          : 'Enter a name and a username with 3–30 letters, numbers, or underscores',
      )
      return
    }
    setBusy(true)
    setError('')
    try {
      await updateOwnProfile(currentUser.id, name, username)
      setProfiles((previous) =>
        previous.map((person) =>
          person.id === currentUser.id
            ? { ...person, name: name.trim(), username: username.trim().toLowerCase() }
            : person,
        ),
      )
      notify(language === 'bn' ? 'প্রোফাইল আপডেট হয়েছে' : 'Profile updated')
      void refreshData(currentUser.id).catch((refreshError) => {
        const message = getErrorMessage(refreshError, '')
        notify(
          message
            ? `Profile saved, but refresh failed: ${message}`
            : 'Profile saved, but could not refresh data',
        )
      })
    } catch (requestError) {
      const isUsernameTaken =
        typeof requestError === 'object' &&
        requestError !== null &&
        'code' in requestError &&
        requestError.code === '23505'
      setError(
        isUsernameTaken
          ? t(language, 'usernameTaken')
          : getErrorMessage(requestError, 'Unable to update your profile'),
      )
    } finally {
      setBusy(false)
    }
  }
  const logOut = async () => {
    setBusy(true)
    setError('')
    try {
      await signOut()
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to sign out'))
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <p className="eyebrow">{t(language, 'account')}</p>
      <h1 className="page-title">{t(language, 'profile')}</h1>
      <div
        className="card"
        style={{ padding: 18, marginTop: 18, display: 'flex', alignItems: 'center', gap: 12 }}
      >
        {profile && <Avatar person={profile} size={56} />}
        <div>
          <strong>{profile?.name || currentUser?.name}</strong>
          <div className="eyebrow">{currentUser?.email}</div>
          <button
            type="button"
            className="small-button"
            style={{ marginTop: 8 }}
            onClick={() => photoInputRef.current?.click()}
            disabled={busy || photoBusy}
          >
            {photoBusy ? t(language, 'savingPhoto') : t(language, 'changePhoto')}
          </button>
          {profile?.avatarUrl && (
            <button
              type="button"
              className="small-button"
              style={{ marginTop: 8, marginLeft: 8, color: '#b54c4c' }}
              onClick={() => void deleteProfilePhoto()}
              disabled={busy || photoBusy}
            >
              <Trash2 size={14} />
              {language === 'bn' ? 'ছবি সরান' : 'Remove photo'}
            </button>
          )}
          <input
            ref={photoInputRef}
            id="profile-photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => void saveProfilePhoto(event)}
            disabled={busy || photoBusy}
            style={{ display: 'none' }}
          />
        </div>
      </div>
      <div className="section-head">
        <h2>{language === 'bn' ? 'প্রোফাইল তথ্য' : 'Profile details'}</h2>
      </div>
      <form className="card form-card" onSubmit={saveProfile}>
        <div className="field">
          <label htmlFor="profile-display-name">
            {language === 'bn' ? 'পূর্ণ নাম' : 'Display name'}
          </label>
          <input
            id="profile-display-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="profile-username">{t(language, 'username')}</label>
          <input
            id="profile-username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            maxLength={30}
            pattern="[a-zA-Z0-9_]{3,30}"
            required
          />
        </div>
        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        <button className="primary-button full-button" disabled={busy || photoBusy}>
          <Save size={17} />
          {busy
            ? language === 'bn'
              ? 'সংরক্ষণ হচ্ছে…'
              : 'Saving…'
            : language === 'bn'
              ? 'প্রোফাইল সংরক্ষণ'
              : 'Save profile'}
        </button>
      </form>
      <div className="section-head">
        <h2>{t(language, 'settings')}</h2>
      </div>
      <div className="card list-card">
        <button className="list-row" onClick={() => setDark((value) => !value)}>
          <span className="icon-box">{dark ? <Sun size={20} /> : <Moon size={20} />}</span>
          <span className="row-main">
            <strong>{t(language, 'appearance')}</strong>
            <span>{dark ? t(language, 'darkMode') : t(language, 'lightMode')}</span>
          </span>
          <ChevronRight size={18} />
        </button>
        <button className="list-row" onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}>
          <span className="icon-box">
            <Settings size={20} />
          </span>
          <span className="row-main">
            <strong>{language === 'bn' ? 'ভাষা' : 'Language'}</strong>
            <span>{language === 'bn' ? 'বাংলা · Bangla' : 'English · ইংরেজি'}</span>
          </span>
          <ChevronRight size={18} />
        </button>
        <button className="list-row" onClick={() => void enableBrowserNotifications()}>
          <span className="icon-box">
            <Bell size={20} />
          </span>
          <span className="row-main">
            <strong>{language === 'bn' ? 'বিজ্ঞপ্তি' : 'Notifications'}</strong>
            <span>
              {language === 'bn' ? 'মাস শেষের বিবরণী পেতে' : 'Enable monthly statement alerts'}
            </span>
          </span>
          <ChevronRight size={18} />
        </button>
        <button className="list-row">
          <span className="icon-box">
            <WalletCards size={20} />
          </span>
          <span className="row-main">
            <strong>{t(language, 'currency')}</strong>
            <span>{t(language, 'currencyName')} (৳)</span>
          </span>
          <ChevronRight size={18} />
        </button>
        <button
          className="list-row"
          onClick={() => void logOut()}
          disabled={busy}
          style={{ color: '#b54c4c' }}
        >
          <span className="icon-box" style={{ background: '#faeded', color: '#b54c4c' }}>
            <LogOut size={20} />
          </span>
          <span className="row-main">
            <strong>{t(language, 'logout')}</strong>
          </span>
        </button>
      </div>
      {photoInstructionOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPhotoInstructionOpen(false)
          }}
        >
          <div
            className="sheet"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="photo-instruction-title"
            aria-describedby="photo-instruction-message"
          >
            <div className="sheet-header">
              <h2 id="photo-instruction-title">{t(language, 'photoInstructionTitle')}</h2>
            </div>
            <p id="photo-instruction-message">{t(language, 'photoInstruction')}</p>
            <button
              type="button"
              className="primary-button full-button"
              onClick={() => setPhotoInstructionOpen(false)}
            >
              {t(language, 'close')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
