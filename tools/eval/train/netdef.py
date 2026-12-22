import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
MAXF = 34; NB = 26


def norm(seg):
    seg = (seg - seg.mean()) / 3.0
    out = np.zeros((MAXF, NB), np.float32); m = np.zeros(MAXF, np.float32)
    L = min(MAXF, len(seg)); out[:L] = seg[:L]; m[:L] = 1
    return out, m


class Net(nn.Module):
    def __init__(s, emb=128):
        super().__init__()
        c = lambda i, o: nn.Sequential(nn.Conv2d(i, o, 3, padding=1), nn.BatchNorm2d(o), nn.ReLU())
        s.c1 = c(1, 32); s.c2 = c(32, 32); s.c3 = c(32, 64); s.c4 = c(64, 96)
        s.t = nn.Sequential(nn.Conv1d(96 * 6, 160, 3, padding=1), nn.BatchNorm1d(160), nn.ReLU())
        s.fc = nn.Linear(320, emb)
    def forward(s, x, m):                      # x (B, T, NB), m (B, T)
        h = x[:, None]
        h = s.c2(s.c1(h)); h = F.max_pool2d(h, (1, 2))
        h = s.c3(h); h = F.max_pool2d(h, (1, 2))
        h = s.c4(h)                            # (B, 96, T, 6)
        B, C, T, Fq = h.shape
        h = h.permute(0, 1, 3, 2).reshape(B, C * Fq, T)
        h = s.t(h)                             # (B, 160, T)
        mm = m[:, None]
        mean = (h * mm).sum(2) / mm.sum(2).clamp(min=1)
        mx = (h + (mm - 1) * 1e4).max(2).values
        e = s.fc(torch.cat([mean, mx], 1))
        return F.normalize(e, dim=1)


