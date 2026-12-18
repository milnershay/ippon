"use strict";
{
// ---------- בסיס ----------
const app=document.getElementById("app"),dlg=document.getElementById("ask"),net=document.getElementById("net");
const $=s=>app.querySelector(s);
const calm=matchMedia("(prefers-reduced-motion:reduce)").matches;
const load=k=>{try{return JSON.parse(localStorage.getItem("ippon-"+k))}catch{return null}};
const keep=(k,v)=>{try{v==null?localStorage.removeItem("ippon-"+k):localStorage.setItem("ippon-"+k,JSON.stringify(v))}catch{}};
const rnd=()=>Math.random().toString(36).slice(2,10)+Math.random().toString(36).slice(2,6);
const me=Object.assign({id:rnd(),n:"",gi:Math.floor(Math.random()*6)},load("me"));keep("me",me);
sound=load("sound")!==false;
const PRE="ippon-il-",VER=1;
// בפיתוח מקומי יש שרת היכרות מקומי; אחרת השירות הציבורי החינמי של PeerJS
const LOCAL=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&new URLSearchParams(location.search).has("dev");
const PEER=LOCAL?{host:"127.0.0.1",port:9000,path:"/",debug:0}:{debug:0};

let V=null,until=0,room=null,code=null,host=false,myk=-1,err="";
let peer=null,conn=null,conns=new Map(),heard=0,retry=0,gone=false;
const say=t=>{net.hidden=!t;net.textContent=t||""};

// ---------- מארח ----------
function openRoom(saved){
  host=true;gone=false;code=saved?.code||String(Math.floor(1e4+Math.random()*9e4));
  room=new Room(push,saved?.room);room.join(me.id,me);listen(saved?0:3);
}
function listen(tries){
  clearTimeout(retry);peer?.destroy();
  const p=peer=new Peer(PRE+code,PEER);
  if(!V)app.innerHTML=wait("פותחים חדר");
  p.on("open",()=>{if(p===peer){say("");push()}});
  p.on("connection",c=>{
    let id=null;
    c.on("data",m=>{
      if(!m||typeof m!=="object"||!room)return;
      if(m.t==="hi"){
        if(m.ver!==VER)return c.send({t:"no",why:"יש גרסה חדשה של המשחק. צריך לרענן את הדף."});
        id=str(m.id,20);if(!id||id===me.id)return;
        const was=conns.get(id);if(was&&was.c!==c)was.c.close();
        if(!room.who(id)&&room.players.length>=6)return c.send({t:"no",why:"החדר מלא, יש כבר שישה שחקנים."});
        conns.set(id,{c,at:Date.now()});room.join(id,m);
      }else if(id&&conns.get(id)?.c===c){
        conns.get(id).at=Date.now();
        if(m.t==="ping")c.send({t:"pong"});
        else if(m.t==="bye"){conns.delete(id);room.leave(id)}
        else room.msg(id,m,false);
      }
    });
    const off=()=>{if(id&&conns.get(id)?.c===c){conns.delete(id);room?.drop(id)}};
    c.on("close",off);c.on("error",off);
  });
  p.on("disconnected",()=>{if(p===peer&&!p.destroyed)retry=setTimeout(()=>{try{p.reconnect()}catch{}},1500)});
  p.on("error",e=>{
    if(p!==peer||!host)return;
    if(e.type==="unavailable-id"){
      if(tries>0){code=String(Math.floor(1e4+Math.random()*9e4));return listen(tries-1)}
      say("מחזירים את החדר לאוויר…");retry=setTimeout(()=>listen(0),2500);
    }else if(["network","server-error","socket-error","socket-closed"].includes(e.type)){
      if(!conns.size)say("אין חיבור לאינטרנט. מנסים שוב…");retry=setTimeout(()=>p.destroyed||p.disconnected?listen(0):0,2500);
    }else if(e.type==="browser-incompatible"){err="הדפדפן הזה לא תומך בחיבור בין טלפונים. כדאי לפתוח בספארי או בכרום.";reset()}
  });
}
function push(){
  if(!room)return;
  const v=room.view();
  for(const[id,{c}]of conns){const p=room.who(id);if(p&&c.open)try{c.send({t:"s",v,k:p.k})}catch{}}
  keep("host",{code,room:room.save(),at:Date.now()});
  take(v,room.who(me.id)?.k);
}
setInterval(()=>{
  if(!room)return;room.tick();
  for(const[id,x]of conns)if(Date.now()-x.at>7000){conns.delete(id);x.c.close();room.drop(id)}
},100);

// ---------- אורח ----------
function enterRoom(c){host=false;gone=false;code=c;keep("guest",{code:c,at:Date.now()});dial()}
function dial(){
  clearTimeout(retry);if(gone||host||!code)return;
  if(!V)app.innerHTML=wait("מתחברים לחדר "+code);
  const again=ms=>{clearTimeout(retry);retry=setTimeout(dial,ms)};
  if(!peer||peer.destroyed||peer.disconnected){
    peer?.destroy();const p=peer=new Peer(PEER);
    p.on("open",()=>{if(p===peer)hook()});
    p.on("error",e=>{
      if(p!==peer||host||gone)return;
      if(e.type==="peer-unavailable"){if(!V){err=`לא מצאתי חדר ${code}. כדאי לבדוק את המספר עם מי שפתח.`;return reset()}say("המארח לא מחובר כרגע. מנסים שוב…");again(2000)}
      else if(e.type==="browser-incompatible"){err="הדפדפן הזה לא תומך בחיבור בין טלפונים. כדאי לפתוח בספארי או בכרום.";reset()}
      else{say("מתחברים מחדש…");p.destroy();again(2000)}
    });
    again(12000);
  }else hook();
  function hook(){
    conn?.close();const c=conn=peer.connect(PRE+code,{reliable:true});heard=Date.now();again(9000);
    c.on("open",()=>{if(c!==conn)return;clearTimeout(retry);heard=Date.now();c.send({t:"hi",ver:VER,id:me.id,n:me.n,gi:me.gi})});
    c.on("data",m=>{
      if(c!==conn||!m)return;heard=Date.now();
      if(m.t==="s"){say("");clearTimeout(retry);take(m.v,m.k)}
      else if(m.t==="no"){err=str(m.why,120);reset()}
      else if(m.t==="over"){err="החדר נסגר.";reset()}
    });
    c.on("close",()=>{if(c===conn&&!gone){say("מתחברים מחדש…");again(800)}});
  }
}
setInterval(()=>{
  if(host||!conn||gone)return;
  if(conn.open)try{conn.send({t:"ping"})}catch{}
  if(V&&Date.now()-heard>6000){heard=Date.now();say("מתחברים מחדש…");const c=conn;conn=null;c.close();dial()}
},1500);
document.addEventListener("visibilitychange",()=>{
  if(document.hidden)return;awake();
  if(host&&peer?.disconnected&&!peer.destroyed)try{peer.reconnect()}catch{}
  if(!host&&code&&!gone&&conn&&!conn.open)dial();
});
const send=m=>{if(host)room.msg(me.id,m,true);else if(conn?.open)conn.send(m)};
function reset(){
  clearTimeout(retry);gone=true;if(host)keep("host",null);keep("guest",null);
  const p=peer;peer=conn=null;setTimeout(()=>p?.destroy(),300);
  conns.clear();room=null;V=null;code=null;host=false;myk=-1;key="";say("");cancelAnimationFrame(raf);draw();
}
let lockS=null;
async function awake(){try{if(V&&V.phase!=="end")lockS=await navigator.wakeLock?.request("screen")}catch{}}

// ---------- קבלת מצב ----------
let key="",my={r:-1},myVotes={};
function take(v,k){
  const was=V;V=v;myk=k;until=performance.now()+v.left;
  if(!was)awake();
  const nk=v.seq+v.phase;
  if(nk!==key){
    key=nk;
    if(v.phase==="ask"){if(my.r!==v.r||!was)my={r:v.r,text:"",sent:false};beep(440,.2,"triangle",.15,660)}
    if(v.phase==="vote")myVotes={};
    if(v.phase==="end")beep(440,.5,"triangle",.15,880);
    draw();
  }else if(v.phase==="lobby")draw(true);
  else patch();
}
const P=k=>V.players.find(p=>p.k===k)||{n:"?",gi:0};
const mine=()=>P(myk);
const face=(p,h,rows=STAND)=>`<img src="${sprite(rows,GIS[p.gi])}" alt="" style="height:${h}px">`;

// ---------- מסכים ----------
const wait=t=>`<div class="mid"><h2>${esc(t)}</h2><p>זה לוקח רגע.</p></div><div class="foot"><button type="button" class="alt" data-a="cancel">לבטל</button></div>`;
const head=t=>`<div class="top"><button type="button" data-a="menu">יציאה</button><span>${t}</span><button type="button" data-a="sound">${sound?"להשתיק":"עם קול"}</button></div>`;
const roundT=()=>head(`סיבוב ${V.r+1} מתוך ${V.rounds}${V.r===V.rounds-1?", ניקוד כפול":""}`);
const faces=()=>`<div class="faces">${V.players.map(p=>`<span data-k="${p.k}">${face(p,42)}${esc(p.n)}</span>`).join("")}</div>`;
const rules=()=>`<details><summary>החוקים</summary><p>כל שחקן בוחר נושא, והשאלות מגיעות מהבחירות של כולם. כותבים תשובה אחת, ואפשר לנסות שוב עד שהזמן נגמר.</p><p>ככל שהתשובה נדירה יותר, היריב עף רחוק יותר:</p><p>${BELTS.map((b,t)=>`<span style="white-space:nowrap">${beltTag(t)} ${b[1]} מ׳</span>`).join(" ")}</p><p>אותה תשובה אצל שניים שווה חצי. תשובה שלא ברשימה עוברת להצבעה של שאר השחקנים. הסיבוב האחרון כפול.</p><p>הדירוג של הנדירות הוא הערכה, לא סטטיסטיקה. יש ${bank.length} שאלות.</p></details>`;
const S={};
S.home=()=>{
  const g=linked||load("guest")?.code,h=load("host"),back=h&&Date.now()-h.at<3*36e5;
  return`<header class="hero"><h1>איפון</h1><p>תשובה נדירה, זריקה ארוכה</p><svg viewBox="0 0 390 270" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M268 172Q190 74 92 160" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="2 12" stroke-linecap="round"/><ellipse cx="282" cy="244" rx="58" ry="8" fill="#17153233"/><ellipse cx="92" cy="250" rx="40" ry="6" fill="#17153233"/></svg><img src="${sprite(THROW,GIS[me.gi])}" alt="" style="height:126px;bottom:20px;left:calc(50% + 34px)"><img src="${foeSprite()}" alt="" style="height:100px;bottom:56px;left:calc(50% - 160px);transform:rotate(-118deg)"></header>
  <div class="setup">${err?`<p class="err" role="alert">${esc(err)}</p>`:""}
  <section><h3>איך קוראים לך?</h3><input id="nick" class="full" maxlength="12" value="${esc(me.n)}" placeholder="השם שלך" aria-label="השם שלך" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"><div class="gis">${GIS.map((c,i)=>`<button type="button" data-a="gi" data-v="${i}" aria-pressed="${me.gi===i}" aria-label="חליפה ${i+1}"><img src="${sprite(STAND,c)}" alt="" style="height:46px"></button>`).join("")}</div></section>
  ${linked?`<button type="button" class="go" data-a="link">להיכנס לחדר ${esc(linked)}</button>`:`<button type="button" class="go" data-a="open">לפתוח חדר</button>${back?`<button type="button" class="alt" data-a="resume">לחזור לחדר ${esc(h.code)} שפתחת</button>`:""}<section><h3>או להצטרף</h3><form class="join" id="codeForm"><input id="code" inputmode="numeric" maxlength="5" placeholder="מספר החדר" aria-label="מספר החדר" autocomplete="off" value="${esc(g||"")}"><button>להצטרף</button></form></section>`}
  ${rules()}</div>`;
};
const link=()=>location.origin+location.pathname+(LOCAL?"?dev&r=":"?r=")+code;
function qr(){const q=qrcode(0,"M");q.addData(link());q.make();const n=q.getModuleCount();let d="";for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))d+=`M${c} ${r}h1v1h-1z`;return`<svg viewBox="-1 -1 ${n+2} ${n+2}" role="img" aria-label="קוד לסריקה" shape-rendering="crispEdges"><path d="${d}" fill="#171532"/></svg>`}
S.lobby=()=>{
  const seg=(k,o)=>`<div class="seg">${o.map(v=>`<button type="button" data-a="opt" data-k="${k}" data-v="${v}" aria-pressed="${V[k]===v}">${v}</button>`).join("")}</div>`,n=V.players.filter(p=>p.on).length;
  return head("החדר פתוח")+`<div class="room">${qr()}<div><span>סורקים, או מקלידים</span><span class="code">${code}</span><button type="button" class="alt" data-a="share">לשלוח קישור</button></div></div>
  <div class="crew">${V.players.map(p=>`<div class="${p.on?"":"off"}">${face(p,63)}${esc(p.n)}<small>${esc(THEMES[p.th][0])}</small>${host&&p.k!==myk?`<button type="button" class="link hint" data-a="kick" data-v="${p.k}">להוציא</button>`:""}</div>`).join("")}${V.players.length<6?`<div class="free">יש מקום<br>לעוד ${6-V.players.length}</div>`:""}</div>
  <h3>מה הנושא שלך?</h3><div class="themes">${THEMES.map((t,i)=>`<button type="button" data-a="theme" data-v="${i}" aria-pressed="${mine().th===i}">${t[0]}</button>`).join("")}</div>
  ${host?`<div class="two"><section><h3>סיבובים</h3>${seg("rounds",ROUNDS)}</section><section><h3>שניות לתשובה</h3>${seg("secs",SECS)}</section></div>`:""}
  <div class="foot">${host?`<button type="button" class="go" data-a="start">${n>1?"מתחילים":"מתחילים לבד"}</button><p class="hint">הטלפון הזה מנהל את המשחק. משאירים אותו פתוח על המסך הזה.</p>`:`<p><b>מחכים ש${esc(V.players[0]?.k!==myk?V.players[0]?.n||"המארח":"המארח")} יתחיל.</b></p>`}</div>`;
};
S.count=()=>roundT()+`<div class="mid"><p>${V.by>=0?`הנושא של <b>${esc(P(V.by).n)}</b>`:"שאלת הפתעה"}</p><h2>${esc(THEMES[V.by>=0?V.th:0][0])}</h2><div class="n secs"></div></div>`;
S.ask=()=>{
  const t=esc(bank[V.q].title),top=roundT()+`<div class="bar"><div class="clock"><b></b></div><span class="secs" role="timer"></span></div>`;
  if(my.sent||mine().ok)return top+`<div class="mid"><p>${t}</p><h2>${my.text?esc(my.text):"בלי תשובה"}</h2><p>ננעל. כשכולם עונים, זורקים.</p>${faces()}</div>`;
  return top+`<section class="ask"><h2>${t}</h2><form id="ansForm"><input id="answer" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" maxlength="40" aria-label="התשובה שלך" placeholder="תשובה אחת, הכי נדירה" value="${esc(my.text)}"><button>לזרוק</button></form><p id="msg" aria-live="polite"></p><div class="row"><button type="button" class="alt" data-a="appeal" hidden>לשלוח להצבעה</button><button type="button" class="alt" data-a="skip">לוותר</button></div>${faces()}</section>`;
};
S.vote=()=>{
  const o=[[-1,"לא נחשב"],[1,"נכון ומוכר, 30 מ׳"],[3,"נכון ונדיר, 100 מ׳"],[4,"נדיר מאוד, 160 מ׳"]],cs=V.cases.filter(c=>c.k!==myk),own=V.cases.find(c=>c.k===myk);
  return roundT()+`<div class="bar"><div class="clock"><b></b></div><span class="secs" role="timer"></span></div><h2 style="font-size:50px;margin-top:10px">${cs.length?"אתם השופטים":"השאר שופטים"}</h2><p style="margin-top:6px">${esc(bank[V.q].title)}. ${cs.length?"התשובה לא ברשימה. היא נכונה?":""}</p>${own?`<p class="more">על <b>״${esc(own.text)}״</b> שלך מצביעים עכשיו האחרים.</p>`:""}<div class="judge">${cs.map(c=>`<section>${esc(P(c.k).n)}<strong>${esc(c.text)}</strong><div class="opts">${o.map(([v,l])=>`<button type="button" data-a="vote" data-k="${c.k}" data-v="${v}" aria-pressed="${(myVotes[c.k]??c.votes[myk])===v}">${l}</button>`).join("")}</div></section>`).join("")}</div>`;
};
function lanes(list){
  const n=list.length,lh=n>4?82:n>2?100:124;
  return`<div class="lanes" style="--lh:${lh}px;--sh:${lh-32}px">${list.map((a,i)=>{const p=P(a.k);return`<div class="lane" data-i="${i}">${[50,100,150,200,250].map(m=>`<u data-m="${m}"></u>`).join("")}<div class="who"><b>${esc(p.n)}</b>${a.text?`<q>${esc(a.name||a.text)}</q>`:"<span>בלי תשובה</span>"}<em>${a.pts} מ׳</em></div><img class="me" src="${sprite(STAND,GIS[p.gi],a.tier==null?"#fff":BELTS[a.tier][2])}" alt=""><img class="foe" src="${foeSprite()}" alt="">${a.tier==null?"":`<span class="belt" style="background:${BELTS[a.tier][2]};color:${BELTS[a.tier][3]}">${BELTS[a.tier][0]}${a.twin?", חצי":""}</span>`}</div>`}).join("")}</div>`;
}
const best=list=>{const m=Math.max(0,...list.map(a=>a.pts));return m?{m,w:list.filter(a=>a.pts===m)}:null};
function board(d){
  const r=[...V.players].sort((a,b)=>b.t-a.t),top=Math.max(1,r[0]?.t||0);
  return`<div class="board">${r.map(p=>{const x=d?.find(a=>a.k===p.k);return`<div>${face(p,28)}<span>${esc(p.n)}</span><small>${x?"+"+x.pts:""}</small><span>${p.t} מ׳</span><span class="fill" style="width:${Math.max(2,p.t/top*100)}%;background:${GIS[p.gi]}"></span></div>`}).join("")}</div>`;
}
S.show=()=>{
  const b=best(V.list),said=V.list.map(a=>a.name),rare=bank[V.q].list.filter(e=>e.tier===5&&!said.includes(e.name)),o=[0,1,2,3].map(i=>rare[(V.q*7+V.r*3+i*5)%rare.length]?.name).filter((x,i,l)=>x&&l.indexOf(x)===i);
  return roundT()+`<h2 style="font-size:36px;margin:2px 0 6px">${esc(bank[V.q].title)}</h2>${lanes(V.list)}<div id="after" style="visibility:hidden">${V.list.length>1?`<p class="rwin">${b?`${face(P(b.w[0].k),42,THROW)}<span>הסיבוב של <b>${b.w.map(a=>esc(P(a.k).n)).join(" ו")}</b>, ${b.m} מ׳</span>`:"<span>הפעם אף אחד לא זרק.</span>"}</p>`:""}${board(V.list)}<p class="more"><b>היו שווים חגורה שחורה:</b> ${o.map(esc).join(", ")}</p></div><div class="foot" id="cont" style="visibility:hidden"><button type="button" class="go" data-a="next">${V.r===V.rounds-1?"לתוצאה הסופית":"לסיבוב הבא"}</button><p class="hint"><span id="rd"></span> ממשיכים לבד בעוד <span class="secs" style="font:inherit;font-weight:700"></span> שניות.</p></div>`;
};
S.end=()=>{
  const r=[...V.players].sort((a,b)=>b.t-a.t),w=r.filter(p=>p.t===r[0].t),all=V.hist.flatMap(h=>h.list).filter(a=>a.m).sort((a,b)=>b.m-a.m)[0];
  return head("סוף הקרב")+`<div class="win"><p>${w.length>1?"תיקו בצמרת":"איפון! הניצחון של"}</p><h2>${w.map(p=>esc(p.n)).join(" ו")}</h2><div class="row" style="justify-content:center">${w.map(p=>face(p,w.length>2?84:126,THROW)).join("")}</div>${all?`<p>הזריקה של הקרב: <b>${esc(all.name||all.text)}</b>, ${esc(P(all.k).n)}, ${all.m} מ׳</p>`:""}</div>${board()}<div class="more"><b>מי לקח כל סיבוב</b>${V.hist.map(h=>{const b=best(h.list);return`<div><span>${esc(bank[h.q].title)}</span><b>${b?b.w.map(a=>esc(P(a.k).n)).join(" ו"):"אף אחד"}</b></div>`}).join("")}</div><div class="foot">${host?`<button type="button" class="go" data-a="start">קרב חוזר</button><button type="button" class="alt" data-a="lobby">להחליף נושאים או שחקנים</button>`:`<p><b>המארח יכול לפתוח קרב חוזר.</b></p>`}</div>`;
};

