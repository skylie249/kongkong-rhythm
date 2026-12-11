// ===== 들어 있는 노래 3곡: 이 게임을 위해 새로 만든 곡을 Web Audio로 직접 연주해서 만들어요 =====
// 한 칸 = 8분음표, 0 = 쉼, -1 = 앞 음 이어서
const DEMOS=[
 {id:'demo0',name:'콩콩 산책',who:'들어 있는 노래 · 느긋해요',bpm:96,form:'IAABBAAO',
  prog:[[60,64,67],[57,60,64],[53,57,60],[55,59,62]],drum:'walk',lead:'triangle',
  A:[72,-1,74,76,79,-1,76,-1,74,-1,72,69,72,-1,-1,0,69,-1,72,74,77,-1,76,74,79,-1,77,76,74,-1,-1,0],
  B:[76,76,79,-1,81,-1,79,76,77,-1,76,74,72,-1,0,0,72,74,76,-1,77,76,74,72,74,-1,71,-1,72,-1,-1,0]},
 {id:'demo1',name:'귀뚜라미 댄스',who:'들어 있는 노래 · 신나요',bpm:118,form:'IAABBAABBO',
  prog:[[65,69,72],[60,64,67],[62,65,69],[58,62,65]],drum:'dance',lead:'square',
  A:[77,0,72,77,81,0,79,77,76,0,72,76,79,0,0,0,74,77,81,0,79,77,74,0,77,0,76,74,72,0,0,0],
  B:[81,-1,79,77,79,-1,77,76,74,-1,76,77,79,-1,72,0,77,-1,81,-1,84,-1,81,79,77,79,81,-1,77,-1,-1,0]},
 {id:'demo2',name:'별빛 꼬리 흔들기',who:'들어 있는 노래 · 빨라요',bpm:136,form:'IAABBAABBAAO',
  prog:[[62,65,69],[58,62,65],[60,64,67],[57,61,64]],drum:'fast',lead:'square',
  A:[74,0,77,0,81,79,77,0,76,0,77,79,76,0,73,0,74,0,77,81,86,0,84,81,82,0,81,79,81,-1,-1,0],
  B:[86,84,81,0,84,82,79,0,82,81,77,0,79,77,76,0,74,76,77,79,81,0,77,0,76,0,73,0,74,-1,0,0]}
];
// 소리를 직접 계산해서 만들어요 (빠르게 만들어지도록 자바스크립트로 한 샘플씩)
async function renderDemo(D){
 const sr=32000,spb=60/D.bpm,bars=D.form.length*4,dur=bars*4*spb+1.5,n=Math.ceil(sr*dur);
 const Lc=new Float32Array(n),Rc=new Float32Array(n);
 const mf=m=>440*Math.pow(2,(m-69)/12),TAU=Math.PI*2;
 const wave={sine:p=>Math.sin(p),triangle:p=>{const x=(p/TAU)%1;return 4*Math.abs(x-.5)-1},
  square:p=>Math.sin(p)+Math.sin(3*p)/3+Math.sin(5*p)/5*.8,sawtooth:p=>Math.sin(p)-Math.sin(2*p)/2+Math.sin(3*p)/3-Math.sin(4*p)/4};
 function tone(t,m,d,type,v,pan){pan=pan||0;const f=mf(m)*TAU/sr,w=wave[type],a=Math.floor(t*sr),len=Math.floor((d+.15)*sr),gl=v*(1-pan)*.9,gr=v*(1+pan)*.9,att=.012*sr,rel=d*.92*sr;
  for(let i=0;i<len&&a+i<n;i++){let e=i<att?i/att:.55+.45*Math.exp(-(i-att)/(.08*sr));if(i>rel)e*=Math.exp(-(i-rel)/(.03*sr));const y=w(f*i)*e;Lc[a+i]+=y*gl;Rc[a+i]+=y*gr}}
 function kick(t,v){const a=Math.floor(t*sr),len=Math.floor(.32*sr);let ph=0;for(let i=0;i<len&&a+i<n;i++){const tt=i/sr,f=42+98*Math.exp(-tt/.045);ph+=TAU*f/sr;const y=Math.sin(ph)*v*Math.exp(-tt/.09);Lc[a+i]+=y;Rc[a+i]+=y}}
 let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/1073741823.5-1;
 function noise(t,v,dec,hp,lp){const a=Math.floor(t*sr),len=Math.floor(dec*4*sr);let p=0,l=0;
  for(let i=0;i<len&&a+i<n;i++){const x=rnd();const h=x-p;p=x;l+=(h-l)*lp;const y=(hp?h*(1-lp)+l*lp:l)*v*Math.exp(-i/(dec*sr));Lc[a+i]+=y*.9;Rc[a+i]+=y*1.1}}
 const snare=(t,v)=>{noise(t,v*1.4,.05,0,.35);tone(t,55,.06,'triangle',v*.5)},hat=(t,v)=>noise(t,v*1.2,.012,1,.05),clap=(t,v)=>{noise(t,v*1.3,.03,0,.25);noise(t+.012,v,.04,0,.25)};
 for(let blk=0;blk<D.form.length;blk++){
  const sec=D.form[blk],mel=sec==='A'?D.A:sec==='B'?D.B:null,full=sec!=='I'&&sec!=='O';
  for(let bar=0;bar<4;bar++){
   const b0=(blk*4+bar)*4*spb,ch=D.prog[bar],last=sec==='O'&&bar===3;
   for(let e=0;e<8;e++){const t=b0+e*spb/2,beat=e%2===0,bi=e>>1;
    if(last&&e>0)break;
    if(D.drum==='walk'){if(beat&&(bi===0||bi===2))kick(t,.9);if(beat&&(bi===1||bi===3)&&sec!=='I')snare(t,.45);hat(t,beat?.12:.07)}
    else if(D.drum==='dance'){if(beat)kick(t,.95);if(beat&&(bi===1||bi===3)&&sec!=='I')clap(t,.45);if(!beat)hat(t,.16);if(sec==='B'&&e===7)snare(t,.25)}
    else{if(e===0||e===3||e===4||(sec==='B'&&e===6))kick(t,.95);if(beat&&(bi===1||bi===3)&&sec!=='I')snare(t,.5);hat(t,.1);hat(t+spb/4,.05)}}
   if(last){kick(b0,1);ch.forEach(m=>tone(b0,m,spb*3,'triangle',.07));tone(b0,ch[0]-24,spb*3,'triangle',.3);continue}
   const bass=ch[0]-24;
   for(let e=0;e<8;e++){const t=b0+e*spb/2;
    if(D.drum==='walk'){if(e%2===0)tone(t,bass+(e===4?7:0),spb*.9,'triangle',.32)}
    else if(D.drum==='dance')tone(t,bass+(e%2?12:0),spb*.45,'triangle',.3);
    else if(e!==1&&e!==5)tone(t,bass+(e===6?12:0),spb*.45,'sawtooth',.11)}
   if(sec!=='I'){if(D.drum==='walk')ch.forEach((m,i)=>tone(b0,m,spb*3.8,'sine',.05,(i-1)*.5));
    else for(const off of D.drum==='dance'?[.5,1.5,2.5,3.5]:[0,1.5,3])ch.forEach((m,i)=>tone(b0+off*spb,m,spb*.4,'triangle',.045,(i-1)*.4))}
   if(mel){for(let e=0;e<8;e++){const k=bar*8+e,m=mel[k];if(m<=0)continue;let len=1;while(mel[k+len]===-1&&e+len<8)len++;
    tone(b0+e*spb/2,m,len*spb/2*.95,D.lead,D.lead==='square'?.07:.13,.15)}}
  }
  await yieldUI();
 }
 let pk=0;for(let i=0;i<n;i++)pk=Math.max(pk,Math.abs(Lc[i]),Math.abs(Rc[i]));const g=.85/(pk||1);
 for(let i=0;i<n;i++){Lc[i]*=g;Rc[i]*=g}
 const b=actx().createBuffer(2,n,sr);
 if(b.copyToChannel){b.copyToChannel(Lc,0);b.copyToChannel(Rc,1)}else{b.getChannelData(0).set(Lc);b.getChannelData(1).set(Rc)}
 return b;
}
