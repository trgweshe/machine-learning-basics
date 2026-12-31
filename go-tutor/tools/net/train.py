import torch,numpy as np,sys,time,json
import torch.nn as nn,torch.nn.functional as F
torch.manual_seed(0);NP=int(sys.argv[1]);mins=float(sys.argv[2]);C=int(sys.argv[3]);B=int(sys.argv[4]);out=sys.argv[5];files=sys.argv[6:]
torch.set_num_threads(4)
def load(f):
    r=NP*361+362*4;a=np.fromfile(f,np.uint8).reshape(-1,r);return a[:,:NP*361].reshape(-1,NP,19,19).copy(),a[:,NP*361:].copy().view(np.float32)
P=[load(f) for f in files]  # first file is teacher data: its last tenth (whole games at the end) is held out
x0,t0=P[0];h=len(x0)//10;vx=torch.tensor(x0[-h:]).float();vt=torch.tensor(t0[-h:,:361])
X=torch.tensor(np.concatenate([x0[:-h]]+[p[0] for p in P[1:]]));T=torch.tensor(np.concatenate([t0[:-h]]+[p[1] for p in P[1:]]))
print('train',len(X),'held out',h,flush=True)
class Blk(nn.Module):
    def __init__(s,c):
        super().__init__();s.a=nn.Conv2d(c,c,3,padding=1,bias=False);s.n1=nn.BatchNorm2d(c);s.b=nn.Conv2d(c,c,3,padding=1,bias=False);s.n2=nn.BatchNorm2d(c)
    def forward(s,x): return F.relu(x+s.n2(s.b(F.relu(s.n1(s.a(x))))))
class Net(nn.Module):
    def __init__(s):
        super().__init__();s.i=nn.Conv2d(NP,C,5,padding=2,bias=False);s.n=nn.BatchNorm2d(C);s.bl=nn.ModuleList([Blk(C) for _ in range(B)]);s.o=nn.Conv2d(C,1,1);s.pos=nn.Parameter(torch.zeros(55))
        m=torch.zeros(19,19,dtype=torch.long);k={}
        for y in range(19):
            for x in range(19):
                a,b=min(y,18-y),min(x,18-x);q=(min(a,b),max(a,b));m[y,x]=k.setdefault(q,len(k))
        s.register_buffer('m',m)
    def forward(s,x):
        x=F.relu(s.n(s.i(x)))
        for b in s.bl:x=b(x)
        return (s.o(x)[:,0]+s.pos[s.m]).flatten(1)
net=Net();print('params',sum(p.numel() for p in net.parameters()),flush=True)
opt=torch.optim.AdamW(net.parameters(),1e-3,weight_decay=2e-3);t1=time.time();bs=128;it=0;emp=0;ema={k:v.clone() for k,v in net.state_dict().items()}
def ev():
    sd={k:v.clone() for k,v in net.state_dict().items()};net.load_state_dict(ema);net.eval()
    with torch.no_grad():
        o=torch.cat([net(vx[i:i+256]) for i in range(0,len(vx),256)]);o=o.masked_fill(vx[:,0].flatten(1)+vx[:,1].flatten(1)>0,-1e9)
        ce=-(vt*F.log_softmax(o,1).clamp(min=-30)).sum(1).mean().item();a=vt.argmax(1);t=o.topk(10,1).indices
        r=[(t[:,:k]==a[:,None]).any(1).float().mean().item() for k in(1,3,10)]
    net.train();net.load_state_dict(sd);return round(ce,3),[round(q,3) for q in r]
last=0
while time.time()-t1<mins*60:
    f=(time.time()-t1)/(mins*60);lr=2e-3*min(1,it/200)*(0.5*(1+np.cos(np.pi*f))+.01)
    for g in opt.param_groups:g['lr']=lr
    i=torch.randint(0,len(X),(bs,));x=X[i].float();t=T[i];w=t[:,361];t=t[:,:361].reshape(-1,19,19);k=it%8
    if k&1:x=x.flip(2);t=t.flip(1)
    if k&2:x=x.flip(3);t=t.flip(2)
    if k&4:x=x.transpose(2,3);t=t.transpose(1,2)
    o=net(x).masked_fill(x[:,0].flatten(1)+x[:,1].flatten(1)>0,-1e4);l=(-(t.flatten(1)*F.log_softmax(o,1)).sum(1)*w).sum()/w.sum()
    opt.zero_grad();l.backward();opt.step();it+=1
    with torch.no_grad():
        for n,v in net.state_dict().items():
            if v.dtype.is_floating_point:ema[n].lerp_(v,0.005 if it>400 else .05)
            else:ema[n]=v.clone()
    if time.time()-last>60:last=time.time();print(it,round(l.item(),3),ev(),round(it/(time.time()-t1),1),'it/s',flush=True)
print('FINAL',ev(),flush=True);net.load_state_dict(ema);torch.save({'sd':net.state_dict(),'NP':NP,'C':C,'B':B},out)
