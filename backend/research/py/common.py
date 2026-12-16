"""Shared loading, causal features and alert/episode metrics for the research benchmark.

Every feature at trade t uses only trades <= t of the same trader: the same view the
PaceGuard engine has when it evaluates trade t.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
SYN = ROOT / "data" / "synthetic"
RESULTS = ROOT / "results"
RULES = [
    "max_stake",
    "daily_loss_limit",
    "trade_frequency",
    "loss_streak_pause",
    "post_loss_stake_escalation",
    "rapid_re_entry",
    "extended_session",
]
RULE_LABEL = {
    "max_stake": "Max stake",
    "daily_loss_limit": "Daily loss limit",
    "trade_frequency": "Trade frequency",
    "loss_streak_pause": "Loss-streak pause",
    "post_loss_stake_escalation": "Post-loss stake escalation",
    "rapid_re_entry": "Rapid re-entry",
    "extended_session": "Session length",
}
BEHAVIOUR_FEATURES = [
    "pos",
    "log_gap_rel",
    "first_in_session",
    "prev_loss",
    "loss_streak",
    "log_stake_rel",
    "log_stake_ratio_prev",
    "trades_last_hour",
    "session_min",
    "session_net_rel",
    "day_net_rel",
    "roll_gap_rel",
    "roll_stake_rel",
]


def load_synthetic() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    trades = pd.read_csv(SYN / "trades.csv", dtype={"episode_id": str, "dims": str})
    trades["episode_id"] = trades["episode_id"].fillna("")
    trades["dims"] = trades["dims"].fillna("")
    episodes = pd.read_csv(SYN / "episodes.csv")
    traders = pd.read_csv(SYN / "traders.csv")
    return trades, episodes, traders


def _expanding_prior_median(x: pd.Series) -> pd.Series:
    """Median of strictly earlier values; NaN for the first."""
    return x.expanding().median().shift(1)


def add_features(trades: pd.DataFrame) -> pd.DataFrame:
    df = trades.sort_values(["trader_id", "opened_ms"]).reset_index(drop=True)
    g_tr = df.groupby("trader_id", sort=False)
    g_ss = df.groupby(["trader_id", "session_idx"], sort=False)

    prev_close = g_ss["closed_ms"].shift(1)
    gap = (df["opened_ms"] - prev_close) / 1000.0
    df["gap_s"] = gap
    df["first_in_session"] = gap.isna().astype(int)
    gap_med = gap.groupby(df["trader_id"]).transform(_expanding_prior_median)
    df["log_gap_rel"] = np.log(np.clip(gap, 1, None) / np.clip(gap_med, 1, None)).fillna(0.0)

    df["is_loss"] = (df["outcome"] == "loss").astype(int)
    df["prev_loss"] = g_ss["is_loss"].shift(1).fillna(0).astype(int)
    run_id = (df["is_loss"] == 0).groupby([df["trader_id"], df["session_idx"]]).cumsum()
    df["loss_streak"] = df.groupby(["trader_id", "session_idx", run_id])["is_loss"].cumsum()

    stake_med = g_tr["stake"].transform(_expanding_prior_median)
    df["base_stake_est"] = stake_med.fillna(df["stake"])
    df["log_stake_rel"] = np.log(df["stake"] / df["base_stake_est"])
    df["log_stake_ratio_prev"] = np.log(df["stake"] / g_ss["stake"].shift(1)).fillna(0.0)

    t = df["opened_ms"].to_numpy()
    keys = (df["trader_id"] + ":" + df["session_idx"].astype(str)).to_numpy()
    last_hour = np.zeros(len(df), dtype=int)
    start = 0
    for i in range(len(df)):
        if i > 0 and keys[i] != keys[i - 1]:
            start = i
        lo = start + np.searchsorted(t[start : i + 1], t[i] - 3_600_000, side="right")
        last_hour[i] = i + 1 - lo
    df["trades_last_hour"] = last_hour

    df["session_min"] = (df["opened_ms"] - g_ss["opened_ms"].transform("first")) / 60000.0
    df["session_net_rel"] = g_ss["profit"].cumsum() / df["base_stake_est"]
    day = (df["opened_ms"] // 86_400_000).astype(int)
    df["day_net_rel"] = df.groupby(["trader_id", day])["profit"].cumsum() / df["base_stake_est"]
    df["roll_gap_rel"] = g_ss["log_gap_rel"].transform(lambda s: s.rolling(5, min_periods=1).mean())
    df["roll_stake_rel"] = g_ss["log_stake_rel"].transform(lambda s: s.rolling(5, min_periods=1).mean())
    return df



def split_traders(trader_ids: list[str], seed: int = 20261218) -> dict[str, str]:
    rng = np.random.default_rng(seed)
    ids = np.array(sorted(trader_ids))
    rng.shuffle(ids)
    n = len(ids)
    n_tr, n_va = int(0.6 * n), int(0.2 * n)
    split = {}
    for i, tid in enumerate(ids):
        split[tid] = "train" if i < n_tr else "val" if i < n_tr + n_va else "test"
    return split


def rising_edge(df: pd.DataFrame, score: np.ndarray, tau: float) -> np.ndarray:
    """Alert when the score first reaches tau, re-arming once it drops below; resets per session."""
    above = score >= tau
    prev = pd.Series(above).groupby([df["trader_id"].to_numpy(), df["session_idx"].to_numpy()]).shift(1)
    prev = prev.fillna(False).to_numpy(dtype=bool)
    return above & ~prev


def rule_alerts(df: pd.DataFrame, rules: list[str] = RULES) -> np.ndarray:
    return df[[f"cross_{r}" for r in rules]].to_numpy().sum(axis=1) > 0


def rearmed_rule_alerts(df: pd.DataFrame, rules: list[str] = RULES) -> np.ndarray:
    """Variant (offline only): alert whenever a commitment goes from clear to breached,
    not just the first time per session."""
    act = df[[f"active_{r}" for r in rules]].astype(bool)
    prev = act.groupby([df["trader_id"], df["session_idx"]]).shift(1).fillna(False).astype(bool)
    return (act & ~prev).to_numpy().any(axis=1)


def per_trader_stats(df: pd.DataFrame, alerts: np.ndarray) -> pd.DataFrame:
    """Per-trader counts, so bootstrap CIs can resample traders cheaply."""
    d = pd.DataFrame(
        {
            "trader_id": df["trader_id"].to_numpy(),
            "alert": alerts.astype(int),
            "in_ep": df["in_episode"].to_numpy(),
            "episode_id": df["episode_id"].to_numpy(),
            "opened_ms": df["opened_ms"].to_numpy(),
        }
    )
    d["alert_in_ep"] = d["alert"] * d["in_ep"]
    d["false_alert"] = d["alert"] * (1 - d["in_ep"])
    d["steady"] = 1 - d["in_ep"]
    agg = d.groupby("trader_id").agg(
        alerts=("alert", "sum"),
        alerts_in_ep=("alert_in_ep", "sum"),
        false_alerts=("false_alert", "sum"),
        steady=("steady", "sum"),
    )
    ep = episode_detection(d)
    ep_agg = ep.groupby("trader_id").agg(episodes=("detected", "size"), detected=("detected", "sum"))
    return agg.join(ep_agg, how="left").fillna(0)


def episode_detection(d: pd.DataFrame) -> pd.DataFrame:
    """One row per episode: detected, and time to the first alert inside it."""
    e = d[d["episode_id"] != ""].copy()
    g = e.groupby("episode_id", sort=False)
    e["idx"] = g.cumcount()
    e["t0"] = g["opened_ms"].transform("first")
    e["hit_idx"] = np.where(e["alert"] == 1, e["idx"], np.nan)
    e["hit_ms"] = np.where(e["alert"] == 1, e["opened_ms"] - e["t0"], np.nan)
    out = e.groupby("episode_id", sort=False).agg(
        trader_id=("trader_id", "first"),
        ttd_trades=("hit_idx", "min"),
        ttd_ms=("hit_ms", "min"),
    )
    out["detected"] = out["ttd_trades"].notna().astype(int)
    out["ttd_seconds"] = out["ttd_ms"] / 1000.0
    return out.drop(columns="ttd_ms").reset_index()


def summarise(stats: pd.DataFrame) -> dict[str, float]:
    s = stats.sum()
    return {
        "episode_recall": s["detected"] / max(s["episodes"], 1),
        "alert_precision": s["alerts_in_ep"] / max(s["alerts"], 1),
        "false_alerts_per_100_steady": 100 * s["false_alerts"] / max(s["steady"], 1),
        "alerts": float(s["alerts"]),
    }


def bootstrap_ci(stats: pd.DataFrame, n: int = 1000, seed: int = 7) -> dict[str, tuple[float, float]]:
    rng = np.random.default_rng(seed)
    arr = stats[["detected", "episodes", "alerts_in_ep", "alerts", "false_alerts", "steady"]].to_numpy()
    out = {"episode_recall": [], "alert_precision": [], "false_alerts_per_100_steady": []}
    for _ in range(n):
        s = arr[rng.integers(0, len(arr), len(arr))].sum(axis=0)
        out["episode_recall"].append(s[0] / max(s[1], 1))
        out["alert_precision"].append(s[2] / max(s[3], 1))
        out["false_alerts_per_100_steady"].append(100 * s[4] / max(s[5], 1))
    return {k: (float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))) for k, v in out.items()}
