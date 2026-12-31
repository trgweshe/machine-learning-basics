import torch,numpy as np,base64,json,sys
d=torch.load(sys.argv[1]);sd={k:v.double() for k,v in d['sd'].items()};C,B=d['C'],d['B'];W=[];S=[];Bi=[]
def add(w,n):
    g=sd[n+'.weight'];m=sd[n+'.running_mean'];v=sd[n+'.running_var'];s=g/torch.sqrt(v+1e-5)
    w=(sd[w]*s[:,None,None,None]).numpy();b=(sd[n+'.bias']-m*s).numpy()      # fold batch norm
    sc=np.maximum(np.abs(w).max(axis=(1,2,3)),1e-9)/127;q=np.clip(np.round(w/sc[:,None,None,None]),-127,127).astype(np.int8)
    W.append(q.transpose(2,3,1,0).tobytes());S.append(sc);Bi.append(b)         # ky,kx,in,out
add('i.weight','n')
for i in range(B): add(f'bl.{i}.a.weight',f'bl.{i}.n1');add(f'bl.{i}.b.weight',f'bl.{i}.n2')
Bi+= [sd['o.weight'].numpy().ravel(),sd['o.bias'].numpy().ravel(),sd['pos'].numpy()]
e=lambda b:base64.b64encode(b).decode();f=lambda a:e(np.concatenate(a).astype(np.float32).tobytes())
o={'C':C,'B':B,'data':e(b''.join(W)),'scale':f(S),'bias':f(Bi)}
open(sys.argv[2],'w').write('/* Weights of the 19x19 move-prediction network, trained for this app. See tools/net/README.md. */\nconst NET = '+json.dumps(o)+';\nif (typeof module !== "undefined") module.exports = NET;\n');print('bytes',sum(map(len,W)))
