# Trained fingerprint network -> ONNX for the browser (inputs x [1,34,26], m [1,34]; output e [1,128])
import torch, sys, importlib.util, numpy as np, onnxruntime as ort
spec = importlib.util.spec_from_file_location("nd", "/home/claude/eval/train/netdef.py"); nd = importlib.util.module_from_spec(spec); spec.loader.exec_module(nd)
src, dst = sys.argv[1], sys.argv[2]
net = nd.Net(); net.load_state_dict(torch.load(src)); net.eval()
x = torch.randn(1, 34, 26); m = torch.ones(1, 34); m[0, 20:] = 0
torch.onnx.export(net, (x, m), dst, input_names=["x", "m"], output_names=["e"], opset_version=17, dynamo=False)
s = ort.InferenceSession(dst)
a = s.run(None, {"x": x.numpy(), "m": m.numpy()})[0]; b = net(x, m).detach().numpy()
print("max diff torch vs onnx", float(np.abs(a - b).max()))
