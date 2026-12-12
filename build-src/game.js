// ===== 저장, 설정 =====
const $=id=>document.getElementById(id);
const LS={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
// ===== 저장 데이터 버전 =====
// 진행 기록은 이 기기(localStorage, IndexedDB)에 남아서 새 버전이 나와도 그대로 이어져요.
// 새 버전이 어떤 기록과 맞지 않게 바뀌면, 그 부분의 숫자만 1 올려 주세요. 그 부분만 처음부터 시작해요.
//  best: 최고 점수·별 (노트 만드는 방법 makeNotes/analyze나 점수·판정 규칙이 바뀌면 올림)
//  lib : 저장해 둔 내 노래 목록 (저장 형식이 바뀌면 올림)
//  opt : 설정(빠르기, 소리, 박자 맞춤, 난이도, 친구) (설정 값의 뜻이 바뀌면 올림)
const DATA_VER={best:1,lib:1,opt:1};
const DATA_KEYS={best:['kongRhythm.best'],lib:['kongRhythm.lib'],opt:['kongRhythm.speed','kongRhythm.tap','kongRhythm.offset','kongRhythm.diff','kongRhythm.friend']};
const DATA_RESET=[];
(function migrate(){
 const had=Object.keys(localStorage).some(k=>k.startsWith('kongRhythm.')&&k!=='kongRhythm.dataVer');
 let old=LS.get('kongRhythm.dataVer',null);
 if(!old||typeof old!=='object')old=had?{best:1,lib:1,opt:1}:{}; // 버전 표시가 없던 첫 버전의 기록은 v1과 같아요
 for(const part in DATA_VER){
  if(old[part]==null||old[part]===DATA_VER[part])continue;
  for(const k of DATA_KEYS[part])try{localStorage.removeItem(k)}catch(e){}
  if(part==='lib')try{indexedDB.deleteDatabase('kongRhythm')}catch(e){}
  DATA_RESET.push(part);
 }
 LS.set('kongRhythm.dataVer',DATA_VER);
})();
const BEST=LS.get('kongRhythm.best',{})||{};
let LIB=LS.get('kongRhythm.lib',[]);if(!Array.isArray(LIB))LIB=[];
const OPT={speed:[0,1,2].includes(LS.get('kongRhythm.speed',1))?LS.get('kongRhythm.speed',1):1,tap:LS.get('kongRhythm.tap',true)!==false,
 offset:Math.max(-300,Math.min(400,+LS.get('kongRhythm.offset',0)||0)),diff:Math.max(0,Math.min(2,+LS.get('kongRhythm.diff',0)||0))};
const saveOpt=()=>{LS.set('kongRhythm.speed',OPT.speed);LS.set('kongRhythm.tap',OPT.tap);LS.set('kongRhythm.offset',OPT.offset);LS.set('kongRhythm.diff',OPT.diff)};
// 콩콩펫런에서 지어 준 이름과 진화 모습 (같은 주소에서 열 때)
const GR_NAMES=LS.get('geckoRun.names',{})||{},GR_CTOP=LS.get('geckoRun.ctop',{})||{},GR_FORM=LS.get('geckoRun.form',{})||{};
const PETS=['crested','leopard','fattail','cat','dog','snake'];
const BASE_NAME={crested:'크레스티드 게코',leopard:'레오파드 게코',fattail:'펫테일 게코',cat:'고양이',dog:'강아지',snake:'꼬마 뱀'};
const nameOf=id=>{const v=GR_NAMES[id];return typeof v==='string'&&v.trim()?v.trim().slice(0,10):BASE_NAME[id]};
const formOf=id=>{const v=+GR_CTOP[id]||0,st=v>=3000?2:v>=1000?1:0,f=GR_FORM[id];return typeof f==='number'&&f>=0&&f<=st?f:st};
let FRIEND=LS.get('kongRhythm.friend','crested');if(!PETS.includes(FRIEND))FRIEND='crested';
function petDraw(c,id,mode,t,run){const s=EVO[id][formOf(id)].p;if(id==='cat')cat(c,t,run,mode,s);else if(id==='dog')dog(c,t,run,mode,s);else if(id==='snake')snake(c,t+20,run,mode,s);else gecko(c,id,t,run,mode,s)}
const fmtT=s=>{s=Math.round(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};

// ===== 내 노래 보관함 (이 기기의 브라우저 안에만 저장) =====
let _db=null;
function idb(){if(_db)return Promise.resolve(_db);return new Promise((res,rej)=>{try{const r=indexedDB.open('kongRhythm',1);r.onupgradeneeded=()=>r.result.createObjectStore('songs');r.onsuccess=()=>{_db=r.result;res(_db)};r.onerror=()=>rej(r.error)}catch(e){rej(e)}})}
function idbDo(mode,fn){return idb().then(db=>new Promise((res,rej)=>{const tx=db.transaction('songs',mode),st=tx.objectStore('songs'),r=fn(st);tx.oncomplete=()=>res(r&&r.result);tx.onerror=tx.onabort=()=>rej(tx.error)}))}
const idbPut=(id,v)=>idbDo('readwrite',s=>s.put(v,id)),idbGet=id=>idbDo('readonly',s=>s.get(id)),idbDel=id=>idbDo('readwrite',s=>s.delete(id));

// ===== 소리 =====
let ac=null,master=null;
function actx(){
 if(!ac){
  try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){} // 아이폰 무음 스위치를 켜도 소리가 나게
  ac=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});master=ac.createGain();master.connect(ac.destination)}
 if(ac.state!=='running')ac.resume();return ac}
function tone(f1,f2,dur,type,vol,delay){try{actx();const t=ac.currentTime+(delay||0),o=ac.createOscillator(),g=ac.createGain();o.type=type||'triangle';o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+dur);g.gain.setValueAtTime(vol||.1,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g).connect(master);o.start(t);o.stop(t+dur+.02)}catch(e){}}
const sfx={
 ui(){tone(700,900,.06,'triangle',.07)},
 hit(k){if(OPT.tap)tone(k===0?1320:1040,k===0?1500:1100,.05,'sine',.06)},
 combo(){[0,4,7,12].forEach((s,i)=>tone(784*Math.pow(2,s/12),784*Math.pow(2,s/12),.12,'triangle',.08,i*.06))},
 win(){[0,4,7,12,16].forEach((s,i)=>tone(523*Math.pow(2,s/12),523*Math.pow(2,s/12),.22,'triangle',.12,i*.11))},
 star(i){tone(880*Math.pow(1.26,i),1760*Math.pow(1.26,i),.2,'triangle',.11)}
};
// 화면에 보이는 순간의 오디오 시계 (스피커 지연까지 계산)
function ctxTimeAt(perf){
 if(ac.getOutputTimestamp){const ts=ac.getOutputTimestamp();if(ts&&ts.contextTime>0&&ts.performanceTime>0)return ts.contextTime+(perf-ts.performanceTime)/1000}
 return ac.currentTime-(ac.outputLatency||ac.baseLatency||0)+(perf-performance.now())/1000;
}
function decodeAudio(ab){actx();return new Promise((res,rej)=>{try{const p=ac.decodeAudioData(ab,res,rej);if(p&&p.then)p.then(res,rej)}catch(e){rej(e)}})}

