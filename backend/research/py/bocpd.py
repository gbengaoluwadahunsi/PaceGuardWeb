"""Bayesian online change-point detection (Adams & MacKay, 2007) on trade cadence and stake.

Unsupervised: it never sees episode labels. On SIMULATED data it is scored against the
true episode boundaries; on a real export (if present) it draws the case-study timeline.

    python research/py/bocpd.py
"""
from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy.special import gammaln

from common import RESULTS, ROOT, add_features, load_synthetic, rule_alerts, split_traders

INK, INK_2, GRID = "#191919", "#666666", "#e6e6e6"
SERIES_1, SERIES_2 = "#257de0", "#f47230"
EPISODE_FILL = "#ececec"
HAZARD = 1 / 40
TOLERANCE = 2
STREAMS = ["log_gap_rel", "log_stake_rel"]


def bocpd_map_runlength(x: np.ndarray, hazard: float = HAZARD, max_rl: int = 400) -> np.ndarray:
    """MAP run length after each observation, Normal-Gamma prior, Student-t predictive."""
    mu0, kappa0, alpha0, beta0 = 0.0, 1.0, 1.0, 1.0
    R = np.array([1.0])
    mu, kappa = np.array([mu0]), np.array([kappa0])
    alpha, beta = np.array([alpha0]), np.array([beta0])
    out = np.zeros(len(x), dtype=int)
    for t, xt in enumerate(x):
        scale2 = beta * (kappa + 1) / (alpha * kappa)
        nu = 2 * alpha
        z = (xt - mu) ** 2 / (nu * scale2)
        logp = (
            gammaln((nu + 1) / 2) - gammaln(nu / 2)
            - 0.5 * np.log(np.pi * nu * scale2) - (nu + 1) / 2 * np.log1p(z)
        )
        pred = np.exp(logp)
        growth = R * pred * (1 - hazard)
        cp = (R * pred * hazard).sum()
        R = np.concatenate([[cp], growth])
        R /= R.sum()
        mu_new = (kappa * mu + xt) / (kappa + 1)
        beta_new = beta + kappa * (xt - mu) ** 2 / (2 * (kappa + 1))
        mu = np.concatenate([[mu0], mu_new])
        kappa = np.concatenate([[kappa0], kappa + 1])
        alpha = np.concatenate([[alpha0], alpha + 0.5])
        beta = np.concatenate([[beta0], beta_new])
        if len(R) > max_rl:
            R, mu, kappa, alpha, beta = (a[:max_rl] for a in (R, mu, kappa, alpha, beta))
            R /= R.sum()
        out[t] = int(np.argmax(R))
    return out


def change_points(x: np.ndarray) -> list[tuple[int, int]]:
    """(detected_at, located_at): a change is declared when the MAP run length collapses."""
    rl = bocpd_map_runlength(x)
    cps = []
    for t in range(1, len(rl)):
        if rl[t] < rl[t - 1] - 1:
            cps.append((t, t - rl[t]))
    return cps


def trader_change_points(tdf: pd.DataFrame) -> list[tuple[int, int]]:
    found: list[tuple[int, int]] = []
    for col in STREAMS:
        x = tdf[col].to_numpy(dtype=float)
        x = (x - x.mean()) / (x.std() + 1e-9)
        found += change_points(x)
    found.sort(key=lambda c: c[1])
    merged: list[tuple[int, int]] = []
    for det, loc in found:
        if merged and abs(loc - merged[-1][1]) <= TOLERANCE:
            merged[-1] = (min(det, merged[-1][0]), merged[-1][1])
        else:
            merged.append((det, loc))
    return merged


def true_boundaries(tdf: pd.DataFrame) -> list[int]:
    ep = tdf["episode_id"].to_numpy()
    prev = np.concatenate([[""], ep[:-1]])
    return [i for i in range(len(ep)) if ep[i] != prev[i]]


def match(cps: list[tuple[int, int]], truth: list[int]) -> tuple[int, int, list[int]]:
    used, tp_cp, delays = set(), 0, []
    for det, loc in cps:
        cands = [b for b in truth if abs(b - loc) <= TOLERANCE and b not in used]
        if cands:
            b = min(cands, key=lambda b: abs(b - loc))
            used.add(b)
            tp_cp += 1
            delays.append(det - b)
    return tp_cp, len(used), delays


