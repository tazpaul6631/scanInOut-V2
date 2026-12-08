import { isNative } from '@/adapters/platform'

export type MobileFlavor = 'inventory' | 'temporary'

/** Build flavor for native APK only. Web always returns null. */
export function mobileFlavor(): MobileFlavor | null {
  if (!isNative()) return null
  const value = import.meta.env.VITE_MOBILE_FLAVOR
  if (value === 'temporary' || value === 'inventory') return value
  return null
}

export function applyMobileFlavorChrome(): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const flavor = mobileFlavor()
  if (flavor === 'temporary') {
    root.dataset.mobileFlavor = 'temporary'
    return
  }
  delete root.dataset.mobileFlavor
}

export function mobileFlavorTitleKey(): 'app.flavorInventory' | 'app.flavorTemporary' | null {
  const flavor = mobileFlavor()
  if (flavor === 'inventory') return 'app.flavorInventory'
  if (flavor === 'temporary') return 'app.flavorTemporary'
  return null
}

/** In-app mark for native flavor builds (copied by apply-mobile-flavor.mjs). */
export function mobileFlavorIconSrc(): string | null {
  return mobileFlavor() ? '/app-icon.png' : null
}