// ===== 화면 전환 =====
const OVS=['home','songs','diff','load','res','pause','guide','friend','set','cal','msg'];
function show(id,keep){if(!keep)OVS.forEach(o=>$('o-'+o).classList.remove('on'));$('o-'+id).classList.add('on');$('bar').style.visibility=id==='pause'||(keep&&G.on)?'visible':(G.on?'visible':'hidden')}
function hide(id){$('o-'+id).classList.remove('on')}
const isOn=id=>$('o-'+id).classList.contains('on');
function msg(title,text,after){$('mTitle').textContent=title;$('mText').textContent=text;show('msg',true);$('mOk').onclick=()=>{sfx.ui();hide('msg');after&&after()}}
document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{sfx.ui();go(b.dataset.back)});
function go(w){if(w==='home'){show('home');homeInfo()}else if(w==='songs'){renderSongs();show('songs')}}

// ===== 그리기 준비 =====
const cv=$('cv'),cx=cv.getContext('2d');let W=0,H=0,DPR=1;
function fit(c,w,h){const d=Math.min(2,window.devicePixelRatio||1);c.width=Math.round(w*d);c.height=Math.round(h*d);const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);return g}
function resize(){W=innerWidth;H=innerHeight;DPR=Math.min(2,window.devicePixelRatio||1);cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);cx.setTransform(DPR,0,0,DPR,0,0);if(G.on)layout()}
addEventListener('resize',resize);
const LCOL=['#ff8fb8','#6fc3ff','#72dba8','#ffcf5c'],LDARK=['#e0507f','#2f8fd6','#2fa874','#e09a12'];
const KEYS={2:[['KeyF','KeyD','KeyS','KeyA','ArrowLeft'],['KeyJ','KeyK','KeyL','Semicolon','ArrowRight']],
 3:[['KeyF','KeyD','KeyS','ArrowLeft'],['Space','ArrowDown','ArrowUp','KeyG','KeyH'],['KeyJ','KeyK','KeyL','ArrowRight']],
 4:[['KeyD','KeyS','ArrowLeft'],['KeyF','ArrowDown'],['KeyJ','ArrowUp'],['KeyK','KeyL','ArrowRight']]};
const KLAB={2:['F','J'],3:['F','Space','J'],4:['D','F','J','K']};

// ===== 놀이 상태 =====
const G={on:false};
const SPEED=[[1.9,1.6,1.35],[1.55,1.3,1.1],[1.25,1.05,.88]]; // [빠르기][난이도] 노트가 내려오는 시간(초)
const WIN=[{p:.065,g:.11,o:.16},{p:.05,g:.09,o:.135},{p:.045,g:.085,o:.13}];
const JTXT=[['완벽해!','#ff5c93'],['좋아!','#3d9be0'],['괜찮아','#2fa874'],['놓쳤어','#a99bc9']];
let SONG=null,BUF=null,BUFID=null;const ANC={};