// ---------- ציור ----------
let raf=0,prev=null;
function draw(soft){
  cancelAnimationFrame(raf);const y=scrollY;prev=null;
  app.innerHTML=V?S[V.phase]():S.home();scrollTo(0,soft?y:0);
  if(!V)return;
  if(V.phase==="ask")$("#answer")?.focus({preventScroll:true});
  if(V.phase==="show")fly();
  patch();
}
function patch(){
  for(const el of app.querySelectorAll(".faces span"))el.classList.toggle("in",!!P(+el.dataset.k).ok);
  if(V.phase==="ask"&&mine().ok&&$("#answer"))return draw();
  const rd=$("#rd");if(rd){const l=V.players.filter(p=>p.on);rd.textContent=l.length>1?`${l.filter(p=>p.ok).length} מתוך ${l.length} מוכנים.`:"";const b=$('[data-a="next"]');if(mine().ok){b.disabled=true;b.textContent="מחכים לשאר"}}
}
setInterval(()=>{
  if(!V||!V.left)return;const left=Math.max(0,(until-performance.now())/1000),n=Math.ceil(left),num=$(".secs"),bar=$(".clock b"),full=V.phase==="ask"?V.secs:STEP.vote/1000;
  if(bar){bar.style.width=Math.min(100,left/full*100)+"%";bar.parentNode.classList.toggle("hot",left<=5)}
  if(num&&n!==prev){num.textContent=n||"";if(n>0&&(V.phase==="count"||V.phase==="ask"&&n<=5&&!my.sent&&prev!==null))beep(V.phase==="count"?520:660);prev=n}
},80);
function fly(){
  const els=[...app.querySelectorAll(".lane")],list=V.list,seq=V.seq;
  const L=els.map(el=>{
    const a=list[el.dataset.i],W=el.clientWidth,H=el.clientHeight,sh=H-32,sw=sh*16/21,man=el.querySelector(".me"),foe=el.querySelector(".foe"),belt=el.querySelector(".belt"),from=W-sw*1.9-10,x=m=>from-(from-12)*m/MAX;
    el.querySelectorAll("u").forEach(u=>u.style.left=x(+u.dataset.m)+sw/2+"px");man.style.left=W-sw-10+"px";foe.style.left="0";
    const land=x(a.m);if(belt)belt.style.left=(land>W*.42?12:Math.min(land+sh+10,W-sw-100))+"px";
    return{el,a,man,foe,from,land,sh,dur:a.m?600+a.m*7:450,done:false};
  });
  const put=(l,k)=>{
    const{a,foe,man}=l;
    if(!a.m){foe.style.transform=`translateX(${l.from}px)`;man.style.transform=`rotate(${90*k}deg) translateX(${k*l.sh*.12}px)`;return}
    const spins=Math.max(1,Math.round(a.m/60)),x=l.from+(l.land-l.from)*k,y=-Math.sin(Math.PI*k)*(16+a.m/14)+k*l.sh*.2;
    foe.style.transform=`translate(${x}px,${y}px) rotate(${-k*(360*spins-270)}deg)`;
  };
  const end=l=>{if(l.done)return;l.done=true;put(l,1);l.el.classList.add("done");beep(l.a.m?150:90,.2,"triangle",.25,45)};
  const finish=()=>{if(V?.seq!==seq)return;L.forEach(end);$("#after").style.visibility=$("#cont").style.visibility="visible"};
  L.forEach(l=>put(l,0));
  if(calm||V.left<STEP.show-STEP.showMin)return finish();
  const t0=performance.now()+500;let off=false;
  const step=now=>{
    const t=now-t0;
    if(t>0){if(!off){off=true;beep(320,.25,"sawtooth",.06,900);L.forEach(l=>{if(l.a.m)l.man.src=sprite(THROW,GIS[P(l.a.k).gi],BELTS[l.a.tier][2])})}L.forEach(l=>{if(!l.done){const k=t/l.dur;k>=1?end(l):put(l,k)}})}
    if(L.every(l=>l.done)){raf=setTimeout(finish,400);return}
    raf=requestAnimationFrame(step);
  };
  raf=requestAnimationFrame(step);
}

