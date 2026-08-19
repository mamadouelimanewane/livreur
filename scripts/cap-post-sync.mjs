#!/usr/bin/env node
/**
 * cap-post-sync.mjs
 * Appelé après "npx cap sync" pour injecter les permissions Android GPS
 */
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { execSync } from 'child_process'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

// Trouver le manifest
let manifest = null
const candidates = [
  'android/app/src/main/AndroidManifest.xml',
]
for (const c of candidates) {
  if (existsSync(resolve(root, c))) { manifest = resolve(root, c); break }
}

if (!manifest) {
  console.log('[cap-post-sync] AndroidManifest.xml not found, skipping')
  process.exit(0)
}

let xml = readFileSync(manifest, 'utf8')

const GPS_PERMS = `    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />`

if (xml.includes('ACCESS_FINE_LOCATION')) {
  console.log('[cap-post-sync] GPS permissions already present')
} else {
  xml = xml.replace(
    '<uses-permission android:name="android.permission.INTERNET" />',
    `<uses-permission android:name="android.permission.INTERNET" />\n${GPS_PERMS}`
  )
  writeFileSync(manifest, xml)
  console.log('[cap-post-sync] GPS permissions injected into AndroidManifest.xml')
}

// Vérification
const lines = xml.split('\n').filter(l => l.includes('permission'))
console.log('[cap-post-sync] Permissions in manifest:')
lines.forEach(l => console.log(' ', l.trim()))