function layout(){
 const L=G.L,land=W>H*1.15,sb=Math.max(0,parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab'))||0);
 const top=60,pad=Math.max(84,Math.min(130,H*.17));
 let lw,fx,cxp,cyp,cs,fTop;
 if(land){const charW=Math.min(W*.3,280);lw=Math.min(130,(W-charW-30)/L,H*.36);const fw=lw*L;fx=charW+(W-charW-fw)/2;fx=Math.max(charW,Math.min(fx,W-fw-14));cs=Math.min(1.6,charW/150,H/260);cxp=charW*.5;cyp=H*.6;fTop=top}
 else{lw=Math.min(140,(W-20)/L);fx=(W-lw*L)/2;fTop=top+Math.min(110,H*.14);cs=Math.min(1,(fTop-top)/80);cxp=W*.5;cyp=fTop-6}
 Object.assign(G,{land,lw,fx,fw:lw*L,fTop,hitY:H-pad,padH:pad,chx:cxp,chy:cyp,chs:cs,nr:Math.min(36,lw*.34)});
}

function startGame(notes,A){
 actx();
 const L=DIFF[OPT.diff].lanes;
 Object.assign(G,{on:true,playing:false,ended:false,L,notes:notes.map(n=>Object.assign({},n,{j:-1})),ni:0,A,beatsT:A.beats.map(f=>f/A.fps+A.lag),
  fall:SPEED[OPT.speed][OPT.diff],win:WIN[OPT.diff],score:0,combo:0,maxCombo:0,cnt:[0,0,0,0],fxs:[],jt:null,press:new Array(L).fill(-9),held:new Array(L).fill(0),
  happy:0,sad:0,banner:null,endT:Math.min(BUF.duration,(notes.length?notes[notes.length-1].t:0)+3.2),fade:false,ptr:{}});
 layout();
 $('sTitle').textContent=SONG.name+' · '+DIFF[OPT.diff].n;$('sScore').textContent='0';
 OVS.forEach(o=>hide(o));$('bar').style.visibility='visible';
 playFrom(0,2.2);
 if(!G.raf)G.raf=requestAnimationFrame(loop);
}
function playFrom(pos,lead){
 stopSrc();
 const g=ac.createGain();g.gain.value=1;g.connect(master);
 const s=ac.createBufferSource();s.buffer=BUF;s.connect(g);
 const when=ac.currentTime+lead;s.start(when,Math.max(0,pos));
 G.src=s;G.sg=g;G.t0=when-pos;G.playing=true;G.paused=false;G.fade=false;
}
function stopSrc(){if(G.src){try{G.src.stop()}catch(e){}try{G.src.disconnect()}catch(e){}G.src=null}}
const songAt=perf=>ctxTimeAt(perf)-G.t0-OPT.offset/1000;
function songNow(){return G.playing?songAt(performance.now()):G.pt||0}

function judge(n,k,t){
 n.j=k;G.cnt[k]++;
 const lx=G.fx+(n.lane+.5)*G.lw;
 if(k<3){G.combo++;G.maxCombo=Math.max(G.maxCombo,G.combo);G.score+=Math.round([100,70,40][k]*(1+Math.min(G.combo,50)/100));G.happy=performance.now();
  G.fxs.push({x:lx,y:G.hitY,t0:performance.now(),c:LCOL[n.lane],k});sfx.hit(k);
  if(G.combo%50===0){G.banner={txt:G.combo+' 콤보!',t0:performance.now()};sfx.combo()}}
 else{if(G.combo>=10)G.sad=performance.now();G.combo=0}
 G.jt={k,t0:performance.now(),lane:n.lane};
 $('sScore').textContent=G.score.toLocaleString();
}
function press(l,perf){
 if(!G.on||!G.playing||G.ended)return;
 G.press[l]=performance.now();
 const t=songAt(perf),w=G.win;let best=null,bd=9;
 for(let i=G.ni;i<G.notes.length;i++){const n=G.notes[i];if(n.t>t+w.o)break;if(n.j>=0||n.lane!==l)continue;const d=Math.abs(n.t-t);if(d<=w.o&&d<bd){bd=d;best=n}}
 if(best)judge(best,bd<=w.p?0:bd<=w.g?1:2,t);
}
function laneAt(x){return Math.max(0,Math.min(G.L-1,Math.floor((x-G.fx)/G.lw)))}
cv.addEventListener('pointerdown',e=>{if(!G.on)return;e.preventDefault();const l=laneAt(e.clientX);G.ptr[e.pointerId]=l;G.held[l]++;press(l,e.timeStamp||performance.now())},{passive:false});
const ptrUp=e=>{if(!G.on)return;const l=G.ptr[e.pointerId];if(l!=null){G.held[l]=Math.max(0,G.held[l]-1);delete G.ptr[e.pointerId]}};
cv.addEventListener('pointerup',ptrUp);cv.addEventListener('pointercancel',ptrUp);
const keyDown={};
addEventListener('keydown',e=>{
 if(isOn('cal')){if(e.code==='Space'||e.code==='Enter'){e.preventDefault();calTap(e.timeStamp)}else if(e.code==='Escape')calEnd();return}
 if(G.on&&!G.ended&&!isOn('pause')&&!isOn('msg')){
  if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();pause();return}
  const ks=KEYS[G.L];for(let l=0;l<ks.length;l++)if(ks[l].includes(e.code)){e.preventDefault();if(!e.repeat&&!keyDown[e.code]){keyDown[e.code]=1;G.held[l]++;press(l,e.timeStamp||performance.now())}return}
 }else if(isOn('pause')&&(e.code==='Space'||e.code==='Escape'||e.code==='Enter')){e.preventDefault();resume()}
});
addEventListener('keyup',e=>{if(keyDown[e.code]){delete keyDown[e.code];if(G.on){const ks=KEYS[G.L];for(let l=0;l<ks.length;l++)if(ks[l].includes(e.code))G.held[l]=Math.max(0,G.held[l]-1)}}});
addEventListener('blur',()=>{for(const k in keyDown)delete keyDown[k];if(G.on)G.held.fill(0)});

function pause(){if(!G.on||G.ended||!G.playing)return;G.pt=songNow();stopSrc();G.playing=false;G.paused=true;show('pause',true)}
function resume(){sfx.ui();hide('pause');actx();const back=Math.max(0,G.pt-2);
 // 2초 앞에서 다시 시작. 이미 지나간 노트는 그대로 둬요
 playFrom(back,.6)}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&G.on&&G.playing&&!G.ended)pause()});
$('bPause').onclick=()=>{sfx.ui();pause()};
$('pGo').onclick=resume;
$('pAgain').onclick=()=>{sfx.ui();restart()};
$('pSongs').onclick=()=>{sfx.ui();quitGame();go('songs')};
$('pEnd').onclick=()=>{sfx.ui();hide('pause');finish(true)};
function quitGame(){stopSrc();G.on=false;G.playing=false;$('bar').style.visibility='hidden'}
function restart(){const A=G.A;quitGame();startGame(makeNotes(A,OPT.diff),A)}

function finish(early){
 if(G.ended)return;G.ended=true;stopSrc();G.playing=false;
 const n=G.notes.length,c=G.cnt;if(early)for(const x of G.notes)if(x.j<0){x.j=3;c[3]++}
 const acc=n?(c[0]+c[1]*.7+c[2]*.4)/n:0,stars=acc>=.92?3:acc>=.8?2:acc>=.6?1:0,grade=acc>=.95?'S':acc>=.88?'A':acc>=.75?'B':acc>=.6?'C':'D',fc=n>0&&c[3]===0;
 const key=SONG.id,b=BEST[key]||(BEST[key]={}),old=b[OPT.diff],isNew=!early&&(!old||G.score>old.score);
 if(isNew){b[OPT.diff]={score:G.score,acc:Math.round(acc*1000)/10,stars,grade,fc};LS.set('kongRhythm.best',BEST)}
 $('rTitle').textContent=early?'여기까지 했어요':fc?'하나도 안 놓쳤어요!':stars>=2?'정말 잘했어요!':stars?'다 했어요!':'다시 해 볼까요?';
 $('rGrade').textContent=grade==='D'?'♪':grade;
 $('rStars').innerHTML=[0,1,2].map(i=>i<stars?'★':'<span class="off">★</span>').join('');
 $('rScore').textContent=G.score.toLocaleString()+'점 · '+Math.round(acc*100)+'%';
 $('rCounts').innerHTML=[0,1,2,3].map(k=>`<div style="color:${JTXT[k][1]}">${JTXT[k][0]}<b>${c[k]}</b></div>`).join('');
 $('rNote').textContent=(isNew&&old?'새 최고 점수! ':'')+'최고 콤보 '+G.maxCombo+(old&&!isNew?' · 최고 점수 '+old.score.toLocaleString():'');
 setTimeout(()=>{show('res',true);if(!early){sfx.win();for(let i=0;i<stars;i++)setTimeout(()=>sfx.star(i),500+i*250)}},early?0:400);
}
$('rAgain').onclick=()=>{sfx.ui();restart()};
$('rDiff').onclick=()=>{sfx.ui();quitGame();openDiff(SONG)};
$('rSongs').onclick=()=>{sfx.ui();quitGame();go('songs')};

