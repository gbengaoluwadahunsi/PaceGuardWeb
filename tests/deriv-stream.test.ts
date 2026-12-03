import { afterEach, describe, expect, it, vi } from 'vitest';
import { startDerivDemoStream } from '../web/src/core/lib/deriv';

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances: FakeWebSocket[] = [];

  readyState = FakeWebSocket.CONNECTING;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.();
  }

  emitOpen() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }

  emitMessage(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
}

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify(body),
  } as Response;
}

describe('startDerivDemoStream', () => {
  afterEach(() => {
    FakeWebSocket.instances = [];
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('opens the OTP socket, requests closed trades, and emits new trades', async () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/otp')) {
        return jsonResponse({ data: { url: 'wss://example.test/ws/demo' } });
      }
      return jsonResponse({
        data: [
          {
            account_id: 'DOT1',
            account_type: 'demo',
            currency: 'USD',
            balance: 100,
          },
        ],
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const onTrades = vi.fn();
    const onStatus = vi.fn();
    const stop = startDerivDemoStream('token', undefined, {
      onTrades,
      onStatus,
    });

    expect(onStatus.mock.calls.some((call) => call[0] === 'connecting')).toBe(
      true
    );

    await vi.waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1);
    });
    const socket = FakeWebSocket.instances[0]!;
    socket.emitOpen();

    expect(onStatus.mock.calls.some((call) => call[0] === 'live')).toBe(true);
    const sent = socket.sent.map((line) => JSON.parse(line));
    expect(sent.some((msg) => msg.profit_table === 1)).toBe(true);

    socket.emitMessage({
      profit_table: {
        transactions: [
          {
            contract_id: 11,
            buy_price: 1,
            sell_price: 2,
            purchase_time: 1_767_000_000,
            sell_time: 1_767_000_060,
            underlying_symbol: 'R_100',
          },
        ],
      },
    });

    expect(onTrades).toHaveBeenCalledTimes(1);
    const [account, trades] = onTrades.mock.calls[0]!;
    expect(account.accountId).toBe('DOT1');
    expect(trades).toHaveLength(1);
    expect(trades[0].providerContractId).toBe('11');
    expect(trades[0].profit).toBe(1);

    stop();
    expect(socket.readyState).toBe(FakeWebSocket.CLOSED);
    expect(onStatus.mock.calls.some((call) => call[0] === 'stopped')).toBe(true);
  });
});
