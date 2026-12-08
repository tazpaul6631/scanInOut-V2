export type MobileFlavor = 'inventory' | 'temporary'

const bakedFlavor = import.meta.env.VITE_MOBILE_FLAVOR

/** Present in the shipped bundle so CI can confirm which flavor Vite baked. */
export const MOBILE_FLAVOR_MARKER =
  bakedFlavor === 'temporary'
    ? 'scaninout-flavor:temporary'
    : bakedFlavor === 'inventory'
      ? 'scaninout-flavor:inventory'
      : 'scaninout-flavor:web'

/** Flavor baked by the Vite build. Web builds leave this unset, so they stay null. */
export function mobileFlavor(): MobileFlavor | null {
  stampFlavorMarker()
  if (bakedFlavor === 'temporary' || bakedFlavor === 'inventory') return bakedFlavor
  return null
}

function stampFlavorMarker(): void {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.scaninoutFlavor = MOBILE_FLAVOR_MARKER
}

export function applyMobileFlavorChrome(): void {
  if (typeof document === 'undefined') return
  stampFlavorMarker()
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