// ===== 그리기 =====
const stars=Array.from({length:50},(_,i)=>({x:(i*97.3%100)/100,y:(i*61.7%100)/100,r:.6+(i*13%10)/7,p:i*1.7}));
function bg(c,w,h,pulse,now){
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#2b2350');g.addColorStop(.65,'#5a3f9a');g.addColorStop(1,'#c46aa8');c.fillStyle=g;c.fillRect(0,0,w,h);
 for(const s of stars){c.globalAlpha=.35+.35*Math.sin(now/700+s.p)+pulse*.3;c.fillStyle='#fff';c.beginPath();c.arc(s.x*w,s.y*h*.8,s.r,0,7);c.fill()}c.globalAlpha=1;
}
function noteShape(c,x,y,r,col,dark,face){
 c.fillStyle='rgba(0,0,0,.18)';el(c,x,y+r*.18,r,r*.9);
 c.fillStyle=col;el(c,x,y,r,r*.9);
 c.fillStyle='rgba(255,255,255,.55)';el(c,x-r*.35,y-r*.38,r*.32,r*.2);
 if(face){c.fillStyle='#3b2414';el(c,x-r*.3,y,r*.1,r*.13);el(c,x+r*.3,y,r*.1,r*.13);c.strokeStyle='#3b2414';c.lineWidth=Math.max(1.5,r*.07);c.beginPath();c.arc(x,y+r*.12,r*.16,.3,Math.PI-.3);c.stroke();
  c.fillStyle='rgba(255,90,120,.45)';el(c,x-r*.52,y+r*.2,r*.13,r*.08);el(c,x+r*.52,y+r*.2,r*.13,r*.08)}
 c.strokeStyle=dark;c.lineWidth=3;c.beginPath();c.ellipse(x,y,r,r*.9,0,0,7);c.stroke();
}
function drawGame(now){
 const t=songNow(),c=cx,{L,lw,fx,fTop,hitY,nr}=G;
 // 박자에 맞춰 반짝
 let pulse=0;{const bt=G.beatsT;let lo=0,hi=bt.length;while(lo<hi){const m=(lo+hi)>>1;if(bt[m]<=t)lo=m+1;else hi=m}const lb=bt[lo-1];if(lb!=null&&t>=0)pulse=Math.exp(-(t-lb)*7)}
 bg(c,W,H,pulse,now);
 // 줄
 for(let l=0;l<L;l++){const x=fx+l*lw,pr=Math.max(0,1-(now-G.press[l])/180),held=G.held[l]>0;
  const g=c.createLinearGradient(0,fTop,0,hitY);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(1,held?'rgba(255,255,255,.28)':'rgba(255,255,255,.12)');
  c.fillStyle=g;c.fillRect(x+2,fTop,lw-4,H-fTop);
  if(pr>0){c.fillStyle=LCOL[l];c.globalAlpha=pr*.35;c.fillRect(x+2,fTop,lw-4,hitY-fTop);c.globalAlpha=1}
  c.strokeStyle='rgba(255,255,255,.18)';c.lineWidth=1;ln(c,x,fTop,x,H);
 }
 c.strokeStyle='rgba(255,255,255,.18)';ln(c,fx+L*lw,fTop,fx+L*lw,H);
 // 진행 막대
 const p=Math.max(0,Math.min(1,t/G.endT));c.fillStyle='rgba(255,255,255,.2)';rr(c,fx,fTop-8,G.fw,5,3);c.fill();c.fillStyle='#ffd84d';rr(c,fx,fTop-8,G.fw*p,5,3);c.fill();
 // 판정선과 누르는 곳
 c.strokeStyle='rgba(255,255,255,'+(.6+pulse*.4)+')';c.lineWidth=4;ln(c,fx+4,hitY,fx+G.fw-4,hitY);
 for(let l=0;l<L;l++){const x=fx+(l+.5)*lw,pr=Math.max(0,1-(now-G.press[l])/160),held=G.held[l]>0,s=1+(held?.08:0)+pr*.1;
  c.fillStyle='rgba(255,255,255,.12)';el(c,x,hitY,nr*1.15*s,nr*1.05*s);
  c.strokeStyle=LCOL[l];c.lineWidth=4;c.beginPath();c.ellipse(x,hitY,nr*1.15*s,nr*1.05*s,0,0,7);c.stroke();
  c.fillStyle='rgba(255,255,255,.85)';c.font=`${Math.round(Math.min(22,lw*.22))}px Jua, sans-serif`;c.textAlign='center';c.textBaseline='middle';
  if(!coarse)c.fillText(KLAB[L][l],x,hitY+nr*1.15+Math.min(26,G.padH*.32));
 }
 // 노트
 const span=hitY-fTop,f=G.fall;
 for(let i=G.ni;i<G.notes.length;i++){const n=G.notes[i];const dt=n.t-t;if(dt>f*1.05)break;if(n.j>=0&&n.j<3)continue;
  const y=hitY-dt/f*span;if(y<fTop-nr)continue;const x=fx+(n.lane+.5)*lw;
  if(n.j===3){c.globalAlpha=Math.max(0,1-(t-n.t)*3);}
  if(n.pair&&n.j<0){const m=G.notes[i+1];if(m&&m.pair&&m.t===n.t&&m.j<0){c.strokeStyle='rgba(255,255,255,.7)';c.lineWidth=6;ln(c,x,y,fx+(m.lane+.5)*lw,y)}}
  noteShape(c,x,y,nr,n.j===3?'#b9b0d0':LCOL[n.lane],n.j===3?'#8f86a8':LDARK[n.lane],true);c.globalAlpha=1}
 // 맞힌 효과
 G.fxs=G.fxs.filter(e=>now-e.t0<450);
 for(const e of G.fxs){const k=(now-e.t0)/450;c.globalAlpha=1-k;c.strokeStyle=e.c;c.lineWidth=5*(1-k)+1;c.beginPath();c.arc(e.x,e.y,nr*(1+k*1.3),0,7);c.stroke();
  c.fillStyle=e.k===0?'#fff6a8':'#fff';for(let j=0;j<6;j++){const a=j*1.047+k,d=nr*(1+k*1.8);c.beginPath();c.arc(e.x+Math.cos(a)*d,e.y+Math.sin(a)*d*.8,3*(1-k)+1,0,7);c.fill()}c.globalAlpha=1}
 // 판정 글씨
 const mid=fx+G.fw/2,jy=G.land?hitY-span*.36:hitY-span*.3;
 if(G.jt&&now-G.jt.t0<600){const k=(now-G.jt.t0)/600,[tx,col]=JTXT[G.jt.k];c.globalAlpha=1-k*k;c.font=`${Math.round(Math.min(44,G.fw*.13)*(1+.15*(1-k)))}px Jua, sans-serif`;c.textAlign='center';c.textBaseline='middle';
  c.lineWidth=6;c.strokeStyle='#fff';c.strokeText(tx,mid,jy-k*14);c.fillStyle=col;c.fillText(tx,mid,jy-k*14);c.globalAlpha=1}
 if(G.combo>=3){c.font=`${Math.round(Math.min(30,G.fw*.09))}px Jua, sans-serif`;c.textAlign='center';c.fillStyle='rgba(255,255,255,.9)';c.fillText(G.combo+' 콤보',mid,jy+Math.min(44,G.fw*.13))}
 // 친구
 drawFriend(c,now,t,pulse);
 // 시작 전 셋 둘 하나
 if(t<0&&G.playing){const k=Math.ceil(-t);c.font=`${Math.round(Math.min(90,W*.16))}px Jua, sans-serif`;c.textAlign='center';c.textBaseline='middle';c.lineWidth=8;c.strokeStyle='#ff7fa8';const tx=k>2?'준비':String(k);c.strokeText(tx,mid,fTop+span*.45);c.fillStyle='#fff';c.fillText(tx,mid,fTop+span*.45)}
 if(G.banner&&now-G.banner.t0<1100){const k=(now-G.banner.t0)/1100;c.globalAlpha=1-k;c.font=`${Math.round(Math.min(56,W*.1))}px Jua, sans-serif`;c.textAlign='center';c.lineWidth=7;c.strokeStyle='#ff7fa8';c.strokeText(G.banner.txt,mid,fTop+span*.25-k*20);c.fillStyle='#fff';c.fillText(G.banner.txt,mid,fTop+span*.25-k*20);c.globalAlpha=1}
}
function drawFriend(c,now,t,pulse){
 const happy=now-G.happy<260,sad=now-G.sad<900,bounce=pulse*10+(happy?6:0);
 c.save();c.translate(G.chx,G.chy-bounce*G.chs);c.scale(G.chs,G.chs);
 c.fillStyle='rgba(0,0,0,.2)';el(c,0,bounce+2,52,8);
 const fr=Math.floor(now/30);petDraw(c,FRIEND,sad?'blink':(fr%140<6?'blink':''),fr,happy||pulse>.6);
 c.restore();
 if(G.land){c.font='18px Jua, sans-serif';c.textAlign='center';c.textBaseline='top';c.fillStyle='#fff';c.fillText(nameOf(FRIEND),G.chx,G.chy+16*G.chs);
  if(happy||G.combo>=10){c.fillStyle='#ffb3cd';const hx=G.chx+40*G.chs,hy=G.chy-90*G.chs-((now/8)%30);c.globalAlpha=.8;heart(c,hx,hy,8);c.globalAlpha=1}}
}
function heart(c,x,y,s){c.beginPath();c.moveTo(x,y+s*.9);c.bezierCurveTo(x-s*1.4,y,x-s*.7,y-s*1.1,x,y-s*.35);c.bezierCurveTo(x+s*.7,y-s*1.1,x+s*1.4,y,x,y+s*.9);c.fill()}
const coarse=matchMedia('(hover:none) and (pointer:coarse)').matches;

