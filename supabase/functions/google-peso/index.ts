/** soma · google-peso (cableado Deno; la lógica vive en handler.mjs). */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle } from './handler.mjs';
function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); if (legacy) return legacy;
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return typeof k.default === 'string' ? k.default : ''; } catch { return ''; }
}
Deno.serve((request: Request) => {
  const admin = createClient(Deno.env.get('SUPABASE_URL') || '', serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });
  return handle(request, { admin, id: (Deno.env.get('GOOGLE_HEALTH_CLIENT_ID') || '').trim(), secreto: (Deno.env.get('GOOGLE_HEALTH_CLIENT_SECRET') || '').trim(), log: (c: string, m: unknown) => console.error('google_peso', c, JSON.stringify(m || {})) });
});