// ---------- פעולות ----------
const answer=t=>{my={r:V.r,text:t.trim().slice(0,40),sent:true};send({t:"ans",r:V.r,text:my.text});if(V?.phase==="ask")draw()};
const tidy=()=>{me.n=me.n.trim();keep("me",me);err="";if(me.n)return true;$("#nick").focus();$("#nick").placeholder="קודם שם";return false};
const A={
  gi(b){me.gi=+b.dataset.v;keep("me",me);draw(true)},
  open(){if(tidy())openRoom()},
  resume(){if(tidy())openRoom(load("host"))},
  link(){if(tidy())enterRoom(linked)},
  cancel(){if(!host&&conn?.open)conn.send({t:"bye"});linked="";reset()},
  share(b){const url=link();if(navigator.share)navigator.share({title:"איפון",text:"בואו להילחם, החדר פתוח:",url}).catch(()=>{});else navigator.clipboard?.writeText(url).then(()=>b.textContent="הועתק",()=>b.textContent=code)},
  theme(b){send({t:"theme",v:+b.dataset.v})},
  opt(b){send({t:"opt",[b.dataset.k]:+b.dataset.v})},
  kick(b){const id=room.remove(+b.dataset.v),c=conns.get(id)?.c;conns.delete(id);if(c){c.send({t:"no",why:"המארח הוציא אותך מהחדר."});setTimeout(()=>c.close(),300)}},
  start(){send({t:"start"})},
  lobby(){send({t:"lobby"})},
  appeal(){answer(my.bad||$("#answer").value)},
  skip(){answer("")},
  vote(b){myVotes[b.dataset.k]=+b.dataset.v;for(const x of b.parentNode.children)x.setAttribute("aria-pressed",x===b);send({t:"vote",k:+b.dataset.k,v:+b.dataset.v})},
  next(b){b.disabled=true;b.textContent="מחכים לשאר";send({t:"next",r:V.r})},
  menu(){document.getElementById("askP").textContent=host?"החדר בטלפון שלך. אם יוצאים, הקרב נסגר לכולם.":"אפשר לחזור עם אותו קישור, והניקוד יישמר.";dlg.hidden=false;document.getElementById("stay").focus()},
  sound(b){sound=!sound;keep("sound",sound);b.textContent=sound?"להשתיק":"עם קול"}
};
app.addEventListener("click",e=>{const b=e.target.closest("[data-a]");if(b){wake();A[b.dataset.a](b)}});
let dt=0;
app.addEventListener("input",e=>{
  if(e.target.id==="nick"){me.n=e.target.value;keep("me",me)}
  if(e.target.id==="answer"){my.text=e.target.value;clearTimeout(dt);const r=V.r;dt=setTimeout(()=>{if(V?.r===r&&!my.sent)send({t:"draft",r,text:my.text})},120)}
});
app.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.id==="nick")e.target.blur()});
app.addEventListener("submit",e=>{
  e.preventDefault();wake();
  if(e.target.id==="codeForm"){const c=$("#code").value.replace(/\D/g,"");if(c.length!==5)return $("#code").focus();if(tidy())enterRoom(c);return}
  const i=$("#answer"),t=i.value.trim();if(!t)return i.focus();
  if(find(V.q,t)){beep(520,.12,"triangle",.12,780);return answer(t)}
  beep(180,.15,"square",.04,120);my.bad=t;$("#msg").textContent=`״${t}״ לא ברשימה. נסו שוב, או שלחו להצבעה.`;$('[data-a="appeal"]').hidden=false;i.select();i.focus();
});
document.getElementById("stay").onclick=()=>{dlg.hidden=true};
document.getElementById("quit").onclick=()=>{
  dlg.hidden=true;linked="";
  if(host)for(const{c}of conns.values())c.send({t:"over"});else if(conn?.open)conn.send({t:"bye"});
  setTimeout(reset,120);
};
let linked=(new URLSearchParams(location.search).get("r")||"").replace(/\D/g,"").slice(0,5);if(linked.length!==5)linked="";

// רענון באמצע משחק: חוזרים ישר לאותו מקום
const h0=load("host"),g0=load("guest"),fresh=x=>x&&Date.now()-x.at<15*6e4;
if(me.n&&fresh(h0)&&(!linked||linked===h0.code))openRoom(h0);
else if(me.n&&fresh(g0)&&(!linked||linked===g0.code))enterRoom(g0.code);
else draw();
}
