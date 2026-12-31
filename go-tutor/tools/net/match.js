// node match.js engine.js games ms gnugoLevel seed [handicap stones for my engine]
const {spawn}=require('child_process');const [,,eng,N,ms,lvl,seed,hc='0']=process.argv;const E=require(eng);E.seedRandom(+seed);if(process.env.NET&&E.loadNet){E.loadNet(require(process.env.NET));Object.assign(E.NS,JSON.parse(process.env.NS||'{}'))}
const L=E.LETTERS;
function gtp(sd){const p=spawn(process.env.GNUGO||'gnugo',['--mode','gtp','--level',lvl,'--chinese-rules','--komi','7.5','--seed',String(sd)]);let b='';const q=[];p.stdout.on('data',d=>{b+=d;let i;while((i=b.indexOf('\n\n'))>=0){const r=b.slice(0,i).replace(/^[=?]\d*\s*/,'').trim();b=b.slice(i+2);q.shift()(r)}});return {s:c=>new Promise(r=>{q.push(r);p.stdin.write(c+'\n')}),k:()=>p.kill()}}
(async()=>{let w=0,res=[];for(let g=0;g<+N;g++){const G=gtp(+seed*100+g);await G.s('boardsize 19');await G.s('clear_board');const h=+hc;await G.s('komi '+(h?0.5:7.5));
 const me=h?1:1+(g+ +seed)%2,b=new E.Board(19);let c=1,last=0,l2=0,ps=0,n=0,t=0,po=0,k=0;const stars=['Q16','D4','Q4','D16','D10','Q10','K4','K16','K10'];
 for(let i=0;i<h;i++){b.play(b.at(stars[i]),1);await G.s('play B '+stars[i])}if(h)c=2;const hist=new Set();
 while(ps<2&&n<420){let m;if(c===me){const T=Date.now();const r=E.genmove(b,c,{ms:+ms,komi:h?0.5:7.5,last,last2:l2,moveNo:n,oppPassed:ps>0,banned:hist.size&&b.koBan?b.koBan:undefined});t+=Date.now()-T;po+=r.playouts;k++;m=r.move?b.name(r.move):'pass';if(m!=='pass'&&!b.play(r.move,c))throw Error('illegal '+m);await G.s(`play ${c===1?'B':'W'} ${m}`)}
  else{m=(await G.s(`genmove ${c===1?'B':'W'}`));if(m.toLowerCase()==='resign')break;m=m.toUpperCase()==='PASS'?'pass':m;if(m!=='pass'&&!b.play(b.at(m),c))throw Error('gg '+m)}
  l2=last;if(m==='pass'){b.pass();ps++;last=0}else{ps=0;last=b.at(m)}c=3-c;n++}
 const s=await G.s('final_score');const v=(s[0]==='B'?1:-1)*parseFloat(s.slice(2)||0)*(me===1?1:-1);w+=v>0;res.push(Math.round(v));console.log(`${eng.split('/').pop()} L${lvl} me=${me===1?'B':'W'} margin ${v} moves ${n} ms/mv ${(t/k).toFixed(0)} playouts ${(po/k).toFixed(0)}`);G.k()}
 console.log('WON',w,'of',N,'mean margin',(res.reduce((a,b)=>a+b,0)/N).toFixed(0))})();
