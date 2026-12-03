import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

type SnapshotHandler = (state: unknown, updatedAt: string | null) => void;

let channel: RealtimeChannel | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;

async function pollSnapshot(
  userId: string,
  onSnapshot: SnapshotHandler
): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase
    .from('paceguard_state')
    .select('state, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (data?.state) {
    onSnapshot(data.state, (data.updated_at as string | null) ?? null);
  }
}

export function startRealtime(
  userId: string,
  onSnapshot: SnapshotHandler
): void {
  stopRealtime();
  if (!supabase) return;

  channel = supabase
    .channel(`paceguard:${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'paceguard_state',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new as {
          state?: unknown;
          updated_at?: string | null;
        } | null;
        if (row?.state) onSnapshot(row.state, row.updated_at ?? null);
      }
    )
    .subscribe();

  // Polling fallback for environments where Realtime is not enabled.
  pollTimer = setInterval(() => {
    void pollSnapshot(userId, onSnapshot);
  }, 30000);
}

export function stopRealtime(): void {
  if (channel && supabase) {
    void supabase.removeChannel(channel);
  }
  channel = null;
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}
