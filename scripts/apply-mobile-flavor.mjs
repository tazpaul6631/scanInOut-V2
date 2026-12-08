import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const flavor = (process.argv[2] || '').trim().toLowerCase()

if (flavor !== 'inventory' && flavor !== 'temporary') {
  console.error('Usage: node scripts/apply-mobile-flavor.mjs <inventory|temporary>')
  process.exit(1)
}

const appName = flavor === 'temporary' ? 'Lưu tạm' : 'Kiểm kê'
const appId = flavor === 'temporary' ? 'com.scaninoutv2.temporary' : 'com.scaninoutv2.app'
const iconSrc = resolve(
  root,
  'assets/branding',
  flavor === 'temporary' ? 'temporary-icon.png' : 'inventory-icon.png',
)
const backgroundColor = flavor === 'temporary' ? '#1E5FA8' : '#1F8A70'

if (!existsSync(iconSrc)) {
  console.error(`Missing branding icon: ${iconSrc}`)
  process.exit(1)
}

writeFileSync(resolve(root, '.mobile-flavor'), flavor, 'utf8')
console.log(`Wrote .mobile-flavor = ${flavor}`)

const gradlePath = resolve(root, 'android/app/build.gradle')
if (existsSync(gradlePath)) {
  let gradle = readFileSync(gradlePath, 'utf8')
  gradle = gradle.replace(/applicationId\s+"[^"]*"/, `applicationId "${appId}"`)
  writeFileSync(gradlePath, gradle, 'utf8')
  console.log(`Updated applicationId = ${appId}`)
}

const stringsPath = resolve(root, 'android/app/src/main/res/values/strings.xml')
if (existsSync(stringsPath)) {
  let xml = readFileSync(stringsPath, 'utf8')
  xml = xml.replace(
    /<string name="app_name">[^<]*<\/string>/,
    `<string name="app_name">${appName}</string>`,
  )
  xml = xml.replace(
    /<string name="title_activity_main">[^<]*<\/string>/,
    `<string name="title_activity_main">${appName}</string>`,
  )
  xml = xml.replace(
    /<string name="package_name">[^<]*<\/string>/,
    `<string name="package_name">${appId}</string>`,
  )
  xml = xml.replace(
    /<string name="custom_url_scheme">[^<]*<\/string>/,
    `<string name="custom_url_scheme">${appId}</string>`,
  )
  writeFileSync(stringsPath, xml, 'utf8')
  console.log(`Updated strings.xml app_name = ${appName}, package = ${appId}`)
}

const bgPath = resolve(root, 'android/app/src/main/res/values/ic_launcher_background.xml')
if (existsSync(bgPath)) {
  writeFileSync(
    bgPath,
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${backgroundColor}</color>
</resources>
`,
    'utf8',
  )
  console.log(`Updated ic_launcher_background = ${backgroundColor}`)
}

const densities = [
  { folder: 'mipmap-mdpi', size: 48, foreground: 108 },
  { folder: 'mipmap-hdpi', size: 72, foreground: 162 },
  { folder: 'mipmap-xhdpi', size: 96, foreground: 216 },
  { folder: 'mipmap-xxhdpi', size: 144, foreground: 324 },
  { folder: 'mipmap-xxxhdpi', size: 192, foreground: 432 },
]

const resizePs = `
Add-Type -AssemblyName System.Drawing
function Resize-Png([string]$Source, [string]$Dest, [int]$Size) {
  $img = [System.Drawing.Image]::FromFile($Source)
  try {
    $bmp = New-Object System.Drawing.Bitmap $Size, $Size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.DrawImage($img, 0, 0, $Size, $Size)
    $g.Dispose()
    $dir = Split-Path $Dest -Parent
    if (!(Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    $bmp.Save($Dest, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
  } finally {
    $img.Dispose()
  }
}
`

const psCommands = [resizePs]
for (const density of densities) {
  const dir = resolve(root, 'android/app/src/main/res', density.folder)
  mkdirSync(dir, { recursive: true })
  const launcher = resolve(dir, 'ic_launcher.png')
  const round = resolve(dir, 'ic_launcher_round.png')
  const foreground = resolve(dir, 'ic_launcher_foreground.png')
  for (const [dest, size] of [
    [launcher, density.size],
    [round, density.size],
    [foreground, density.foreground],
  ]) {
    psCommands.push(
      `Resize-Png -Source '${iconSrc.replace(/'/g, "''")}' -Dest '${dest.replace(/'/g, "''")}' -Size ${size}`,
    )
  }
}

try {
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCommands.join('\n')],
    { stdio: 'inherit' },
  )
  console.log('Generated Android mipmap launcher icons')
} catch (err) {
  console.warn('PowerShell resize failed; copying full-size PNGs as fallback')
  for (const density of densities) {
    const dir = resolve(root, 'android/app/src/main/res', density.folder)
    mkdirSync(dir, { recursive: true })
    copyFileSync(iconSrc, resolve(dir, 'ic_launcher.png'))
    copyFileSync(iconSrc, resolve(dir, 'ic_launcher_round.png'))
    copyFileSync(iconSrc, resolve(dir, 'ic_launcher_foreground.png'))
  }
}

const publicIcon = resolve(root, 'public/app-icon.png')
const distIcon = resolve(root, 'dist/app-icon.png')
mkdirSync(resolve(root, 'public'), { recursive: true })
copyFileSync(iconSrc, publicIcon)
if (existsSync(resolve(root, 'dist'))) {
  copyFileSync(iconSrc, distIcon)
  console.log('Copied app-icon.png -> public/ and dist/')
} else {
  console.log('Copied app-icon.png -> public/')
}

console.log(`Applied mobile flavor "${flavor}" (${appName})`)