function loop(now){
 G.raf=requestAnimationFrame(loop);
 if(G.on){
  if(G.playing&&!G.ended){
   const t=songNow(),w=G.win;
   while(G.ni<G.notes.length){const n=G.notes[G.ni];if(n.j>=0&&n.t<t-.4){G.ni++;continue}if(n.j<0&&n.t<t-w.o){judge(n,3,t);continue}break}
   // 지나간 노트 중 아직 남은 것 (앞쪽이 판정돼도 뒤에 남은 경우)
   for(let i=G.ni;i<G.notes.length&&G.notes[i].t<t-w.o;i++)if(G.notes[i].j<0)judge(G.notes[i],3,t);
   if(t>G.endT-1.3&&!G.fade&&G.endT<BUF.duration-.5){G.fade=true;try{G.sg.gain.setTargetAtTime(0,ac.currentTime,.4)}catch(e){}}
   if(t>G.endT)finish(false);
  }
  drawGame(now);
 }else{bg(cx,W,H,0,now)}
 if(isOn('home'))drawHome(now);
 if(isOn('load'))drawLoad(now);
 if(isOn('guide'))drawGuide(now);
}

// ===== 처음 화면 =====
const homeC=$('homeArt');let homeG=null,homeW=0,homeH=0;
function drawHome(now){
 const r=homeC.getBoundingClientRect();if(r.width!==homeW||r.height!==homeH){homeW=r.width;homeH=r.height;homeG=fit(homeC,homeW,homeH)}
 const c=homeG,w=homeW,h=homeH;c.clearRect(0,0,w,h);
 const beat=(now/625)%1,b=Math.exp(-beat*6);
 for(let i=0;i<4;i++){const x=w*.12+i*w*.19+(i>1?w*.22:0),y=h*.25+Math.sin(now/400+i)*8;noteShape(c,x,y,Math.min(22,h*.12),LCOL[i],LDARK[i],true)}
 const s=Math.min(1.5,h/110);c.save();c.translate(w/2,h*.88-b*10*s);c.scale(s,s);c.fillStyle='rgba(0,0,0,.2)';el(c,0,b*10+2,52,8);petDraw(c,FRIEND,Math.floor(now/30)%140<6?'blink':'',Math.floor(now/30),true);c.restore();
}
function homeInfo(){const n=Object.values(BEST).reduce((a,b)=>a+Object.values(b).reduce((x,y)=>x+y.stars,0),0);
 $('hNote').textContent=(n?'모은 별 ★'+n+' · ':'')+nameOf(FRIEND)+'(이)랑 같이 해요'+(coarse?'':' · 키보드: F J / D F J K / 방향키')}
$('hPlay').onclick=()=>{sfx.ui();go('songs')};
$('hGuide').onclick=()=>{sfx.ui();openGuide()};
$('hFriend').onclick=()=>{sfx.ui();openFriends()};
$('hSet').onclick=()=>{sfx.ui();openSet()};

