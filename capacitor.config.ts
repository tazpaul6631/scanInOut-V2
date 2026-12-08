import type { CapacitorConfig } from '@capacitor/cli'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function resolveMobileFlavor(): string | undefined {
  const fromEnv = process.env.VITE_MOBILE_FLAVOR?.trim()
  if (fromEnv) return fromEnv
  const marker = resolve('.mobile-flavor')
  if (!existsSync(marker)) return undefined
  return readFileSync(marker, 'utf8').trim() || undefined
}

function resolveAppName(flavor: string | undefined): string {
  if (flavor === 'temporary') return 'Lưu tạm'
  if (flavor === 'inventory') return 'Kiểm kê'
  return 'scanInOutV2'
}

function resolveAppId(flavor: string | undefined): string {
  if (flavor === 'temporary') return 'com.scaninoutv2.temporary'
  return 'com.scaninoutv2.app'
}

const mobileFlavor = resolveMobileFlavor()

const config: CapacitorConfig = {
  appId: resolveAppId(mobileFlavor),
  appName: resolveAppName(mobileFlavor),
  webDir: 'dist',
  server: {
    // HTTP page so the WebView can call an HTTP API (https://localhost + http://API = mixed content).
    androidScheme: 'http',
    cleartext: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#0f172a',
    },
    CapacitorSQLite: {
      iosDatabaseLocation: 'Library/CapacitorDatabase',
      iosIsEncryption: false,
      androidIsEncryption: false,
      electronIsEncryption: false,
      electronWindowsLocation: 'C:\\ProgramData\\scanInOutV2\\Databases',
      electronMacLocation: 'Databases',
      electronLinuxLocation: 'Databases',
    },
  },
}

export default config
