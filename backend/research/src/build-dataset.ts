import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeTrader, RESEARCH_SEED } from './latent-sim';
import { CORE_COMMITMENT_TYPES, ENGINE_VERSION, streamEngine } from './engine-stream';

/**
 * Builds the SIMULATED benchmark: latent-labelled trades plus the engine's alerts on each.
 * The engine costs ~9 ms per call, so traders are streamed in parallel shard processes and
 * merged in trader order. The output does not depend on the shard count.
 */

type Row = (string | number)[];
interface TraderOut {
  index: number;
  trader: Row;
  episodes: Row[];
  trades: Row[];
}

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) {
  args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
}
const nTraders = Number(args.get('traders') ?? 300);
const seed = Number(args.get('seed') ?? RESEARCH_SEED);
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'data', 'synthetic');

function buildTrader(index: number): TraderOut {
  const { params: p, trades, episodes } = makeTrader(index, seed);
  const c = p.commitments;
  const stream = new Map(
    streamEngine(trades.map((l) => l.trade), c).map((s) => [s.tradeId, s])
  );
  return {
    index,
    trader: [
      p.traderId, p.baseStake, p.gapMedianSec, p.winProb.toFixed(4), p.susceptibility.toFixed(4),
      c.maxStake, c.dailyLossLimit, c.maxTradesPerHour, c.lossStreak, c.stakeRatio,
      c.minReentrySeconds, c.maxSessionMinutes,
    ],
    episodes: episodes.map((e) => [
      e.id, e.traderId, e.sessionIdx, e.dims.join('|'), e.intensity.toFixed(4), e.length,
    ]),
    trades: trades.map((l) => {
      const s = stream.get(l.trade.id)!;
      return [
        l.traderId, l.sessionIdx, l.posInSession, l.trade.id,
        Date.parse(l.trade.openedAt), Date.parse(l.trade.closedAt),
        l.trade.stake, l.trade.profit, l.trade.outcome,
        l.inEpisode ? 1 : 0, l.episodeId ?? '', l.intensity.toFixed(4),
        l.episodeDims.join('|'), 1,
        ...CORE_COMMITMENT_TYPES.map((r) => (s.crossed.includes(r) ? 1 : 0)),
        ...CORE_COMMITMENT_TYPES.map((r) => (s.active.includes(r) ? 1 : 0)),
      ];
    }),
  };
}

const csv = (rows: Row[]) => rows.map((r) => r.join(',')).join('\n') + '\n';

async function main() {
  const shard = args.get('shard');
  if (shard !== undefined) {
    const k = Number(shard);
    const shards = Number(args.get('shards'));
    const part: TraderOut[] = [];
    for (let i = k; i < nTraders; i += shards) part.push(buildTrader(i));
    writeFileSync(join(out, `_part${k}.json`), JSON.stringify(part));
    return;
  }

  mkdirSync(out, { recursive: true });
  const shards = Math.max(1, Math.min(Number(args.get('workers') ?? cpus().length - 2), nTraders));
  const t0 = Date.now();
  console.log(`Streaming ${nTraders} SIMULATED traders through ${ENGINE_VERSION} on ${shards} workers...`);
  const script = fileURLToPath(import.meta.url);
  await Promise.all(
    Array.from({ length: shards }, (_, k) =>
      new Promise<void>((resolve, reject) => {
        const child = spawn(
          process.execPath,
          [...process.execArgv, script, '--traders', String(nTraders), '--seed', String(seed),
            '--shard', String(k), '--shards', String(shards)],
          { stdio: 'inherit' }
        );
        child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`shard ${k} exited ${code}`))));
      })
    )
  );

  const all: TraderOut[] = [];
  for (let k = 0; k < shards; k++) {
    const file = join(out, `_part${k}.json`);
    all.push(...(JSON.parse(readFileSync(file, 'utf8')) as TraderOut[]));
    rmSync(file);
  }
  all.sort((a, b) => a.index - b.index);

  const tradeHeader: Row = [
    'trader_id', 'session_idx', 'pos', 'trade_id', 'opened_ms', 'closed_ms', 'stake',
    'profit', 'outcome', 'in_episode', 'episode_id', 'intensity', 'dims', 'simulated',
    ...CORE_COMMITMENT_TYPES.map((r) => `cross_${r}`),
    ...CORE_COMMITMENT_TYPES.map((r) => `active_${r}`),
  ];
  const trades = [tradeHeader, ...all.flatMap((t) => t.trades)];
  const episodes = [
    ['episode_id', 'trader_id', 'session_idx', 'dims', 'intensity', 'length'],
    ...all.flatMap((t) => t.episodes),
  ];
  const traders = [
    ['trader_id', 'base_stake', 'gap_median_sec', 'win_prob', 'susceptibility',
      'maxStake', 'dailyLossLimit', 'maxTradesPerHour', 'lossStreak', 'stakeRatio',
      'minReentrySeconds', 'maxSessionMinutes'],
    ...all.map((t) => t.trader),
  ];

  writeFileSync(join(out, 'trades.csv'), csv(trades));
  writeFileSync(join(out, 'episodes.csv'), csv(episodes));
  writeFileSync(join(out, 'traders.csv'), csv(traders));
  writeFileSync(
    join(out, 'manifest.json'),
    JSON.stringify(
      {
        simulated: true,
        generator: 'research/src/latent-sim.ts',
        seed,
        traders: nTraders,
        trades: trades.length - 1,
        episodes: episodes.length - 1,
        engineVersion: ENGINE_VERSION,
        labels: 'latent episode state from the generator, independent of engine thresholds',
      },
      null,
      2
    ) + '\n'
  );
  console.log(
    `SIMULATED dataset: ${nTraders} traders, ${trades.length - 1} trades, ` +
      `${episodes.length - 1} episodes in ${((Date.now() - t0) / 1000).toFixed(0)}s -> ${out}`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