// ===== 노래 목록 =====
function bestTxt(id){const b=BEST[id]||{};return DIFF.map((d,i)=>b[i]?d.n[0]+' '+'★'.repeat(b[i].stars)+'☆'.repeat(3-b[i].stars):'').filter(Boolean).join('<br>')}
function renderSongs(){
 const el_=$('songList');el_.innerHTML='';
 const add=document.createElement('button');add.type='button';add.className='song add';
 add.innerHTML='<span class="ic" style="background:#ffe1ec">＋</span><span class="tx"><b>내 기기에서 노래 불러오기</b><small>mp3, m4a, wav 같은 음악 파일 · 노래는 이 기기 밖으로 나가지 않아요</small></span>';
 add.onclick=()=>{sfx.ui();actx();$('fileIn').value='';$('fileIn').click()};
 el_.appendChild(add);
 if(LIB.length){const h=document.createElement('div');h.className='sec';h.textContent='내 노래';el_.appendChild(h)}
 for(const s of LIB)el_.appendChild(songRow(s,true));
 const h2=document.createElement('div');h2.className='sec';h2.textContent='들어 있는 노래';el_.appendChild(h2);
 for(const s of DEMOS)el_.appendChild(songRow(s,false));
}
function songRow(s,mine){
 const d=document.createElement('div');d.className='song';d.setAttribute('role','button');d.tabIndex=0;
 d.innerHTML=`<span class="ic">${mine?'🎵':'🎶'}</span><span class="tx"><b></b><small></small></span><span class="bs">${bestTxt(s.id)}</span>`;
 d.querySelector('b').textContent=s.name;d.querySelector('small').textContent=mine?(s.dur?fmtT(s.dur)+' · ':'')+'내 노래':s.who;
 const open=()=>{sfx.ui();openDiff(s)};d.onclick=open;d.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}};
 if(mine){const x=document.createElement('button');x.type='button';x.className='del';x.textContent='🗑';x.setAttribute('aria-label',s.name+' 지우기');
  x.onclick=e=>{e.stopPropagation();if(!confirm('‘'+s.name+'’을(를) 목록에서 지울까요?\n(기기에 있는 원래 파일은 그대로예요)'))return;
   LIB=LIB.filter(z=>z.id!==s.id);LS.set('kongRhythm.lib',LIB);delete ANC[s.id];if(BUFID===s.id){BUF=null;BUFID=null}idbDel(s.id).catch(()=>{});renderSongs()};
  d.appendChild(x)}
 return d;
}
$('fileIn').onchange=async()=>{
 const f=$('fileIn').files&&$('fileIn').files[0];if(!f)return;
 if(f.size>150*1024*1024){msg('파일이 너무 커요','150MB보다 작은 음악 파일을 골라 주세요.');return}
 const name=(f.name||'내 노래').replace(/\.[^.]+$/,'').trim().slice(0,40)||'내 노래';
 loadUI('노래를 여는 중…','음악 파일을 읽고 있어요');setBar(.1);
 let ab;try{ab=await f.arrayBuffer()}catch(e){hide('load');msg('파일을 못 읽었어요','다른 파일로 해 볼까요?');return}
 setBar(.35);let buf;
 try{buf=await decodeAudio(ab.slice(0))}catch(e){hide('load');msg('이 파일은 열 수 없어요','음악 파일이 맞는지 확인해 주세요. mp3나 m4a 파일이 가장 잘 돼요.');return}
 if(buf.duration<15){hide('load');msg('노래가 너무 짧아요','15초보다 긴 노래를 골라 주세요.');return}
 if(buf.duration>15*60){hide('load');msg('노래가 너무 길어요','15분보다 짧은 노래를 골라 주세요.');return}
 const id='u'+Date.now().toString(36)+Math.floor(Math.random()*1e4),rec={id,name,dur:Math.round(buf.duration),size:f.size,added:Date.now()};
 BUF=buf;BUFID=id;setBar(.6);
 let saved=true;try{await idbPut(id,ab);if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}catch(e){saved=false}
 if(saved){LIB.unshift(rec);if(LIB.length>30){const old=LIB.pop();idbDel(old.id).catch(()=>{})}LS.set('kongRhythm.lib',LIB)}
 hide('load');renderSongs();openDiff(rec);
 if(!saved)msg('이번에만 할 수 있어요','이 브라우저에 노래를 저장하지 못했어요(저장 공간이 모자라거나 비공개 창이에요). 다음엔 다시 골라 주세요.');
};

// ===== 난이도 =====
function openDiff(s){
 SONG=s;$('dTitle').textContent=s.name;
 $('dInfo').textContent=(s.dur?fmtT(s.dur)+' · ':'')+'얼마나 어렵게 할까요?';
 const box=$('dList');box.innerHTML='';
 DIFF.forEach((d,i)=>{const b=document.createElement('button');b.type='button';b.className='dbtn'+(i===OPT.diff?' on':'');const be=(BEST[s.id]||{})[i];
  b.innerHTML=`<span class="dl">${'<i></i>'.repeat(d.lanes)}</span><b>${d.n}</b><small>${d.lanes}줄${be?' · '+'★'.repeat(be.stars)+'☆'.repeat(3-be.stars):''}</small>`;
  b.onclick=()=>{sfx.ui();OPT.diff=i;saveOpt();box.querySelectorAll('.dbtn').forEach((x,j)=>x.classList.toggle('on',j===i))};box.appendChild(b)});
 show('diff',true);
}
$('dBack').onclick=()=>{sfx.ui();hide('diff');if(!isOn('songs'))go('songs')};
$('dGo').onclick=()=>{sfx.ui();hide('diff');prepare(SONG)};

