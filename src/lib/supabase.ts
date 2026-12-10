import { createClient } from '@supabase/supabase-js'

// These two values are public by design (they only allow what the database's row rules allow).
export const SUPABASE_URL = 'https://jrbbnoijocoymareokej.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_1UDayAxU8RJRQkp_Xjxjag_AYnyE7kE'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
