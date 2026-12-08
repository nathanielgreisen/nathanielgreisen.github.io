import { createClient } from '@supabase/supabase-js';
import { supabasePublishableKey, supabaseUrl } from './deployment';

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: window.sessionStorage,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
