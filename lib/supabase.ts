
import { createClient } from '@supabase/supabase-js';

// Mengambil data dari environment variables Netlify jika tersedia, 
// jika tidak menggunakan fallback untuk pengembangan lokal.
const supabaseUrl = (window as any).env?.SUPABASE_URL || 'https://rfdmgjapbnbguwzljcnx.supabase.co';
const supabaseKey = (window as any).env?.SUPABASE_KEY || 'sb_publishable_N_spEM_qMwOaxaBeaIHMBg_TwHaDMG1';

export const supabase = createClient(supabaseUrl, supabaseKey);
