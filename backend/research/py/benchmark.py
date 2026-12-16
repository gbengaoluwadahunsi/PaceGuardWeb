"""Commitment-breach detection benchmark. SIMULATED DATA.

Compares PaceGuard's deterministic commitments against learned baselines on episodes
labelled by the generator's latent state (see research/SPEC.md).

    python research/py/benchmark.py
"""
from __future__ import annotations

import json
import time

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from common import (
    BEHAVIOUR_FEATURES, RESULTS, RULE_LABEL, RULES, add_features,
    bootstrap_ci, episode_detection, load_synthetic, per_trader_stats, rearmed_rule_alerts, rising_edge,
    rule_alerts, split_traders, summarise,
)
from models import fit_mlp, hmm_scores, window_matrix

INK = "#191919"
INK_2 = "#666666"
GRID = "#e6e6e6"
SERIES = {
    "PaceGuard rules": "#257de0",
    "Windowed MLP": "#00b894",
    "Gaussian HMM": "#6a4ce2",
}
RANDOM_GREY = "#9c9c9c"
INTENSITY_BINS = [(0.2, 0.4667, "subtle"), (0.4667, 0.7333, "moderate"), (0.7333, 1.0001, "severe")]


def style(ax, title: str, xlabel: str, ylabel: str) -> None:
    ax.set_title(title, loc="left", fontsize=11, color=INK, pad=10)
    ax.set_xlabel(xlabel, color=INK_2, fontsize=9)
    ax.set_ylabel(ylabel, color=INK_2, fontsize=9)
    ax.tick_params(colors=INK_2, labelsize=8, length=0)
    ax.grid(True, color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    for s in ax.spines.values():
        s.set_visible(False)


def evaluate(df: pd.DataFrame, alerts: np.ndarray) -> dict:
    stats = per_trader_stats(df, alerts)
    d = df[["trader_id", "episode_id", "opened_ms"]].copy()
    d["alert"] = alerts.astype(int)
    ep = episode_detection(d).merge(
        df.groupby("episode_id")[["intensity", "dims"]].first().reset_index(), on="episode_id"
    )
    res = summarise(stats)
    res["ci95"] = bootstrap_ci(stats)
    hit = ep[ep["detected"] == 1]
    res["median_ttd_trades"] = float(hit["ttd_trades"].median()) if len(hit) else None
    res["median_ttd_seconds"] = float(hit["ttd_seconds"].median()) if len(hit) else None
    res["recall_by_intensity"] = {
        name: float(ep[(ep.intensity >= lo) & (ep.intensity < hi)]["detected"].mean())
        for lo, hi, name in INTENSITY_BINS
    }
    res["recall_by_dim"] = {
        dim: float(ep[ep["dims"].str.contains(dim)]["detected"].mean())
        for dim in ["pace", "stake", "extend"]
    }
    res["episodes"] = int(len(ep))
    return res


def threshold_at_matched_far(df: pd.DataFrame, score: np.ndarray, target_far: float) -> float:
    """Highest-recall threshold on validation whose false-alert rate stays within the rules'."""
    best_tau, best_recall = float(np.max(score)) + 1, -1.0
    for tau in np.unique(np.quantile(score, np.linspace(0.5, 0.999, 120))):
        s = summarise(per_trader_stats(df, rising_edge(df, score, tau)))
        if s["false_alerts_per_100_steady"] <= target_far and s["episode_recall"] > best_recall:
            best_tau, best_recall = float(tau), s["episode_recall"]
    return best_tau


def threshold_best_f1(df: pd.DataFrame, score: np.ndarray) -> float:
    best_tau, best_f1 = 0.5, -1.0
    for tau in np.unique(np.quantile(score, np.linspace(0.5, 0.999, 120))):
        s = summarise(per_trader_stats(df, rising_edge(df, score, tau)))
        p, r = s["alert_precision"], s["episode_recall"]
        f1 = 2 * p * r / (p + r) if p + r else 0
        if f1 > best_f1:
            best_tau, best_f1 = float(tau), f1
    return best_tau


def curve(df: pd.DataFrame, score: np.ndarray) -> list[tuple[float, float]]:
    pts = []
    for tau in np.unique(np.quantile(score, np.linspace(0.6, 0.999, 70))):
        s = summarise(per_trader_stats(df, rising_edge(df, score, tau)))
        pts.append((s["false_alerts_per_100_steady"], s["episode_recall"]))
    return sorted(pts)


def precursor_share(df: pd.DataFrame, alerts: np.ndarray, horizon: int = 5) -> float:
    """Share of out-of-episode alerts followed by an episode onset within `horizon` trades
    of the same session: alerts that fire just before an episode rather than inside it."""
    ep = df["episode_id"].to_numpy()
    onset = (ep != "") & (np.roll(ep, 1) != ep)
    sess = (df["trader_id"] + ":" + df["session_idx"].astype(str)).to_numpy()
    false_idx = np.where(alerts & (df["in_episode"].to_numpy() == 0))[0]
    if not len(false_idx):
        return 0.0
    hits = 0
    for i in false_idx:
        j = slice(i + 1, min(i + 1 + horizon, len(df)))
        hits += bool(np.any(onset[j] & (sess[j] == sess[i])))
    return hits / len(false_idx)


def main() -> None:
    t0 = time.time()
    RESULTS.mkdir(parents=True, exist_ok=True)
    trades, episodes, traders = load_synthetic()
    df = add_features(trades)
    split = split_traders(traders["trader_id"].tolist())
    df["split"] = df["trader_id"].map(split)
    tr, va, te = (df[df.split == s].reset_index(drop=True) for s in ("train", "val", "test"))
    print(f"SIMULATED: {len(df)} trades | train {len(tr)} / val {len(va)} / test {len(te)} trades")

    y = tr["in_episode"].to_numpy()
    scores: dict[str, dict[str, np.ndarray]] = {}

    mlp = fit_mlp(window_matrix(tr, BEHAVIOUR_FEATURES), y)
    scores["Windowed MLP"] = {
        k: mlp.predict_proba(window_matrix(d, BEHAVIOUR_FEATURES))[:, 1] for k, d in (("val", va), ("test", te))
    }
    scores["Gaussian HMM"] = {k: hmm_scores(d) for k, d in (("val", va), ("test", te))}
    print(f"models fitted in {time.time() - t0:.0f}s")

    rules_val = summarise(per_trader_stats(va, rule_alerts(va)))
    target_far = rules_val["false_alerts_per_100_steady"]

    results: dict = {
        "simulated": True,
        "split_traders": {s: sum(v == s for v in split.values()) for s in ("train", "val", "test")},
        "test_trades": int(len(te)),
        "test_episode_share": float(te["in_episode"].mean()),
        "matched_far_target_from_val": target_far,
        "detectors": {},
    }
    rule_alert_te = rule_alerts(te)
    results["detectors"]["PaceGuard rules"] = evaluate(te, rule_alert_te)
    results["detectors"]["PaceGuard rules, re-armed alerts (variant)"] = evaluate(te, rearmed_rule_alerts(te))
    missed = episode_detection(te.assign(alert=rule_alert_te.astype(int)))
    missed = missed[missed["detected"] == 0]["episode_id"]
    active_any = te[[f"active_{r}" for r in RULES]].to_numpy().any(axis=1)
    results["missed_with_commitment_already_breached"] = {
        "missed": int(len(missed)),
        "already_breached": int(te.assign(a=active_any)[te["episode_id"].isin(missed)].groupby("episode_id")["a"].any().sum()),
    }

    rng = np.random.default_rng(11)
    rate = rule_alert_te.mean()
    results["detectors"]["Random (rules' alert rate)"] = evaluate(te, rng.random(len(te)) < rate)

    curves = {}
    for name, sc in scores.items():
        tau_m = threshold_at_matched_far(va, sc["val"], target_far)
        tau_f = threshold_best_f1(va, sc["val"])
        matched = evaluate(te, rising_edge(te, sc["test"], tau_m))
        matched["threshold"] = tau_m
        best = evaluate(te, rising_edge(te, sc["test"], tau_f))
        best["threshold"] = tau_f
        results["detectors"][f"{name} @ matched FAR"] = matched
        results["detectors"][f"{name} @ best val F1"] = best
        curves[name] = curve(te, sc["test"])
        print(f"  {name}: recall {matched['episode_recall']:.3f} at matched FAR")

    ablation = {}
    for r in RULES:
        alone = summarise(per_trader_stats(te, rule_alerts(te, [r])))
        without = summarise(per_trader_stats(te, rule_alerts(te, [x for x in RULES if x != r])))
        ablation[r] = {
            "alone": alone,
            "all_minus_this": without,
            "false_alerts_preceding_onset_5": precursor_share(te, rule_alerts(te, [r])),
        }
    results["random_false_alerts_preceding_onset_5"] = precursor_share(
        te, rng.random(len(te)) < rate
    )
    results["ablation"] = ablation

    (RESULTS / "results.json").write_text(json.dumps(results, indent=2))
    plot_tradeoff(results, curves)
    plot_intensity(results)
    plot_ablation(results)
    write_markdown(results)
    print(f"done in {time.time() - t0:.0f}s -> {RESULTS}")


def plot_tradeoff(results: dict, curves: dict) -> None:
    fig, ax = plt.subplots(figsize=(7.2, 4.6), dpi=160)
    for name, pts in curves.items():
        pts = [p for p in pts if p[0] <= 11]
        xs, ys = zip(*pts)
        ax.plot(xs, ys, color=SERIES[name], linewidth=2, label=name)
    r = results["detectors"]["PaceGuard rules"]
    ax.scatter([r["false_alerts_per_100_steady"]], [r["episode_recall"]], s=90, zorder=5,
               color=SERIES["PaceGuard rules"], edgecolor="white", linewidth=2, label="PaceGuard rules (fixed)")
    ax.annotate("PaceGuard rules", (r["false_alerts_per_100_steady"], r["episode_recall"]),
                xytext=(-30, 14), textcoords="offset points", color=INK, fontsize=9)
    rnd = results["detectors"]["Random (rules' alert rate)"]
    ax.scatter([rnd["false_alerts_per_100_steady"]], [rnd["episode_recall"]], s=60, marker="s",
               color=RANDOM_GREY, edgecolor="white", linewidth=2, label="Random alerts, same rate", zorder=4)
    ax.axvline(r["false_alerts_per_100_steady"], color=INK_2, linewidth=0.8, linestyle=(0, (3, 3)))
    style(ax, "Episode recall vs false alerts (test traders) - SIMULATED DATA",
          "False alerts per 100 steady trades", "Episode recall")
    ax.set_ylim(0, 1.02)
    ax.set_xlim(0, 11)
    ax.legend(frameon=False, fontsize=8, labelcolor=INK, loc="lower right")
    fig.tight_layout()
    fig.savefig(RESULTS / "fig_tradeoff.png")
    plt.close(fig)


def plot_intensity(results: dict) -> None:
    names = ["PaceGuard rules", "Windowed MLP @ matched FAR", "Gaussian HMM @ matched FAR"]
    colours = [SERIES["PaceGuard rules"], SERIES["Windowed MLP"], SERIES["Gaussian HMM"]]
    bins = [b[2] for b in INTENSITY_BINS]
    fig, ax = plt.subplots(figsize=(7.2, 4.2), dpi=160)
    w = 0.26
    for i, (n, c) in enumerate(zip(names, colours)):
        vals = [results["detectors"][n]["recall_by_intensity"][b] for b in bins]
        xs = np.arange(len(bins)) + (i - 1) * (w + 0.02)
        ax.bar(xs, vals, width=w, color=c, label=n.replace(" @ matched FAR", ""), edgecolor="white", linewidth=2)
        for x, v in zip(xs, vals):
            ax.text(x, v + 0.015, f"{v:.0%}", ha="center", fontsize=7.5, color=INK)
    ax.set_xticks(np.arange(len(bins)), [f"{b}\n(intensity {lo:.2f}-{min(hi, 1):.2f})" for lo, hi, b in INTENSITY_BINS])
    style(ax, "Episode recall by episode intensity, at matched false-alert rate - SIMULATED DATA", "", "Episode recall")
    ax.grid(False, axis="x")
    ax.set_ylim(0, 1.25)
    ax.set_yticks([0, 0.2, 0.4, 0.6, 0.8, 1.0])
    ax.legend(frameon=False, fontsize=8, labelcolor=INK, loc="upper center", ncol=3)
    fig.tight_layout()
    fig.savefig(RESULTS / "fig_recall_by_intensity.png")
    plt.close(fig)


def plot_ablation(results: dict) -> None:
    full = results["detectors"]["PaceGuard rules"]["episode_recall"]
    rows = sorted(
        ((RULE_LABEL[r], full - v["all_minus_this"]["episode_recall"], v["alone"]["episode_recall"])
         for r, v in results["ablation"].items()),
        key=lambda x: x[1],
    )
    fig, ax = plt.subplots(figsize=(7.2, 4.0), dpi=160)
    ys = np.arange(len(rows))
    ax.barh(ys, [r[1] for r in rows], color=SERIES["PaceGuard rules"], height=0.6)
    for y, (_, drop, alone) in zip(ys, rows):
        ax.text(drop + 0.002, y, f"-{100 * drop:.1f} pp if removed  |  {alone:.0%} recall on its own",
                va="center", fontsize=7.5, color=INK)
    ax.set_yticks(ys, [r[0] for r in rows])
    style(ax, "Recall lost when one commitment is removed - SIMULATED",
          "Drop in episode recall, percentage points (all seven minus this one)", "")
    ax.xaxis.set_major_formatter(plt.FuncFormatter(lambda v, _: f"{100 * v:.0f}"))
    ax.grid(False, axis="y")
    ax.set_xlim(0, max(r[1] for r in rows) * 2.1 + 0.01)
    fig.tight_layout()
    fig.savefig(RESULTS / "fig_ablation.png")
    plt.close(fig)


def pct(x: float | None) -> str:
    return "-" if x is None else f"{100 * x:.1f}%"


def write_markdown(results: dict) -> None:
    d = results["detectors"]
    lines = [
        "# Benchmark results - SIMULATED DATA",
        "",
        "Generated by `research/py/benchmark.py`. Do not edit by hand. Method: `research/SPEC.md`.",
        "",
        f"Test set: {results['split_traders']['test']} held-out synthetic traders, "
        f"{results['test_trades']:,} trades, {d['PaceGuard rules']['episodes']} episodes "
        f"({pct(results['test_episode_share'])} of trades inside an episode).",
        f"Learned thresholds are set on validation traders to the rules' false-alert rate there "
        f"({results['matched_far_target_from_val']:.2f} per 100 steady trades).",
        "",
        "| Detector | Episode recall (95% CI) | Alert precision (95% CI) | False alerts / 100 steady | Median time to detect |",
        "|---|---|---|---|---|",
    ]
    order = ["PaceGuard rules", "PaceGuard rules, re-armed alerts (variant)"] + [k for k in d if "@ matched FAR" in k] + [k for k in d if "@ best val F1" in k] + [
        "Random (rules' alert rate)"
    ]
    for k in order:
        r = d[k]
        ci = r["ci95"]
        ttd = "-" if r["median_ttd_trades"] is None else f"{r['median_ttd_trades']:.0f} trades / {r['median_ttd_seconds']:.0f}s"
        lines.append(
            f"| {k} | {pct(r['episode_recall'])} ({pct(ci['episode_recall'][0])}-{pct(ci['episode_recall'][1])}) "
            f"| {pct(r['alert_precision'])} ({pct(ci['alert_precision'][0])}-{pct(ci['alert_precision'][1])}) "
            f"| {r['false_alerts_per_100_steady']:.2f} | {ttd} |"
        )
    m = results["missed_with_commitment_already_breached"]
    lines += ["", f"Of the {m['missed']} test episodes the rules missed, {m['already_breached']} happened while a "
              "commitment was already breached earlier in the same session: the app alerts once per commitment "
              "per session, so it stayed silent. The re-armed variant alerts again on each new crossing."]
    lines += ["", "## Recall by episode intensity (matched false-alert rate)", "",
              "| Detector | subtle | moderate | severe |", "|---|---|---|---|"]
    for k in ["PaceGuard rules", "PaceGuard rules, re-armed alerts (variant)"] + [k for k in d if "@ matched FAR" in k]:
        ri = d[k]["recall_by_intensity"]
        lines.append(f"| {k} | {pct(ri['subtle'])} | {pct(ri['moderate'])} | {pct(ri['severe'])} |")
    lines += ["", "## Recall by what changed in the episode", "", "| Detector | pace | stake | extend |", "|---|---|---|---|"]
    for k in ["PaceGuard rules"] + [k for k in d if "@ matched FAR" in k]:
        rd = d[k]["recall_by_dim"]
        lines.append(f"| {k} | {pct(rd['pace'])} | {pct(rd['stake'])} | {pct(rd['extend'])} |")
    lines += ["", "## Ablation (PaceGuard rules)", "",
              "| Commitment | Recall alone | Precision alone | Recall, all seven minus this | Out-of-episode alerts followed by an onset within 5 trades |",
              "|---|---|---|---|---|"]
    for r, v in results["ablation"].items():
        lines.append(
            f"| {RULE_LABEL[r]} | {pct(v['alone']['episode_recall'])} | {pct(v['alone']['alert_precision'])} "
            f"| {pct(v['all_minus_this']['episode_recall'])} | {pct(v['false_alerts_preceding_onset_5'])} |"
        )
    lines += ["", f"Random alerts at the rules' rate: {pct(results['random_false_alerts_preceding_onset_5'])} "
              "of out-of-episode alerts are followed by an onset within 5 trades (the chance level)."]
    lines += ["", "![Trade-off](fig_tradeoff.png)", "", "![By intensity](fig_recall_by_intensity.png)", "",
              "![Ablation](fig_ablation.png)", ""]
    (RESULTS / "RESULTS.md").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
