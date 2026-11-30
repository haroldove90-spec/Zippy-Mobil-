import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://ppdyxsfpvbuyeytxclnr.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwZHl4c2ZwdmJ1eWV5dHhjbG5yIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU3NzQ0MDIsImV4cCI6MjA4MTM1MDQwMn0.ktAgiGtEPunWTAQiIeKK9tif6Tb6g_8n0aMxaFf92WA';

function sanitizeEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^['"]|['"]$/g, '').trim();
}

function resolveSupabaseUrl(): string {
  const candidate = sanitizeEnvValue(import.meta.env.VITE_SUPABASE_URL).replace(/\/+$/, '');
  if (!candidate) return DEFAULT_SUPABASE_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' && parsed.hostname.includes('.')) {
      return candidate;
    }
  } catch {
    // Fall back to default project URL if env var is malformed
  }
  console.warn('VITE_SUPABASE_URL tiene un formato inválido; usando configuración por defecto.');
  return DEFAULT_SUPABASE_URL;
}

function resolveSupabaseAnonKey(): string {
  const candidate = sanitizeEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY);
  const looksLikeJwt = candidate.split('.').length === 3 && candidate.length > 80;
  const looksLikePublishable = candidate.startsWith('sb_publishable_') && candidate.length > 20;
  if (candidate && !/\s/.test(candidate) && (looksLikeJwt || looksLikePublishable)) {
    return candidate;
  }
  if (candidate) {
    console.warn('VITE_SUPABASE_ANON_KEY parece incompleta o inválida; usando configuración por defecto.');
  }
  return DEFAULT_SUPABASE_ANON_KEY;
}

const supabaseUrl = resolveSupabaseUrl();
const supabaseAnonKey = resolveSupabaseAnonKey();

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
