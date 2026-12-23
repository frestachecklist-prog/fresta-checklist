import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Sem as variáveis, o app roda em modo demonstração (dados de exemplo).
export const supabaseConfigurado = Boolean(url && anonKey);
export const supabase = supabaseConfigurado ? createClient(url!, anonKey!) : null;
