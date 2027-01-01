import { useEffect, useState } from 'react'
import { Check, Clock3, Search, UserPlus, X } from 'lucide-react'
import { t } from '../../i18n'
import { Avatar } from '../../components/common/Avatar'
import { useAppStore } from '../../store/appStore'
import type { FriendRequest, Person } from '../../types'
import { pairwiseBalance } from '../../lib/balances'
import { getErrorMessage } from '../../utils/errors'
import { formatCurrency } from '../../utils/format'
import {
  respondToFriendRequest,
  searchProfiles,
  sendFriendRequest,
} from '../../services/appDataService'

export default function FriendsPage() {
  const expenses = useAppStore((state) => state.expenses)
  const settlements = useAppStore((state) => state.settlements)
  const language = useAppStore((state) => state.language)
  const profiles = useAppStore((state) => state.profiles)
  const currentUser = useAppStore((state) => state.currentUser)
  const friendRequests = useAppStore((state) => state.friendRequests)
  const setFriendRequests = useAppStore((state) => state.setFriendRequests)
  const friends = useAppStore((state) => state.friends)
  const setFriends = useAppStore((state) => state.setFriends)
  const setProfiles = useAppStore((state) => state.setProfiles)
  const refreshData = useAppStore((state) => state.refreshData)
  const notify = useAppStore((state) => state.notify)
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState<Person[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyRequestId, setBusyRequestId] = useState('')
  const normalizedSearch = search.toLowerCase().trim().replace(/^@/, '')
  const friendPeople = friends
    .map((id) => profiles.find((person) => person.id === id))
    .filter((person): person is Person => !!person)
  const incoming = friendRequests.filter(
    (request) => request.direction === 'incoming' && request.status === 'pending',
  )
  const outgoing = friendRequests.filter(
    (request) => request.direction === 'outgoing' && request.status === 'pending',
  )

  useEffect(() => {
    if (normalizedSearch.length < 2) return
    let active = true
    const timer = window.setTimeout(() => {
      setSearchLoading(true)
      setSearchError('')
      void searchProfiles(normalizedSearch)
        .then((results) => {
          if (active) setSearchResults(results.filter((person) => person.id !== currentUser?.id))
        })
        .catch((error) => {
          if (active) setSearchError(getErrorMessage(error, 'Unable to search for users'))
        })
        .finally(() => {
          if (active) setSearchLoading(false)
        })
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [currentUser?.id, normalizedSearch])

  const sendRequest = async (person: Person) => {
    if (
      !currentUser ||
      friendRequests.some(
        (request) => request.personId === person.id && request.status === 'pending',
      )
    )
      return
    setActionError('')
    setBusyRequestId(person.id)
    try {
      const requestId = await sendFriendRequest(person.id)
      setProfiles((previous) =>
        previous.some((profile) => profile.id === person.id) ? previous : [...previous, person],
      )
      setFriendRequests((previous) => [
        ...previous,
        { id: requestId, personId: person.id, direction: 'outgoing', status: 'pending' },
      ])
      notify(
        language === 'bn'
          ? `@${person.username}-কে বন্ধুত্বের অনুরোধ পাঠানো হয়েছে`
          : `Friend request sent to @${person.username}`,
      )
      void refreshData(currentUser.id).catch((refreshError) => {
        const message = getErrorMessage(refreshError, '')
        notify(
          message
            ? `Request sent, but refresh failed: ${message}`
            : 'Request sent, but could not refresh data',
        )
      })
    } catch (error) {
      setActionError(getErrorMessage(error, 'Unable to send the friend request'))
    } finally {
      setBusyRequestId('')
    }
  }

  const respondRequest = async (request: FriendRequest, accept: boolean) => {
    if (!currentUser) return
    setActionError('')
    setBusyRequestId(request.id)
    try {
      await respondToFriendRequest(request.id, accept)
      setFriendRequests((previous) =>
        previous.map((item) =>
          item.id === request.id ? { ...item, status: accept ? 'accepted' : 'rejected' } : item,
        ),
      )
      if (accept)
        setFriends((previous) =>
          previous.includes(request.personId) ? previous : [...previous, request.personId],
        )
      void refreshData(currentUser.id).catch((refreshError) => {
        const message = getErrorMessage(refreshError, '')
        notify(
          message
            ? `Request updated, but refresh failed: ${message}`
            : 'Request updated, but could not refresh data',
        )
      })
    } catch (error) {
      setActionError(getErrorMessage(error, 'Unable to update the friend request'))
    } finally {
      setBusyRequestId('')
    }
  }

  return (
    <div className="page">
      <p className="eyebrow">{t(language, 'people')}</p>
      <h1 className="page-title">{t(language, 'friends')}</h1>
      <div className="field" style={{ marginTop: 18 }}>
        <div style={{ position: 'relative' }}>
          <Search size={18} style={{ position: 'absolute', left: 13, top: 13, color: '#8b968f' }} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={
              language === 'bn' ? 'নাম বা @username দিয়ে খুঁজুন' : 'Search name or @username'
            }
            style={{ paddingLeft: 39 }}
          />
        </div>
      </div>

      {actionError && (
        <div className="auth-error" role="alert">
          {actionError}
        </div>
      )}
      {incoming.length > 0 && (
        <>
          <div className="section-head">
            <h2>{language === 'bn' ? 'বন্ধুত্বের অনুরোধ' : 'Friend requests'}</h2>
          </div>
          <div className="card list-card">
            {incoming.map((request) => {
              const person = profiles.find((item) => item.id === request.personId)
              if (!person) return null
              return (
                <div className="friend-request-row" key={request.id}>
                  <Avatar person={person} />
                  <span className="row-main">
                    <strong>{person.name}</strong>
                    <span>@{person.username}</span>
                  </span>
                  <button
                    className="small-button"
                    disabled={busyRequestId === request.id}
                    onClick={() => void respondRequest(request, true)}
                  >
                    <Check size={15} />
                    {language === 'bn' ? 'গ্রহণ' : 'Accept'}
                  </button>
                  <button
                    className="icon-button"
                    disabled={busyRequestId === request.id}
                    onClick={() => void respondRequest(request, false)}
                    aria-label="Reject"
                  >
                    <X size={16} />
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}

      {normalizedSearch && (
        <>
          <div className="section-head">
            <h2>{language === 'bn' ? 'খোঁজার ফলাফল' : 'Search results'}</h2>
          </div>
          <div className="card list-card">
            {normalizedSearch.length < 2 ? (
              <div className="empty">
                {language === 'bn'
                  ? 'কমপক্ষে ২টি অক্ষর লিখুন'
                  : 'Enter at least 2 characters to search'}
              </div>
            ) : searchLoading ? (
              <div className="empty">{language === 'bn' ? 'খোঁজা হচ্ছে…' : 'Searching…'}</div>
            ) : searchError ? (
              <div className="auth-error" role="alert">
                {searchError}
              </div>
            ) : searchResults.length > 0 ? (
              searchResults.map((person) => {
                const isFriend = friends.includes(person.id)
                const pending = friendRequests.some(
                  (request) => request.personId === person.id && request.status === 'pending',
                )
                return (
                  <div className="friend-request-row" key={person.id}>
                    <Avatar person={person} />
                    <span className="row-main">
                      <strong>{person.name}</strong>
                      <span>@{person.username}</span>
                    </span>
                    {isFriend ? (
                      <span className="friend-status">{language === 'bn' ? 'বন্ধু' : 'Friend'}</span>
                    ) : pending ? (
                      <span className="friend-status">
                        <Clock3 size={14} />
                        {language === 'bn' ? 'পেন্ডিং' : 'Pending'}
                      </span>
                    ) : (
                      <button
                        className="small-button"
                        disabled={busyRequestId === person.id}
                        onClick={() => void sendRequest(person)}
                      >
                        <UserPlus size={15} />
                        {busyRequestId === person.id
                          ? language === 'bn'
                            ? 'পাঠানো হচ্ছে…'
                            : 'Sending…'
                          : language === 'bn'
                            ? 'অনুরোধ'
                            : 'Request'}
                      </button>
                    )}
                  </div>
                )
              })
            ) : (
              <div className="empty">
                {language === 'bn' ? 'কোনো ব্যবহারকারী পাওয়া যায়নি' : 'No user found'}
              </div>
            )}
          </div>
        </>
      )}

      {outgoing.length > 0 && (
        <>
          <div className="section-head">
            <h2>{language === 'bn' ? 'পাঠানো অনুরোধ' : 'Sent requests'}</h2>
          </div>
          <div className="card list-card">
            {outgoing.map((request) => {
              const person = profiles.find((item) => item.id === request.personId)
              if (!person) return null
              return (
                <div className="friend-request-row" key={request.id}>
                  <Avatar person={person} />
                  <span className="row-main">
                    <strong>{person.name}</strong>
                    <span>@{person.username}</span>
                  </span>
                  <span className="friend-status">
                    <Clock3 size={14} />
                    {language === 'bn' ? 'পেন্ডিং' : 'Pending'}
                  </span>
                </div>
              )
            })}
          </div>
        </>
      )}

      <div className="section-head">
        <h2>{language === 'bn' ? 'আপনার বন্ধু' : 'Your friends'}</h2>
      </div>
      <div className="card list-card">
        {friendPeople.length > 0 ? (
          friendPeople.map((person) => {
            const balance = pairwiseBalance(expenses, settlements, currentUser?.id || '', person.id)
            return (
              <div className="list-row" key={person.id}>
                <Avatar person={person} />
                <span className="row-main">
                  <strong>{person.name}</strong>
                  <span>
                    @{person.username} ·{' '}
                    {balance === 0
                      ? t(language, 'allSettled')
                      : balance < 0
                        ? language === 'bn'
                          ? `আপনি ${person.name}-কে দেনা`
                          : `You owe ${person.name}`
                        : language === 'bn'
                          ? `${person.name} আপনার কাছে ঋণী`
                          : `${person.name} owes you`}
                  </span>
                </span>
                <span className={'row-amount ' + (balance < 0 ? 'negative' : 'positive')}>
                  {balance === 0 ? '' : formatCurrency(Math.abs(balance), language)}
                </span>
              </div>
            )
          })
        ) : (
          <div className="empty">
            {language === 'bn'
              ? 'এখনও কোনো বন্ধু নেই'
              : 'No friends yet. Search for someone to connect.'}
          </div>
        )}
      </div>
    </div>
  )
}
