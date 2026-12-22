# Feature front end + matching used by the experiments (mirrors what will run in the browser)
import numpy as np, numba
from scipy.fft import dct
SR = 16000; HOP = 160; WIN = 400; NFFT = 512; NMEL = 26


def _fb():
    mel = lambda f: 2595 * np.log10(1 + f / 700)
    imel = lambda m: 700 * (10 ** (m / 2595) - 1)
    pts = imel(np.linspace(mel(80), mel(7600), NMEL + 2))
    bins = np.floor((NFFT + 1) * pts / SR).astype(int)
    fb = np.zeros((NMEL, NFFT // 2 + 1))
    for m in range(1, NMEL + 1):
        a, b, c = bins[m - 1], bins[m], bins[m + 1]
        fb[m - 1, a:b] = (np.arange(a, b) - a) / max(1, b - a)
        fb[m - 1, b:c] = (c - np.arange(b, c)) / max(1, c - b)
    return fb
FB = _fb(); W = np.hanning(WIN)


def melpow(x):
    """mel band power per 10 ms frame; frame k is centred near k*10ms + 12.5ms"""
    n = (len(x) - WIN) // HOP + 1
    if n <= 0: return np.zeros((0, NMEL))
    idx = np.arange(WIN)[None] + HOP * np.arange(n)[:, None]
    P = np.abs(np.fft.rfft(x[idx] * W, NFFT)) ** 2
    return P @ FB.T


def cep(mp, noise=None, alpha=2.0, beta=0.05):
    """MFCC 1..12; with noise (per-band power) the room sound is taken away first"""
    if noise is not None:
        mp = np.maximum(mp - alpha * noise, beta * noise)
    return dct(np.log(mp + 1e-10), type=2, axis=1, norm="ortho")[:, 1:13]


@numba.njit(cache=True)
def dtw(a, b, band):
    n, m = a.shape[0], b.shape[0]
    D = np.full((n + 1, m + 1), np.inf); L = np.zeros((n + 1, m + 1))
    D[0, 0] = 0.0
    for i in range(1, n + 1):
        lo = max(1, i - band); hi = min(m, i + band)
        for j in range(lo, hi + 1):
            c = 0.0
            for k in range(a.shape[1]):
                d = a[i - 1, k] - b[j - 1, k]; c += d * d
            c = np.sqrt(c)
            best = D[i - 1, j - 1]; l = L[i - 1, j - 1]
            if D[i - 1, j] < best: best = D[i - 1, j]; l = L[i - 1, j]
            if D[i, j - 1] < best: best = D[i, j - 1]; l = L[i, j - 1]
            D[i, j] = best + c; L[i, j] = l + 1
    return D[n, m] / L[n, m]


@numba.njit(cache=True)
def dtw_free(t, q, band, rmin):
    """template t (rows) vs query q (cols): the template may start anywhere in the query's first part
    (open begin) and the match must end at the query's last frame; the template may end early (open end, >= rmin rows)"""
    n, m = t.shape[0], q.shape[0]
    D = np.full((n + 1, m + 1), np.inf); L = np.zeros((n + 1, m + 1))
    for j in range(0, m + 1):
        D[0, j] = 0.0
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            c = 0.0
            for k in range(t.shape[1]):
                d = t[i - 1, k] - q[j - 1, k]; c += d * d
            c = np.sqrt(c)
            best = D[i - 1, j - 1]; l = L[i - 1, j - 1]
            if D[i - 1, j] < best: best = D[i - 1, j]; l = L[i - 1, j]
            if D[i, j - 1] < best: best = D[i, j - 1]; l = L[i, j - 1]
            D[i, j] = best + c; L[i, j] = l + 1
    out = np.inf
    for i in range(rmin, n + 1):
        v = D[i, m] / L[i, m]
        if v < out: out = v
    return out
