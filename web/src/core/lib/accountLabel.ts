import type { DerivConnectionState } from '../types';

export function accountProviderLabel(account: DerivConnectionState | null | undefined): string {
  if (account?.platform === 'mt5') return 'Deriv MT5 Demo';
  if (account?.platform === 'alpaca') return 'Alpaca Paper';
  return 'Deriv Demo';
}
