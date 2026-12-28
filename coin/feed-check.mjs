/* A one-off check that the public price feed answers. Reads one newly launched coin, names nobody, and changes nothing. */
const LAG=()=>{},COIN_={mint:''},sayLive=LAG,minute=LAG;

const GT=globalThis.__feed||'https://api.geckoterminal.com/api/v2',LAGS=75;
const L_1={cs:new Map(),pools:null,key:'',name:'',sym:'',from:0,first:null,last:null,next:0,newest:0,asked:0,looked:0,built:0,wait:0,sup:0,replay:0,busy:false,ok:false,fails:0,evk:'',base:null,acts:{},ai:0,minds:0};
const mintOk=s=>/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s||'');
async function ask_(path){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);
  try{const r=await fetch(GT+path,{headers:{accept:'application/json'},signal:c.signal});if(r.status===429)throw new Error('busy');if(r.status===404)throw new Error('missing');if(!r.ok)throw new Error('down');return await r.json()}finally{clearTimeout(t)}
}
/* where the coin trades. On pump.fun it starts on the curve and moves to PumpSwap, so those two are read as one long story. */
const minuteOf=t=>Math.floor(t/60)*60,bornAt=p=>minuteOf(Date.parse(p.attributes.pool_created_at)/1e3||0),dexOf=p=>String(p.relationships.dex?.data?.id||'');
async function findPools(){
  const j=await ask_(`/networks/solana/tokens/${COIN_.mint}/pools`),all=(j&&Array.isArray(j.data)?j.data:[]).filter(p=>p&&mintOk(p.attributes?.address)&&p.relationships?.base_token?.data?.id==='solana_'+COIN_.mint);if(!all.length)throw new Error('missing');
  const vol=p=>+p.attributes.volume_usd?.h24||0,top=q=>q.sort((a,b)=>vol(b)-vol(a))[0],curve=top(all.filter(p=>dexOf(p)==='pump-fun')),swap=top(all.filter(p=>/^pump-?swap/.test(dexOf(p)))),best=top([...all]);
  const use=COIN_.pool?[all.find(p=>p.attributes.address===COIN_.pool)||best]:swap&&vol(swap)>=vol(best)*.2?[curve,swap].filter(Boolean):curve&&vol(curve)>=vol(best)*.2?[curve]:[best];
  const q=use[use.length-1],key=use.map(p=>p.attributes.address).join(),fresh_=key!==L_1.key;L_1.key=key;
  L_1.pools=use.map((p,i)=>({a:p.attributes.address,from:i?bornAt(p):0,to:use[i+1]?bornAt(use[i+1]):Infinity}));
  L_1.sym=(COIN_.sym||String(q.attributes.name||'').split('/')[0].trim()||'The coin').slice(0,24);L_1.name=COIN_.name||L_1.sym;{const f=+q.attributes.fdv_usd,e=+q.attributes.base_token_price_usd;if(f>0&&e>0)L_1.sup=f/e}L_1.looked=Date.now();return fresh_;
}
/* a thousand minutes from one pool. Says whether it changed a minute they have already lived through. */
async function candles(P,before){
  const j=await ask_(`/networks/solana/pools/${P.a}/ohlcv/minute?aggregate=1&limit=1000&currency=usd&token=base&include_empty_intervals=true${before?'&before_timestamp='+before:''}`),l=j&&j.data&&j.data.attributes&&j.data.attributes.ohlcv_list;if(!Array.isArray(l))throw new Error('down');
  let old=Infinity,n=0,changed=false;for(const q of l){const t=+q[0],p=+q[4],v=+q[5]>0?1:0;if(!(t>0)||!(p>0)||t%60)continue;n++;if(t<old)old=t;if(t<P.from||t>=P.to)continue;const c=L_1.cs.get(t);if(L_1.from&&t>=(L_1.base?L_1.base.next:L_1.from)&&t<L_1.next&&(!c||c[0]!==p||c[1]!==v))changed=true;L_1.cs.set(t,[p,v]);if(t>L_1.newest)L_1.newest=t}return{n,old,changed};
}
async function history_(t0){                                             // everything back to the start, a page at a time
  for(const P of L_1.pools){let r=await candles(P),k=0;while(r.n>=900&&r.old>Math.max(t0,P.from)&&k++<14){sayLive('Reading back to the start.');await new Promise(q=>setTimeout(q,2500));r=await candles(P,r.old)}}
}
/* a candle counts once a newer one exists, or once it is five minutes old. That way nobody plays a half-finished minute. */
const settledTo=()=>{const n=Date.now()/1e3;return Math.min(minuteOf(n-LAGS),Math.max(L_1.newest-60,minuteOf(n-300)))};
function feedOne(W_){const t=L_1.next,c=L_1.cs.get(t);if(c)L_1.last=c[0];if(L_1.last)minute(W_,L_1.last,c?c[1]:0,L_1.acts[W_.coin.m]);L_1.next=t+60;L_1.fedAt=performance.now()}