// ===== 불러오기와 박자 분석 =====
let loadTok=0;
function loadUI(t,n){$('lTitle').textContent=t;$('lNote').textContent=n;setBar(0);show('load',true)}
const setBar=p=>$('lBar').style.width=Math.round(p*100)+'%';
$('lCancel').onclick=()=>{sfx.ui();loadTok++;hide('load')};
async function prepare(s){
 actx();const tok=++loadTok;
 try{
  if(BUFID!==s.id){
   BUF=null;
   if(s.id.startsWith('demo')){loadUI('노래 준비 중…','친구들이 악기를 연주하고 있어요');setBar(.2);BUF=await renderDemo(s)}
   else{loadUI('노래를 여는 중…','저장해 둔 노래를 꺼내고 있어요');setBar(.1);const ab=await idbGet(s.id);if(!ab)throw new Error('gone');setBar(.3);BUF=await decodeAudio(ab.slice?ab.slice(0):ab)}
   if(tok!==loadTok)return;BUFID=s.id;
  }
  let A=ANC[s.id];
  if(!A){loadUI('박자를 세는 중…','노래를 듣고 콩콩 노트를 만들고 있어요');A=await analyzeBuffer(BUF,p=>{if(tok===loadTok)setBar(p)});if(tok!==loadTok)return;ANC[s.id]=A}
  const notes=makeNotes(A,OPT.diff);
  if(notes.length<8){hide('load');msg('박자를 찾기 어려워요','이 노래는 박자가 잘 안 들려요. 북소리가 있는 다른 노래로 해 볼까요?');return}
  hide('load');startGame(notes,A);
 }catch(e){
  if(tok!==loadTok)return;hide('load');
  if(e&&e.message==='gone'){LIB=LIB.filter(z=>z.id!==s.id);LS.set('kongRhythm.lib',LIB);renderSongs();msg('노래가 없어졌어요','브라우저가 저장 공간을 비우면서 노래가 지워졌어요. 다시 불러와 주세요.')}
  else msg('노래를 열지 못했어요','다시 해 보거나 다른 노래를 골라 주세요.');
 }
}
const loadC=$('wArt');let loadG=null,loadW=0;
function drawLoad(now){const r=loadC.getBoundingClientRect();if(r.width!==loadW){loadW=r.width;loadG=fit(loadC,loadW,110)}const c=loadG,w=loadW;c.clearRect(0,0,w,110);
 for(let i=0;i<5;i++){const x=((now/6+i*w/5)%(w+60))-30;noteShape(c,x,30+Math.sin(now/200+i)*6,12,LCOL[i%4],LDARK[i%4],true)}
 c.save();c.translate(w/2,100-Math.abs(Math.sin(now/180))*8);petDraw(c,FRIEND,'',Math.floor(now/30),true);c.restore()}

// ===== 친구 고르기 =====
function openFriends(){
 const box=$('frList');box.innerHTML='';
 for(const id of PETS){const b=document.createElement('button');b.type='button';b.className='fr'+(id===FRIEND?' on':'');
  const cvs=document.createElement('canvas');b.appendChild(cvs);const nm=document.createElement('span');nm.textContent=nameOf(id);b.appendChild(nm);
  const sm=document.createElement('small');sm.className='note';sm.textContent=EVO[id][formOf(id)].n;b.appendChild(sm);
  b.onclick=()=>{sfx.ui();FRIEND=id;LS.set('kongRhythm.friend',id);openFriends()};box.appendChild(b);
  const g=fit(cvs,120,80);g.translate(60,72);g.scale(.85,.85);petDraw(g,id,'',0,false)}
 show('friend');
}

// ===== 설정과 박자 맞춤 =====
function openSet(){
 const sp=$('optSpeed');sp.innerHTML='';['느리게','보통','빠르게'].forEach((n,i)=>{const b=document.createElement('button');b.type='button';b.textContent=n;b.className=i===OPT.speed?'on':'';b.onclick=()=>{sfx.ui();OPT.speed=i;saveOpt();openSet()};sp.appendChild(b)});
 const tp=$('optTap');tp.innerHTML='';['켜기','끄기'].forEach((n,i)=>{const b=document.createElement('button');b.type='button';b.textContent=n;b.className=(i===0)===OPT.tap?'on':'';b.onclick=()=>{OPT.tap=i===0;saveOpt();sfx.ui();openSet()};tp.appendChild(b)});
 $('offTxt').textContent=OPT.offset===0?'(0)':OPT.offset>0?'(노트 '+OPT.offset+'ms 늦게)':'(노트 '+(-OPT.offset)+'ms 빨리)';
 show('set',true);
}
$('offM').onclick=()=>{sfx.ui();OPT.offset=Math.max(-300,OPT.offset-10);saveOpt();openSet()};
$('offP').onclick=()=>{sfx.ui();OPT.offset=Math.min(400,OPT.offset+10);saveOpt();openSet()};
$('setClose').onclick=()=>{sfx.ui();hide('set');homeInfo()};
const CAL={on:false,clicks:[],taps:[]};
$('calGo').onclick=()=>{actx();hide('set');show('cal',true);$('calTxt').textContent='‘똑’ 소리가 들릴 때마다 아래 버튼(또는 스페이스)을 눌러요. 처음 4번은 들어만 보고, 그다음 8번 눌러요.';
 CAL.on=true;CAL.taps=[];CAL.clicks=[];const st=ac.currentTime+.8,iv=.6;
 for(let i=0;i<12;i++){const t=st+i*iv;CAL.clicks.push(t);const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=i<4?880:1320;g.gain.setValueAtTime(.25,t);g.gain.exponentialRampToValueAtTime(.001,t+.08);o.connect(g).connect(master);o.start(t);o.stop(t+.1)}
 clearTimeout(CAL.tm);CAL.tm=setTimeout(calDone,(.8+12*iv+.6)*1000)};
$('calBig').addEventListener('pointerdown',e=>{e.preventDefault();calTap(e.timeStamp)});
function calTap(ts){if(!CAL.on)return;const t=ctxTimeAt(ts||performance.now());let best=null,bd=.3;for(let i=4;i<CAL.clicks.length;i++){const d=t-CAL.clicks[i];if(Math.abs(d)<bd){bd=Math.abs(d);best=d}}if(best!=null)CAL.taps.push(best);
 $('calBig').textContent='똑! ('+CAL.taps.length+'/8)'}
function calDone(){if(!CAL.on)return;CAL.on=false;$('calBig').textContent='똑!';
 if(CAL.taps.length<5){$('calTxt').textContent='누른 횟수가 모자라요. 다시 해 볼까요?';return}
 const s=CAL.taps.slice().sort((a,b)=>a-b),med=s[Math.floor(s.length/2)];OPT.offset=Math.max(-300,Math.min(400,Math.round(med*100)*10));saveOpt();
 $('calTxt').textContent='맞췄어요! 박자 맞춤: '+OPT.offset+'ms';sfx.win()}
function calEnd(){CAL.on=false;clearTimeout(CAL.tm);hide('cal');openSet()}
$('calClose').onclick=()=>{sfx.ui();calEnd()};

