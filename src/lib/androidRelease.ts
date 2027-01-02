const apkAssetName = 'Splitly.apk'

type ApkAsset = {
  name: string
  browser_download_url: string
}

function isApkAsset(asset: unknown): asset is ApkAsset {
  return (
    typeof asset === 'object' &&
    asset !== null &&
    'name' in asset &&
    asset.name === apkAssetName &&
    'browser_download_url' in asset &&
    typeof asset.browser_download_url === 'string'
  )
}

export function getAndroidApkUrl(release: unknown): string | null {
  if (
    typeof release !== 'object' ||
    release === null ||
    !('assets' in release) ||
    !Array.isArray(release.assets)
  ) {
    return null
  }
  const asset = release.assets.find(isApkAsset)
  if (!asset) return null

  try {
    const url = new URL(asset.browser_download_url)
    return url.protocol === 'https:' && url.hostname === 'github.com' ? url.href : null
  } catch {
    return null
  }
}