const B='https://api.geckoterminal.com/api/v2',H={accept:'application/json',origin:'https://underchart.online'},age=t=>Math.round((Date.now()-Date.parse(t))/1e3);
const r=await fetch(B+'/networks/solana/new_pools?page=1',{headers:H});console.log('LIST',r.status,'browsers allowed:',r.headers.get('access-control-allow-origin'),'| cache',r.headers.get('cache-control'),'| limit',[...r.headers].filter(([k])=>/ratelimit|retry/i.test(k)).join(' '));
const l=r.ok?(await r.json()).data:[],pump=l.filter(p=>p.relationships?.dex?.data?.id==='pump-fun');console.log('LIST new coins',l.length,'kinds',JSON.stringify(l.reduce((a,p)=>(a[p.relationships?.dex?.data?.id]=(a[p.relationships?.dex?.data?.id]||0)+1,a),{})),'youngest, in seconds',Math.min(...l.map(p=>age(p.attributes.pool_created_at))),'pump.fun ages',pump.map(p=>age(p.attributes.pool_created_at)).join(' '));
const pick=pump.sort((a,b)=>(+b.attributes.volume_usd?.h24||0)-(+a.attributes.volume_usd?.h24||0))[0];COIN_.mint=pick?pick.relationships.base_token.data.id.slice(7):'9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump';console.log('PICKED',pick?'a new pump.fun coin':'an established coin');
const look=async n=>{try{await findPools();const P=L_1.pools.at(-1),x=await candles(P);const ts=[...L_1.cs.keys()].sort((a,b)=>a-b),now=Date.now()/1e3;L_1.from=L_1.from||ts[0];console.log('READ',n,'places',L_1.pools.length,'minutes',x.n,'newest is',Math.round(now-L_1.newest),'s old | settled up to',Math.round(now-settledTo()),'s ago | holes',ts.length?(ts.at(-1)-ts[0])/60+1-ts.length:0,'| off the minute',ts.filter(t=>t%60).length,'| supply',Math.round(L_1.sup),'| born',Math.round(now-(L_1.pools[0].from||ts[0])),'| changed',x.changed);return ts}catch(e){console.log('READ',n,'failed:',e.message)}};
await look(1);await new Promise(q=>setTimeout(q,75000));const ts=await look(2);
const q=await fetch(`${B}/networks/solana/pools/${L_1.pools.at(-1).a}/ohlcv/minute?aggregate=1&limit=5&currency=usd&token=base&include_empty_intervals=true`,{headers:H});console.log('CANDLES',q.status,'browsers allowed:',q.headers.get('access-control-allow-origin'),'| cache',q.headers.get('cache-control'),q.headers.get('age'));
console.log('DATA',JSON.stringify((ts||[]).slice(-240).map(t=>[(t-ts[0])/60,...L_1.cs.get(t)])));
