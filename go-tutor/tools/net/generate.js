// node gen.js seconds outfile : KataGo policy self-play with injected weaker moves; each line = {m:moves, i:index->{p:top policy, s:score}}
const {spawn}=require('child_process'),fs=require('fs'),E=require('../../js/engine.js');
const K=process.env.KATAGO_DIR,end=Date.now()+ +process.argv[2]*1000,out=fs.createWriteStream(process.argv[3],{flags:'a'});
const k=spawn(K+'/katago',['analysis','-config',K+'/gen.cfg','-model',process.env.KATAGO_MODEL]);
const L='ABCDEFGHJKLMNOPQRST',G=new Map();let id=0,n=0,t0=0;
const send=g=>k.stdin.write(JSON.stringify({id:String(g.id),moves:g.m,rules:'chinese',komi:7.5,boardXSize:19,boardYSize:19,maxVisits:1,includePolicy:true})+'\n');
const fresh=()=>{const g={id:++id,m:[],r:[],b:new E.Board(19),weak:Math.random()<.6?Math.random()*.15:0,T:.6+Math.random()*.6,max:120+Math.random()*150};G.set(g.id,g);send(g)};
const flush=g=>{if(g.r.length)out.write(JSON.stringify({m:g.m.map(x=>x[1]).join(' '),r:g.r})+'\n')};
k.stderr.on('data',()=>{});let buf='';
k.stdout.on('data',d=>{buf+=d;let j;while((j=buf.indexOf('\n'))>=0){const l=buf.slice(0,j);buf=buf.slice(j+1);if(l[0]!=='{')continue;const r=JSON.parse(l);if(r.error){console.log(r.error);G.delete(+r.id);fresh();continue}
 if(!t0)t0=Date.now();n++;const g=G.get(+r.id),c=g.m.length%2+1;const P=r.policy.map((v,i)=>[v,i]).filter(x=>x[0]>.002).sort((a,b)=>b[0]-a[0]);
 g.r.push([P.slice(0,20).map(([v,i])=>[i,+v.toFixed(3)]),+r.rootInfo.scoreLead.toFixed(1)]);
 if(Date.now()>end){G.forEach(flush);console.log('positions',n,'rate',(n/((Date.now()-t0)/1000)).toFixed(1));out.end(()=>{k.kill();process.exit()});return}
 let mv='pass';if(Math.random()<g.weak){const e=g.b.points.filter(p=>g.b.legal(p,c));const last=g.m.length?g.b.at(g.m.at(-1)[1]):0;const near=e.filter(p=>last&&Math.abs(p%21-last%21)+Math.abs((p/21|0)-(last/21|0))<=4);const s=near.length&&Math.random()<.7?near:e;if(s.length)mv=g.b.name(s[Math.random()*s.length|0])}
 else{const T=g.m.length<30?1:g.T;let s=0;const w=P.map(([v])=>{const x=Math.pow(v,1/T);s+=x;return x});let x=Math.random()*s,q=0;while(q<w.length-1&&(x-=w[q])>0)q++;const i=P[q]?P[q][1]:361;mv=i===361?'pass':L[i%19]+(19-(i/19|0))}
 if(mv==='pass'||g.m.length>g.max||Math.abs(r.rootInfo.scoreLead)>60||!g.b.play(g.b.at(mv),c)){flush(g);G.delete(g.id);fresh();continue}
 g.m.push([c===1?'B':'W',mv]);send(g)}});
for(let i=0;i<4;i++)fresh();
