/**
 * chatService.js - Chat in-app conducteur ↔ client
 */
import { supabase } from './supabaseClient'

const QUICK_MESSAGES_DRIVER = [
  "J'arrive dans 2 minutes",
  "Je suis arrivé, je vous attends",
  "Je cherche le bon emplacement",
  "Désolé pour le retard",
  "Pouvez-vous sortir s'il vous plaît ?",
]
const QUICK_MESSAGES_PASSENGER = [
  "Je descends maintenant",
  "Je suis devant l'entrée",
  "Attendez 2 minutes s'il vous plaît",
  "Je vous appelle",
  "D'accord, merci",
]

export function getQuickMessages(role = 'passenger') {
  return role === 'driver' ? QUICK_MESSAGES_DRIVER : QUICK_MESSAGES_PASSENGER
}

export async function sendMessage({ rideId, senderId, senderRole, text }) {
  try {
    const { data, error } = await supabase.from('chat_messages').insert({
      ride_id: rideId, sender_id: senderId, sender_role: senderRole,
      text, read: false, created_at: new Date().toISOString()
    }).select().single()
    if (error) throw error
    return data
  } catch {
    return { id: Date.now(), ride_id: rideId, sender_id: senderId, sender_role: senderRole, text, read: false, created_at: new Date().toISOString() }
  }
}

export async function getMessages(rideId) {
  try {
    const { data, error } = await supabase.from('chat_messages')
      .select('*').eq('ride_id', rideId).order('created_at', { ascending: true })
    if (error) throw error
    return data || []
  } catch {
    return []
  }
}

export function subscribeToMessages(rideId, onMessage) {
  const channel = supabase.channel(`chat:${rideId}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'chat_messages',
      filter: `ride_id=eq.${rideId}`
    }, payload => onMessage(payload.new))
    .subscribe()
  return () => channel.unsubscribe()
}

export async function markRead(rideId, receiverId) {
  try {
    await supabase.from('chat_messages')
      .update({ read: true })
      .eq('ride_id', rideId).neq('sender_id', receiverId)
  } catch {}
}
