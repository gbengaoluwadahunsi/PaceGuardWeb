import type { Trade } from '../types';

export interface Mt5BridgeState {
  connected: boolean;
  lastSeenAt: string | null;
  account: ({
    accountId: string;
    currency: string;
    balance: number;
    server: string;
    equity: number;
    openPositions: Array<{
      symbol: string;
      side: 'buy' | 'sell';
      volume: number;
      floatingPnl: number;
    }>;
  }) | null;
  trades: Trade[];
  cursor: number;
}

let timer: number | null = null;
let cursor = 0;
let inFlight = false;
let publish: ((state: Mt5BridgeState) => void) | null = null;
let reportError: ((error: Error) => void) | null = null;
let consumeTrades: ((state: Mt5BridgeState) => void) | null = null;

export async function readMt5Bridge(after: number, signal?: AbortSignal): Promise<Mt5BridgeState> {
  const response = await fetch(`/mt5-bridge/state?after=${after}`, {
    cache: 'no-store',
    signal,
  });
  if (!response.ok) throw new Error(`Local MT5 bridge returned ${response.status}.`);
  return (await response.json()) as Mt5BridgeState;
}

export function startMt5BridgeStream(
  onState: (state: Mt5BridgeState) => void,
  onError: (error: Error) => void,
  onTrades: (state: Mt5BridgeState) => void,
): void {
  publish = onState;
  reportError = onError;
  consumeTrades = onTrades;
  if (timer !== null) return;

  const poll = async () => {
    if (inFlight) return;
    inFlight = true;
    try {
      const state = await readMt5Bridge(cursor);
      cursor = state.cursor;
      publish?.(state);
      if (state.account && state.trades.length) consumeTrades?.(state);
    } catch (error) {
      reportError?.(error instanceof Error ? error : new Error('Could not reach the local MT5 bridge.'));
    } finally {
      inFlight = false;
    }
  };

  void poll();
  timer = window.setInterval(() => void poll(), 2500);
}

export function stopMt5BridgeStream(): void {
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  publish = null;
  reportError = null;
  consumeTrades = null;
}

export function isMt5BridgeStreamActive(): boolean {
  return timer !== null;
}
