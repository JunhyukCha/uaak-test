# ONNX for the browser: inputs x (1,34,26) and m (1,34) like the fingerprint model; output "e" = 5 probabilities (우 이 팍 벧 none)
import torch, sys, numpy as np, onnxruntime as ort
sys.path.insert(0, "/home/claude/eval/cls"); import cls5 as M
net = M.Cls(); net.load_state_dict(torch.load(sys.argv[1])); net.eval()
class W(torch.nn.Module):
    def __init__(s, n): super().__init__(); s.n = n
    def forward(s, x, m): return torch.softmax(s.n(x, m), 1)
w = W(net); x = torch.randn(1, 34, 26); m = torch.ones(1, 34); m[0, 20:] = 0
torch.onnx.export(w, (x, m), sys.argv[2], input_names=["x", "m"], output_names=["e"], opset_version=17, dynamo=False)
w.eval(); s = ort.InferenceSession(sys.argv[2]); a = s.run(None, {"x": x.numpy(), "m": m.numpy()})[0]
print("max diff", np.abs(a - w(x, m).detach().numpy()).max(), a)
