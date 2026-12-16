"""Learned baselines. None of these run in the app; they exist only to benchmark the rules."""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

SEED = 20261218



def window_matrix(df: pd.DataFrame, cols: list[str], w: int = 8) -> np.ndarray:
    """Features of the last w trades in the session (current first), zero-padded, plus a mask."""
    base = df[cols].to_numpy(dtype=float)
    keys = (df["trader_id"] + ":" + df["session_idx"].astype(str)).to_numpy()
    n, f = base.shape
    out = np.zeros((n, w, f + 1))
    for lag in range(w):
        shifted = np.roll(base, lag, axis=0)
        same = np.roll(keys, lag) == keys
        same[:lag] = False
        if lag == 0:
            same[:] = True
        out[:, lag, :f] = np.where(same[:, None], shifted, 0.0)
        out[:, lag, f] = same
    return out.reshape(n, -1)


def fit_mlp(X: np.ndarray, y: np.ndarray):
    m = make_pipeline(
        StandardScaler(),
        MLPClassifier(
            hidden_layer_sizes=(64, 32), alpha=1e-3, early_stopping=True,
            validation_fraction=0.15, max_iter=300, random_state=SEED,
        ),
    )
    return m.fit(X, y)


class GaussianHMM2:
    """Two-state diagonal-Gaussian HMM, Baum-Welch in numpy. Unsupervised: never sees labels."""

    def __init__(self, n_iter: int = 40, seed: int = SEED):
        self.n_iter = n_iter
        self.rng = np.random.default_rng(seed)

    def _emis(self, X: np.ndarray) -> np.ndarray:
        var = self.var[None, :, :]
        d = X[:, None, :] - self.mu[None, :, :]
        logp = -0.5 * (np.log(2 * np.pi * var) + d * d / var).sum(axis=2)
        return np.exp(logp - logp.max(axis=1, keepdims=True)) + 1e-300

    def _forward(self, B: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        T = len(B)
        alpha = np.zeros((T, 2))
        c = np.zeros(T)
        a = self.pi * B[0]
        c[0] = a.sum()
        alpha[0] = a / c[0]
        for t in range(1, T):
            a = (alpha[t - 1] @ self.A) * B[t]
            c[t] = a.sum()
            alpha[t] = a / c[t]
        return alpha, c

    def fit(self, X: np.ndarray) -> "GaussianHMM2":
        q = np.quantile(X[:, 0], [0.8, 0.2])
        self.mu = np.stack([X[X[:, 0] >= q[0]].mean(0), X[X[:, 0] <= q[1]].mean(0)])
        self.var = np.tile(X.var(0) + 1e-3, (2, 1))
        self.A = np.array([[0.95, 0.05], [0.15, 0.85]])
        self.pi = np.array([0.9, 0.1])
        for _ in range(self.n_iter):
            B = self._emis(X)
            alpha, c = self._forward(B)
            T = len(X)
            beta = np.ones((T, 2))
            for t in range(T - 2, -1, -1):
                beta[t] = (self.A @ (B[t + 1] * beta[t + 1])) / c[t + 1]
            gamma = alpha * beta
            gamma /= gamma.sum(1, keepdims=True)
            xi = np.zeros((2, 2))
            for t in range(T - 1):
                m = alpha[t][:, None] * self.A * (B[t + 1] * beta[t + 1])[None, :]
                xi += m / m.sum()
            self.pi = gamma[0] + 1e-6
            self.pi /= self.pi.sum()
            self.A = xi / xi.sum(1, keepdims=True)
            w = gamma.sum(0)[:, None]
            self.mu = (gamma.T @ X) / w
            self.var = (gamma.T @ (X * X)) / w - self.mu**2 + 1e-3
        return self

    def filtered(self, X: np.ndarray) -> np.ndarray:
        """Causal posterior P(state | x_1..x_t) for each t."""
        alpha, _ = self._forward(self._emis(X))
        return alpha


HMM_COLS = ["log_gap_rel", "log_stake_ratio_prev", "log_stake_rel"]


def hmm_scores(df: pd.DataFrame) -> np.ndarray:
    """Per trader: fit on the unlabelled sequence, score with the causal forward filter.
    The episode-like state is the one with shorter gaps and higher stakes."""
    scores = np.zeros(len(df))
    for _, idx in df.groupby("trader_id", sort=False).indices.items():
        X = df.iloc[idx][HMM_COLS].to_numpy(dtype=float)
        model = GaussianHMM2().fit(X)
        agitation = -model.mu[:, 0] + model.mu[:, 1] + model.mu[:, 2]
        scores[idx] = model.filtered(X)[:, int(np.argmax(agitation))]
    return scores
