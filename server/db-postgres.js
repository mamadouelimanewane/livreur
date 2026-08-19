/**
 * Client Neon PostgreSQL
 * Utilise DATABASE_URL_UNPOOLED (sans channel_binding) pour compatibilité Node.js
 */
import 'dotenv/config'
import { neon } from '@neondatabase/serverless'

// Nettoyer l'URL : supprimer channel_binding=require qui cause des erreurs en Node.js
function cleanUrl(url) {
  if (!url) return url
  return url
    .replace(/[?&]channel_binding=require/, '')
    .replace(/[?&]channel_binding=[^&]*/, '')
}

const rawUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
if (!rawUrl) throw new Error('❌ DATABASE_URL manquante dans .env')

const dbUrl = cleanUrl(rawUrl)

export const sql = neon(dbUrl)
export default sql