// ===== 놀이 방법 =====
const GUIDE=[
 ['노래 고르기','‘내 기기에서 노래 불러오기’를 누르고 음악 파일을 골라요. 노래는 이 기기 밖으로 나가지 않고, 한 번 고른 노래는 목록에 남아요. 아이폰·아이패드는 ‘파일’ 앱에 넣어 둔 노래만 고를 수 있어요.'],
 ['콩이 내려와요','동그란 콩이 아래 선에 닿을 때 그 줄을 톡! 손가락으로 그 줄 아무 곳이나 눌러도 돼요. 컴퓨터는 키보드 F·J (D·F·J·K) 나 방향키로 해요.'],
 ['박자 맞추기','딱 맞으면 ‘완벽해!’, 조금 빠르거나 늦으면 ‘좋아!’ ‘괜찮아’. 안 놓치고 이어 가면 콤보가 쌓이고 점수가 더 많이 올라가요. 두 줄이 막대로 이어진 콩은 두 줄을 같이 눌러요.'],
 ['난이도와 별','쉬움은 2줄, 보통은 3줄, 어려움은 4줄이에요. 많이 맞힐수록 별을 받아요. 노트가 소리와 어긋나 보이면 설정에서 ‘박자 맞춤’을 해 보세요.']];
let gPage=0;const gC=$('gArt');let gG=null,gW=0;
function openGuide(){gPage=0;guidePage();show('guide',true)}
function guidePage(){$('gTitle').textContent=GUIDE[gPage][0];$('gText').textContent=GUIDE[gPage][1];$('gDots').innerHTML=GUIDE.map((_,i)=>'<i class="'+(i===gPage?'on':'')+'"></i>').join('');$('gPrev').disabled=gPage===0;$('gNext').textContent=gPage===GUIDE.length-1?'알겠어요':'다음'}
$('gPrev').onclick=()=>{sfx.ui();if(gPage>0){gPage--;guidePage()}};
$('gNext').onclick=()=>{sfx.ui();if(gPage<GUIDE.length-1){gPage++;guidePage()}else{hide('guide');if(G.on&&G.paused)show('pause',true);LS.set('kongRhythm.guided',1)}};
function drawGuide(now){
 const r=gC.getBoundingClientRect();if(r.width!==gW){gW=r.width;gG=fit(gC,gW,gW/2)}const c=gG,w=gW,h=gW/2;bg(c,w,h,0,now);
 c.textAlign='center';c.textBaseline='middle';
 if(gPage===0){c.fillStyle='#fff';rr(c,w*.12,h*.18,w*.3,h*.64,14);c.fill();c.fillStyle='#ffd84d';rr(c,w*.12,h*.18,w*.3,h*.14,[14,14,0,0]);c.fill();
  for(let i=0;i<3;i++){c.fillStyle=LCOL[i];rr(c,w*.15,h*(.38+i*.13),w*.24,h*.1,6);c.fill();c.fillStyle='#3b2414';c.font=`${Math.round(h*.07)}px Jua`;c.fillText('♪ 노래 '+(i+1),w*.27,h*(.43+i*.13))}
  c.fillStyle='#fff';c.font=`${Math.round(h*.16)}px Jua`;c.fillText('→',w*.52,h*.5);
  c.save();c.translate(w*.75,h*.78-Math.abs(Math.sin(now/200))*10);c.scale(h/140,h/140);petDraw(c,FRIEND,'',Math.floor(now/30),true);c.restore();
  for(let i=0;i<3;i++){c.fillStyle='#fff';c.font=`${Math.round(h*.12)}px Jua`;c.fillText('♪',w*(.66+i*.09),h*.25+Math.sin(now/300+i)*6)}}
 else{const L=gPage===3?2+Math.floor(now/1500)%3:gPage===2?3:2,lw=Math.min(w*.18,h*.36),fx=w/2-lw*L/2,hy=h*.8,nr=lw*.3;
  for(let l=0;l<L;l++){c.fillStyle='rgba(255,255,255,.12)';c.fillRect(fx+l*lw+2,0,lw-4,h);c.strokeStyle=LCOL[l];c.lineWidth=3;c.beginPath();c.ellipse(fx+(l+.5)*lw,hy,nr*1.15,nr,0,0,7);c.stroke()}
  c.strokeStyle='#fff';c.lineWidth=3;ln(c,fx,hy,fx+lw*L,hy);
  const per=1100,ph=(now%per)/per;
  for(let k=0;k<3;k++){const p=ph+k/3,ln_=(Math.floor(now/per)+k)%L,y=hy-(1-((p)%1))*h*.9;
   if(gPage===2&&k===0){const y2=hy-(1-ph)*h*.9;c.strokeStyle='rgba(255,255,255,.7)';c.lineWidth=5;ln(c,fx+lw*.5,y2,fx+lw*1.5,y2);noteShape(c,fx+lw*.5,y2,nr,LCOL[0],LDARK[0],true);noteShape(c,fx+lw*1.5,y2,nr,LCOL[1],LDARK[1],true);continue}
   noteShape(c,fx+(ln_+.5)*lw,y,nr,LCOL[ln_],LDARK[ln_],true)}
  if(ph>.9||ph<.08){c.fillStyle='#fff';c.globalAlpha=.9;el(c,fx+(Math.floor(now/per)%L+.5)*lw,hy+nr*1.4,nr*.5,nr*.6);c.globalAlpha=1}
  if(gPage===2){const k=Math.floor(now/900)%3;c.font=`${Math.round(h*.13)}px Jua`;c.lineWidth=5;c.strokeStyle='#fff';c.strokeText(JTXT[k][0],w/2,h*.35);c.fillStyle=JTXT[k][1];c.fillText(JTXT[k][0],w/2,h*.35)}
  if(gPage===3){c.font=`${Math.round(h*.11)}px Jua`;c.fillStyle='#fff';c.fillText(DIFF[L-2].n+' · '+L+'줄',w/2,h*.15)}
  if(gPage===1&&!coarse){c.font=`${Math.round(h*.09)}px Jua`;c.fillStyle='#fff';for(let l=0;l<L;l++)c.fillText(KLAB[L][l],fx+(l+.5)*lw,hy+nr*1.9)}}
}

// ===== 시작 =====
resize();homeInfo();requestAnimationFrame(loop);$('bar').style.visibility='hidden';
if(DATA_RESET.length){const nm={best:'최고 점수와 별',lib:'저장해 둔 내 노래 목록',opt:'설정'};setTimeout(()=>msg('새 버전이에요!','게임이 바뀌어서 '+DATA_RESET.map(k=>nm[k]).join(', ')+'만 처음부터 시작해요. 나머지는 그대로예요.'),500)}
else if(!LS.get('kongRhythm.guided',0))setTimeout(()=>{if(isOn('home'))openGuide()},400);
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
