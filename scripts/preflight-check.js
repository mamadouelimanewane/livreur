#!/usr/bin/env node

import { existsSync, readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

console.log('\n🚀 LiviGo - Vérification Pré-vol (Pre-flight Check)')
console.log('--------------------------------------------')

let hasErrors = false
let hasWarnings = false

// 1. Versioning
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
console.log(`📦 Version du projet : ${pkg.version}`)
if (pkg.version === '0.0.0') {
  console.warn('⚠️  Attention : La version est encore à 0.0.0. Pensez à l\'incrémenter.')
  hasWarnings = true
}

// 2. Environnement
const envPath = resolve(root, '.env')
if (!existsSync(envPath)) {
  console.error('❌ Erreur : Fichier .env manquant !');
  hasErrors = true
} else {
  const env = readFileSync(envPath, 'utf8')
  if (env.includes('YOUR_SUPABASE_URL')) {
    console.error('❌ Erreur : VITE_SUPABASE_URL contient encore un placeholder !')
    hasErrors = true
  } else {
    console.log('✅ Configuration Supabase : OK')
  }
}

// 3. Icônes
const assetsPath = resolve(root, 'assets')
const requiredIcons = ['icon-user.png', 'icon-driver.png']
let iconsOk = true
requiredIcons.forEach(icon => {
  if (!existsSync(resolve(assetsPath, icon))) {
    iconsOk = false
  }
})

if (iconsOk) {
  console.log('✅ Icônes d\'application : OK')
} else {
  console.warn('⚠️  Attention : Certaines icônes sont manquantes. Lancez "npm run icons".')
  hasWarnings = true
}

// 4. Capacitor Android
if (existsSync(resolve(root, 'android'))) {
  console.log('✅ Plateforme Android : Présente')
} else {
  console.error('❌ Erreur : Dossier "android" manquant. Lancez "npx cap add android".')
  hasErrors = true
}

console.log('--------------------------------------------')
if (hasErrors) {
  console.log('🛑 Échec : Corrigez les erreurs avant de compiler.')
  process.exit(1)
} else if (hasWarnings) {
  console.log('⚠️  Check réussi (avec avertissements). Prêt pour le build !')
} else {
  console.log('🚀 Tout est parfait ! Build en cours...')
}
