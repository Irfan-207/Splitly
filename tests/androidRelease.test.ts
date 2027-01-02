import { describe, expect, it } from 'vitest'
import { getAndroidApkUrl } from '../src/lib/androidRelease'

describe('getAndroidApkUrl', () => {
  it('returns the published Splitly APK asset URL', () => {
    expect(
      getAndroidApkUrl({
        assets: [
          {
            name: 'Splitly.apk',
            browser_download_url:
              'https://github.com/Irfan-207/Splitly/releases/download/v1.0.0/Splitly.apk',
          },
        ],
      }),
    ).toBe('https://github.com/Irfan-207/Splitly/releases/download/v1.0.0/Splitly.apk')
  })

  it('does not expose a link when the release has no APK', () => {
    expect(getAndroidApkUrl({ assets: [{ name: 'source.zip' }] })).toBeNull()
    expect(getAndroidApkUrl(null)).toBeNull()
  })

  it('rejects non-HTTPS and non-GitHub download URLs', () => {
    expect(
      getAndroidApkUrl({
        assets: [{ name: 'Splitly.apk', browser_download_url: 'http://github.com/download.apk' }],
      }),
    ).toBeNull()
    expect(
      getAndroidApkUrl({
        assets: [
          { name: 'Splitly.apk', browser_download_url: 'https://attacker.example/download.apk' },
        ],
      }),
    ).toBeNull()
  })
})