def style(ax, ylabel: str) -> None:
    ax.set_ylabel(ylabel, color=INK_2, fontsize=8.5)
    ax.tick_params(colors=INK_2, labelsize=8, length=0)
    ax.grid(True, axis="y", color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    for s in ax.spines.values():
        s.set_visible(False)


def timeline(tdf: pd.DataFrame, cps: list[tuple[int, int]], title: str, path: Path, labelled: bool) -> None:
    x = np.arange(len(tdf))
    fig, axes = plt.subplots(2, 1, figsize=(9.5, 4.8), dpi=160, sharex=True)
    panels = [("log_gap_rel", "Re-entry gap\n(log, vs own median)", SERIES_1),
              ("log_stake_rel", "Stake\n(log, vs own median)", SERIES_2)]
    alerts = rule_alerts(tdf)
    for ax, (col, label, colour) in zip(axes, panels):
        if labelled:
            ep = tdf["in_episode"].to_numpy()
            starts = np.where(np.diff(np.concatenate([[0], ep])) == 1)[0]
            ends = np.where(np.diff(np.concatenate([ep, [0]])) == -1)[0]
            for s, e in zip(starts, ends):
                ax.axvspan(s - 0.5, e + 0.5, color=EPISODE_FILL, linewidth=0)
        ax.plot(x, tdf[col], color=colour, linewidth=1.4)
        for _, loc in cps:
            ax.axvline(loc, color=INK, linewidth=0.9, linestyle=(0, (3, 2)))
        style(ax, label)
    top = axes[0]
    ymax = top.get_ylim()[1]
    top.scatter(x[alerts], np.full(alerts.sum(), ymax * 0.92), marker="v", s=28, color=INK, zorder=5)
    sess_starts = np.where(np.diff(tdf["session_idx"].to_numpy()) != 0)[0] + 1
    for ax in axes:
        for s in sess_starts:
            ax.axvline(s - 0.5, color=GRID, linewidth=1.6, zorder=0)
    axes[0].set_title(title, loc="left", fontsize=10.5, color=INK, pad=8)
    axes[1].set_xlabel("Trade number", color=INK_2, fontsize=8.5)
    legend = [
        plt.Line2D([], [], color=INK, linestyle=(0, (3, 2)), label="BOCPD change-point (no labels used)"),
        plt.Line2D([], [], color=INK, marker="v", linestyle="", label="PaceGuard commitment alert"),
    ]
    if labelled:
        legend.insert(0, plt.Rectangle((0, 0), 1, 1, color=EPISODE_FILL, label="True episode (latent label)"))
    fig.legend(handles=legend, loc="lower center", ncol=len(legend), frameon=False, fontsize=8, labelcolor=INK)
    fig.tight_layout(rect=(0, 0.06, 1, 1))
    fig.savefig(path)
    plt.close(fig)


def run_synthetic() -> dict:
    trades, _, traders = load_synthetic()
    df = add_features(trades)
    split = split_traders(traders["trader_id"].tolist())
    rng = np.random.default_rng(5)
    tot = {"cps": 0, "tp_cp": 0, "boundaries": 0, "found": 0, "rand_tp": 0, "rand_found": 0}
    delays: list[int] = []
    per_trader = {}
    for tid, tdf in df.groupby("trader_id", sort=False):
        tdf = tdf.reset_index(drop=True)
        cps = trader_change_points(tdf)
        truth = true_boundaries(tdf)
        tp, found, d = match(cps, truth)
        rand = [(int(i), int(i)) for i in np.sort(rng.choice(len(tdf), size=len(cps), replace=False))]
        rtp, rfound, _ = match(rand, truth)
        tot["cps"] += len(cps)
        tot["tp_cp"] += tp
        tot["boundaries"] += len(truth)
        tot["found"] += found
        tot["rand_tp"] += rtp
        tot["rand_found"] += rfound
        delays += d
        per_trader[tid] = (cps, len(truth), found)

    res = {
        "simulated": True,
        "traders": int(df["trader_id"].nunique()),
        "hazard": HAZARD,
        "tolerance_trades": TOLERANCE,
        "change_points": tot["cps"],
        "true_boundaries": tot["boundaries"],
        "precision": tot["tp_cp"] / max(tot["cps"], 1),
        "recall": tot["found"] / max(tot["boundaries"], 1),
        "random_precision": tot["rand_tp"] / max(tot["cps"], 1),
        "random_recall": tot["rand_found"] / max(tot["boundaries"], 1),
        "median_detection_delay_trades": float(np.median(delays)) if delays else None,
    }

    test_ids = [t for t in per_trader if split[t] == "test"]
    pick = max(test_ids, key=lambda t: (per_trader[t][2], -abs(per_trader[t][1] - 8)))
    tdf = df[df.trader_id == pick].reset_index(drop=True)
    first_s = int(tdf.loc[tdf.in_episode == 1, "session_idx"].min())
    window = tdf[(tdf.session_idx >= first_s) & (tdf.session_idx < first_s + 4)].reset_index(drop=True)
    cps_w = trader_change_points(window)
    timeline(window, cps_w, f"SIMULATED trader {pick}: change-points vs true episodes (4 sessions)",
             RESULTS / "fig_bocpd_timeline.png", labelled=True)
    res["timeline_trader"] = pick
    return res


def run_real() -> dict | None:
    path = ROOT / "data" / "real" / "trades.csv"
    if not path.exists():
        return None
    raw = pd.read_csv(path)
    raw["in_episode"] = 0
    raw["episode_id"] = ""
    raw["intensity"] = 0.0
    raw["dims"] = ""
    df = add_features(raw)
    cps = trader_change_points(df) if len(df) >= 30 else []
    timeline(df, cps, f"REAL Deriv Demo account: {len(df)} trades (n = 1, no labels)",
             RESULTS / "fig_real_timeline.png", labelled=False)
    return {"trades": int(len(df)), "change_points": len(cps), "enough_for_bocpd": len(df) >= 30}


if __name__ == "__main__":
    RESULTS.mkdir(parents=True, exist_ok=True)
    out = {"synthetic": run_synthetic(), "real": run_real()}
    (RESULTS / "bocpd.json").write_text(json.dumps(out, indent=2))
    print(json.dumps(out, indent=2))
