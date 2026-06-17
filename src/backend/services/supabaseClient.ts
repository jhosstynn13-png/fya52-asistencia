import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Inicializar cliente de Supabase
export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

if (!supabase) {
  console.warn("⚠️ Advertencia: Credenciales de Supabase no configuradas. Asegúrate de añadir VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY a tus variables de entorno (.env).");
}
