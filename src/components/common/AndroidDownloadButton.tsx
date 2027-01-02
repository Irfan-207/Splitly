import { Capacitor } from '@capacitor/core'
import { Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getAndroidApkUrl } from '../../lib/androidRelease'

const defaultReleaseApiUrl = 'https://api.github.com/repos/Irfan-207/Splitly/releases/latest'
const apkAssetName = 'Splitly.apk'

export default function AndroidDownloadButton() {
  const [downloadUrl, setDownloadUrl] = useState('')

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return

    const controller = new AbortController()
    const apiUrl = import.meta.env.VITE_ANDROID_RELEASE_API_URL?.trim() || defaultReleaseApiUrl

    void fetch(apiUrl, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return null
        return getAndroidApkUrl(await response.json())
      })
      .then((url) => {
        if (!controller.signal.aborted && url) setDownloadUrl(url)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.warn('Unable to check whether a Splitly Android release is available', error)
        }
      })

    return () => controller.abort()
  }, [])

  if (!downloadUrl) return null

  return (
    <a
      className="android-download-button"
      href={downloadUrl}
      download={apkAssetName}
      aria-label="Download Splitly for Android"
      title="Download Splitly for Android"
    >
      <Download size={19} aria-hidden="true" />
    </a>
  )
}
