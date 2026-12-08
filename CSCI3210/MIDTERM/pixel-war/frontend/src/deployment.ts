// This project URL and publishable key are public browser configuration.
// Authorization is enforced by Supabase Auth, RLS, and database functions.
export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://yyuevlfjpujbfmxvwjcz.supabase.co';
export const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_N3jjEgfLEM6xVRlapUK9QQ_kCJAtsA7';
export const backendConfigured = Boolean(supabaseUrl && supabasePublishableKey);
