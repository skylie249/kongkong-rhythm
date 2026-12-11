// ===== 박자 분석: 음악에서 '쿵' 하는 순간과 박자를 찾아 노트를 만들어요 =====
// 모든 계산은 이 기기 안에서만 해요. 음악 파일은 어디로도 보내지 않아요.
const AN={SR:11025,N:1024,HOP:256};
const _tw={};
function fftInit(n){if(_tw[n])return _tw[n];const c=new Float32Array(n/2),s=new Float32Array(n/2);for(let i=0;i<n/2;i++){c[i]=Math.cos(-2*Math.PI*i/n);s[i]=Math.sin(-2*Math.PI*i/n)}const rev=new Uint32Array(n);for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;rev[i]=j}return _tw[n]={c,s,rev}}
function fft(re,im){
 const n=re.length,{c,s,rev}=fftInit(n);
 for(let i=1;i<n;i++){const j=rev[i];if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
 for(let len=2;len<=n;len<<=1){const h=len>>1,st=n/len;
  for(let i=0;i<n;i+=len)for(let k=0;k<h;k++){const a=i+k,b=a+h,wr=c[k*st],wi=s[k*st],tr=re[b]*wr-im[b]*wi,ti=re[b]*wi+im[b]*wr;re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti}}
}
const yieldUI=()=>new Promise(r=>setTimeout(r,0));
// AudioBuffer(또는 {sampleRate, channels:[Float32Array]})를 한 줄 소리(11025Hz)로 줄여요
function toMono(buf){
 const sr=buf.sampleRate,nc=buf.numberOfChannels,len=buf.length,chs=[];
 for(let i=0;i<nc;i++)chs.push(buf.getChannelData(i));
 const ratio=sr/AN.SR,out=new Float32Array(Math.floor(len/ratio));
 for(let i=0;i<out.length;i++){
  const a=Math.floor(i*ratio),b=Math.max(a+1,Math.floor((i+1)*ratio));let sum=0;
  for(let j=a;j<b&&j<len;j++)for(let k=0;k<nc;k++)sum+=chs[k][j];
  out[i]=sum/((b-a)*nc);
 }
 return out;
}
async function onsetEnvelope(x,prog){
 const {N,HOP,SR}=AN,nf=Math.max(1,Math.floor((x.length-N)/HOP)+1),half=N/2;
 const win=new Float32Array(N);for(let i=0;i<N;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/N);
 const re=new Float32Array(N),im=new Float32Array(N);
 let prev=new Float32Array(half),cur=new Float32Array(half);
 const odf=new Float32Array(nf),low=new Float32Array(nf),high=new Float32Array(nf),rms=new Float32Array(nf);
 const bLow=Math.round(250*N/SR),bHigh=Math.round(2500*N/SR);
 for(let f=0;f<nf;f++){
  const o=f*HOP;let e=0;
  for(let i=0;i<N;i++){const v=x[o+i]||0;re[i]=v*win[i];im[i]=0;e+=v*v}
  rms[f]=Math.sqrt(e/N);
  fft(re,im);
  let fl=0,fh=0,ft=0;
  for(let k=1;k<half;k++){const m=Math.log(1+100*Math.hypot(re[k],im[k]));cur[k]=m;const d=m-prev[k];if(d>0){ft+=d;if(k<bLow)fl+=d;else if(k>bHigh)fh+=d}}
  odf[f]=ft;low[f]=fl;high[f]=fh;const t=prev;prev=cur;cur=t;
  if(f%1500===0){prog&&prog(f/nf);await yieldUI()}
 }
 return {fps:SR/HOP,odf,low,high,rms,nf};
}
// 평균을 빼고 0보다 작은 건 버려서 '튀는 순간'만 남겨요
function normOdf(odf,fps){
 const n=odf.length,w=Math.round(fps*.25),out=new Float32Array(n);
 const pre=new Float64Array(n+1);for(let i=0;i<n;i++)pre[i+1]=pre[i]+odf[i];
 for(let i=0;i<n;i++){const a=Math.max(0,i-w),b=Math.min(n,i+w+1),m=(pre[b]-pre[a])/(b-a);out[i]=Math.max(0,odf[i]-m)}
 let s=0;for(let i=0;i<n;i++)s+=out[i]*out[i];const sd=Math.sqrt(s/n)||1;
 for(let i=0;i<n;i++)out[i]/=sd;
 return out;
}
// 빠르기(BPM) 찾기: 같은 간격으로 반복되는 튐을 찾아요
function estimateTempo(o,fps){
 const n=o.length,lo=Math.floor(60*fps/200),hi=Math.ceil(60*fps/60),ac=new Float32Array(hi+2);
 const m=Math.min(n,Math.round(fps*120)),st=Math.max(0,Math.floor((n-m)/2));
 for(let L=lo;L<=hi+1;L++){let s=0;for(let i=st;i<st+m-L;i++)s+=o[i]*o[i+L];ac[L]=s/(m-L)}
 let best=0,bl=lo;
 for(let L=lo;L<=hi;L++){
  const bpm=60*fps/L,w=Math.exp(-.5*Math.pow(Math.log2(bpm/118)/.9,2));
  const sc=(ac[L]+.5*(ac[2*L]||0)+.25*(L%2?(ac[(L-1)/2]+ac[(L+1)/2])/2:ac[L/2]))*w;
  if(sc>best){best=sc;bl=L}
 }
 // 소수점까지 다듬기
 const a=ac[bl-1]||0,b=ac[bl],c=ac[bl+1]||0,d=(a-2*b+c)?.5*(a-c)/(a-2*b+c):0;
 return bl+Math.max(-.5,Math.min(.5,d));
}
// 박자 위치 따라가기 (빠르기가 조금씩 흔들려도 따라가요)
function trackBeats(o,P){
 const n=o.length,score=new Float32Array(n),back=new Int32Array(n).fill(-1),alpha=100;
 const lo=Math.max(1,Math.round(P*.5)),hi=Math.round(P*2);
 for(let t=0;t<n;t++){
  let best=-1e9,bi=-1;
  for(let p=t-hi;p<=t-lo;p++){if(p<0)continue;const r=Math.log((t-p)/P),v=score[p]-alpha*r*r;if(v>best){best=v;bi=p}}
  score[t]=o[t]+(bi>=0&&best>0?best:0);back[t]=bi>=0&&best>0?bi:-1;
 }
 let end=n-1,bs=-1e9;for(let t=Math.max(0,n-Math.round(P*2));t<n;t++)if(score[t]>bs){bs=score[t];end=t}
 const beats=[];for(let t=end;t>=0;t=back[t])beats.push(t);beats.reverse();
 // 앞뒤 빈 곳도 박자로 채워요
 if(beats.length){let f=beats[0];while(f-P>0){f-=P;beats.unshift(Math.round(f))}let l=beats[beats.length-1];while(l+P<n-1){l+=P;beats.push(Math.round(l))}}
 return beats;
}
async function analyzeBuffer(buf,prog){
 const x=toMono(buf);prog&&prog(.05);await yieldUI();
 const env=await onsetEnvelope(x,p=>prog&&prog(.05+p*.8));
 const o=normOdf(env.odf,env.fps);prog&&prog(.88);await yieldUI();
 const P=estimateTempo(o,env.fps);prog&&prog(.92);await yieldUI();
 const beats=trackBeats(o,P);prog&&prog(1);
 // 시끄러운 정도(조용한 부분엔 노트를 덜 놓아요)
 const sm=new Float32Array(env.nf),w=Math.round(env.fps*.5);let acc=0;const pre=new Float64Array(env.nf+1);
 for(let i=0;i<env.nf;i++)pre[i+1]=pre[i]+env.rms[i];
 for(let i=0;i<env.nf;i++){const a=Math.max(0,i-w),b=Math.min(env.nf,i+w+1);sm[i]=(pre[b]-pre[a])/(b-a)}
 const sorted=Array.from(sm).sort((a,b)=>a-b),loud=sorted[Math.floor(sorted.length*.9)]||1;
 return {lag:AN.N*.68/AN.SR,fps:env.fps,o,low:env.low,high:env.high,loud:sm.map(v=>v/loud),beats,bpm:60*env.fps/P,dur:buf.duration};
}
// 난이도: 0 쉬움(2줄), 1 보통(3줄), 2 어려움(4줄)
const DIFF=[{n:'쉬움',lanes:2,sub:1,per:.55,gap:.42,chord:0},{n:'보통',lanes:3,sub:2,per:.95,gap:.24,chord:.03},{n:'어려움',lanes:4,sub:4,per:1.55,gap:.13,chord:.07}];
function makeNotes(A,di){
 const D=DIFF[di],{fps,o,beats,loud,low,high}=A,grid=[];
 const peak=f=>{let m=0,a=Math.max(0,Math.round(f)-2),b=Math.min(o.length-1,Math.round(f)+2);for(let i=a;i<=b;i++)if(o[i]>m)m=o[i];return m};
 for(let i=0;i<beats.length-1;i++){
  const a=beats[i],b=beats[i+1];
  for(let k=0;k<D.sub;k++){
   const f=a+(b-a)*k/D.sub,lv=loud[Math.min(loud.length-1,Math.round(f))]||0;
   if(lv<.12)continue;
   const w=k===0?(i%2===0?1.25:1.12):(D.sub===4&&k%2===1?.78:.92);
   grid.push({f,t:f/fps+A.lag,s:peak(f)*w*(.55+.45*Math.min(1,lv)),beat:k===0})
  }
 }
 const ss=grid.map(g=>g.s).sort((a,b)=>a-b),med=ss[Math.floor(ss.length*.5)]||0;
 const musicBeats=grid.filter(g=>g.beat).length,target=Math.round(musicBeats*D.per);
 const order=grid.filter(g=>g.s>med*.35&&g.t>1.2&&g.t<A.dur-.6).sort((a,b)=>b.s-a.s),chosen=[];
 const ok=t=>{let lo=0,hi=chosen.length;while(lo<hi){const m=(lo+hi)>>1;if(chosen[m].t<t)lo=m+1;else hi=m}
  return !(lo<chosen.length&&chosen[lo].t-t<D.gap-1e-6)&&!(lo>0&&t-chosen[lo-1].t<D.gap-1e-6)?lo:-1};
 for(const g of order){if(chosen.length>=target)break;const i=ok(g.t);if(i>=0)chosen.splice(i,0,g)}
 // 줄 고르기: 낮은 소리는 왼쪽, 높은 소리는 오른쪽
 const L=D.lanes,br=chosen.map(g=>{const f=Math.round(g.f);let l=0,h=0;for(let i=Math.max(0,f-1);i<=Math.min(low.length-1,f+2);i++){l+=low[i];h+=high[i]}return (h-l)/(h+l+1e-6)});
 const rank=br.map((v,i)=>i).sort((a,b)=>br[a]-br[b]),lane=new Array(br.length);
 rank.forEach((ix,r)=>lane[ix]=Math.min(L-1,Math.floor(r/br.length*L)));
 const notes=[];let run=0,rnd=12345;const R=()=>(rnd=(rnd*1103515245+12345)&0x7fffffff)/0x7fffffff;
 for(let i=0;i<chosen.length;i++){
  let l=lane[i];const p=notes[notes.length-1];
  if(p&&l===p.lane){run++;if(run>=(L===2?3:2)||chosen[i].t-p.t<.2){l=(l+1+Math.floor(R()*(L-1)))%L;run=0}}else run=0;
  notes.push({t:chosen[i].t,lane:l,s:chosen[i].s})
 }
 // 강한 박자에는 두 줄 동시 노트
 if(D.chord){const thr=ss[Math.floor(ss.length*(1-D.chord*1.5))]||1e9;
  for(let i=0;i<notes.length;i++){const n=notes[i];if(n.s<thr)continue;const pv=notes[i-1],nx=notes[i+1];
   if((pv&&n.t-pv.t<.3)||(nx&&nx.t-n.t<.3))continue;
   let l2=(n.lane+1+Math.floor(R()*(L-1)))%L;notes.splice(i+1,0,{t:n.t,lane:l2,s:n.s,pair:1});n.pair=1;i++}}
 return notes.map(n=>({t:n.t,lane:n.lane,pair:!!n.pair}));
}
