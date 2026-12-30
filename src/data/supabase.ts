import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { PushRow, RemoteRow, RemoteStore } from './sync';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
/** `npm run dev:local` liga este modo para desenvolver sem login. */
const localOnly = import.meta.env.VITE_LOCAL_ONLY === '1';

/** null quando as variáveis não estão configuradas: o app roda só com dados locais. */
/**
 * PKCE: o link de confirmação do e-mail volta com `?code=` na URL, e não com `#access_token`,
 * que colidiria com as rotas do app (que usam o `#`).
 */
export const supabase: SupabaseClient | null =
  url && key && !localOnly ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null;

const PAGE = 500;

export function createSupabaseRemote(client: SupabaseClient, userId: string): RemoteStore {
  return {
    async pull(table, since) {
      const all: RemoteRow[] = [];
      for (let from = 0; ; from += PAGE) {
        let query = client
          .from(table)
          .select('id, data, server_updated_at')
          .order('server_updated_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, from + PAGE - 1);
        if (since) query = query.gte('server_updated_at', since);
        const { data, error } = await query;
        if (error) throw error;
        all.push(...(data as RemoteRow[]));
        if (data.length < PAGE) return all;
      }
    },

    async push(table, rows: PushRow[]) {
      for (let i = 0; i < rows.length; i += PAGE) {
        const batch = rows.slice(i, i + PAGE).map((r) => ({ ...r, user_id: userId }));
        const { error } = await client.from(table).upsert(batch, { onConflict: 'user_id,id' });
        if (error) throw error;
      }
    },
  };
}
