import { describe, expect, it } from 'vitest';
import {
  AGENT_VERSION,
  runDeterministicAgents,
  type AgentFinding,
} from '../src/sdk/agents';
import { DEFAULT_COMMITMENTS } from '../src/sdk/data/constitution';
import { generate, SEED } from '../src/sdk/simulator';
import type { Outcome, Trade } from '../src/sdk/types';

const BASE = Date.parse('2026-12-18T09:00:00.000Z');

function trade(
  id: string,
  minutes: number,
  outcome: Outcome,
  stake: number,
  profit: number,
  sessionId = 's1'
): Trade {
  const opened = new Date(BASE + minutes * 60000).toISOString();
  return {
    id,
    userId: 'u1',
    accountId: 'a1',
    sessionId,
    source: 'simulator',
    provider: 'simulated-deriv',
    providerContractId: id,
    stake,
    payout: Math.max(0, stake + profit),
    profit,
    currency: 'USD',
    outcome,
    openedAt: opened,
    closedAt: opened,
    receivedAt: opened,
    simulated: true,
  };
}

function agentsFor(
  trades: Trade[],
  config?: Parameters<typeof runDeterministicAgents>[1]
) {
  return runDeterministicAgents(
    {
      trades,
      commitments: DEFAULT_COMMITMENTS,
      sessionId: 's1',
      currency: 'USD',
      timezone: 'UTC',
    },
    config
  ).findings;
}

function byId(findings: AgentFinding[], agentId: AgentFinding['agentId']) {
  const found = findings.find((f) => f.agentId === agentId);
  if (!found) throw new Error(`missing agent ${agentId}`);
  return found;
}

describe('deterministic observational agents', () => {
  it('triggers all four agents on the escalation session and none on calm', () => {
    const build = (name: 'escalation' | 'calm') => {
      const sc = generate(name, { seed: SEED, baseTime: BASE });
      return runDeterministicAgents({
        trades: [...sc.history, ...sc.current],
        commitments: DEFAULT_COMMITMENTS,
        sessionId: sc.meta.currentSessionId,
        currency: 'USD',
        timezone: 'UTC',
        now: sc.current[sc.current.length - 1].openedAt,
      });
    };

    const escalation = build('escalation');
    const calm = build('calm');
    expect(escalation.version).toBe(AGENT_VERSION);
    expect(escalation.findings).toHaveLength(4);
    expect(escalation.findings.every((f) => f.triggered)).toBe(true);
    expect(calm.findings.every((f) => !f.triggered)).toBe(true);

    expect(byId(escalation.findings, 'martingale_progression').evidence[0].observedValue).toBe(5);
    expect(byId(escalation.findings, 'profit_giveback').evidence[0].observedValue).toBe(11.48);
    expect(byId(escalation.findings, 'trade_burst').evidence[0].observedValue).toBe(11);
    expect(
      byId(escalation.findings, 'post_breach_continuation').evidence[0].observedValue
    ).toBe(12);
  });

  it('stays deterministic across repeated runs', () => {
    const sc = generate('escalation', { seed: SEED, baseTime: BASE });
    const input = {
      trades: [...sc.history, ...sc.current],
      commitments: DEFAULT_COMMITMENTS,
      sessionId: sc.meta.currentSessionId,
    };
    expect(runDeterministicAgents(input)).toEqual(runDeterministicAgents(input));
  });

  it('martingale agent flags exactly at the configured number of rises', () => {
    const twoLosses = [
      trade('m1', 0, 'loss', 1, -1),
      trade('m2', 1, 'loss', 2, -2),
    ];
    const threeLosses = [...twoLosses, trade('m3', 2, 'loss', 3, -3)];

    expect(byId(agentsFor(twoLosses), 'martingale_progression').triggered).toBe(false);
    expect(byId(agentsFor(threeLosses), 'martingale_progression').triggered).toBe(true);
    expect(
      byId(agentsFor(threeLosses, { martingaleMinRises: 3 }), 'martingale_progression')
        .triggered
    ).toBe(false);
  });

  it('profit give-back agent holds at the threshold and trips one cent past', () => {
    const atLimit = [
      trade('g1', 0, 'win', 1, 10),
      trade('g2', 1, 'loss', 1, -8),
    ];
    const pastLimit = [...atLimit, trade('g3', 2, 'loss', 1, -0.01)];

    expect(byId(agentsFor(atLimit), 'profit_giveback').triggered).toBe(false);
    const triggered = byId(agentsFor(pastLimit), 'profit_giveback');
    expect(triggered.triggered).toBe(true);
    expect(triggered.evidence[0].observedValue).toBe(8.01);
  });

  it('trade burst agent holds at the limit and trips one trade past', () => {
    const three = [
      trade('b1', 0, 'win', 1, 0.82),
      trade('b2', 1, 'win', 1, 0.82),
      trade('b3', 2, 'win', 1, 0.82),
    ];
    const four = [...three, trade('b4', 3, 'win', 1, 0.82)];

    expect(
      byId(agentsFor(three, { burstWindowMinutes: 15, burstMaxTrades: 3 }), 'trade_burst')
        .triggered
    ).toBe(false);
    expect(
      byId(agentsFor(four, { burstWindowMinutes: 15, burstMaxTrades: 3 }), 'trade_burst')
        .triggered
    ).toBe(true);
  });

  it('post-breach agent triggers only when a trade follows the first breach', () => {
    const threeLosses = [
      trade('p1', 0, 'loss', 1, -1),
      trade('p2', 5, 'loss', 1, -1),
      trade('p3', 10, 'loss', 1, -1),
    ];
    const continued = [
      ...threeLosses,
      trade('p4', 20, 'win', 1, 0.82),
    ];

    const stopped = byId(agentsFor(threeLosses), 'post_breach_continuation');
    const keptGoing = byId(agentsFor(continued), 'post_breach_continuation');
    expect(stopped.triggered).toBe(false);
    expect(stopped.evidence[0].observedValue).toBe(0);
    expect(keptGoing.triggered).toBe(true);
    expect(keptGoing.evidence[0].observedValue).toBe(1);
    expect(keptGoing.evidence[0].explanation).toContain('loss_streak_pause');
  });
});
