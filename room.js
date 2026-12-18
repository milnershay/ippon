"use strict";
// החדר: רץ רק בטלפון המארח ומחזיק את האמת. אין כאן רשת ואין מסך, רק הודעות פנימה ומצב החוצה.
const STEP={count:3000,vote:15000,show:14000,showMin:3200};
const SECS=[15,30,60],ROUNDS=[3,5,7];
const str=(v,n)=>typeof v==="string"?v.slice(0,n):"";
class Room{
  constructor(change,saved){
    this.change=change;
    Object.assign(this,{phase:"lobby",r:-1,opts:{rounds:5,secs:30},players:[],ans:{},votes:{},ready:{},hist:[],qs:[],used:[],ends:0,began:0,seq:0},saved||{});
    this.players.forEach(p=>p.on=false);if(!SECS.includes(this.opts.secs))this.opts.secs=30;
  }
  save(){const{phase,r,opts,players,ans,votes,hist,qs,used,ends,began,seq}=this;return{phase,r,opts,players,ans,votes,hist,qs,used,ends,began,seq}}
  who(id){return this.players.find(p=>p.id===id)}
  live(){return this.players.filter(p=>p.on)}
  // ---- הודעות מהשחקנים
  join(id,m){
    let p=this.who(id);const want=[0,1,2,3,4,5].includes(m.gi)?m.gi:0;
    if(!p){
      if(this.players.length>=6)return false;
      const k=[0,1,2,3,4,5].find(i=>!this.players.some(q=>q.k===i));
      p={id,k,n:"",gi:0,th:0,late:this.phase==="lobby"?0:Math.max(0,this.r)};this.players.push(p);
    }
    const free=g=>!this.players.some(q=>q!==p&&q.gi===g);
    p.gi=free(want)?want:[0,1,2,3,4,5].find(free);p.n=str(m.n,12).trim()||"שחקן "+(p.k+1);p.on=true;this.change();return true;
  }
  drop(id){const p=this.who(id);if(!p||!p.on)return;p.on=false;this.check();this.change()}
  remove(k){const p=this.players.find(q=>q.k===k);if(!p)return;this.players=this.players.filter(q=>q!==p);this.check();this.change();return p.id}
  leave(id){const p=this.who(id);if(p)this.phase==="lobby"?this.remove(p.k):this.drop(id)}
  msg(id,m,host){
    const p=this.who(id);if(!p||!m)return;
    if(m.t==="theme"&&THEMES[m.v])p.th=m.v;
    else if(m.t==="opt"&&host){if(ROUNDS.includes(m.rounds))this.opts.rounds=m.rounds;if(SECS.includes(m.secs))this.opts.secs=m.secs}
    else if(m.t==="start"&&host&&(this.phase==="lobby"||this.phase==="end"))return this.start();
    else if(m.t==="lobby"&&host){this.phase="lobby";this.ends=0;this.hist=[];this.players=this.players.filter(q=>q.on)}
    else if(m.t==="draft"&&this.phase==="ask"&&m.r===this.r){const a=this.ans[p.k];if(!a?.lock)this.ans[p.k]={text:str(m.text,40),lock:false};return}
    else if(m.t==="ans"&&this.phase==="ask"&&m.r===this.r){if(this.ans[p.k]?.lock)return;this.ans[p.k]={text:str(m.text,40).trim(),lock:true};this.check()}
    else if(m.t==="vote"&&this.phase==="vote"&&m.k!==p.k&&[-1,1,3,4].includes(m.v)){(this.votes[m.k]??={})[p.k]=m.v;this.check()}
    else if(m.t==="next"&&this.phase==="show"&&m.r===this.r){if(Date.now()-this.began<STEP.showMin)return;this.ready[p.k]=true;this.check()}
    else return;
    this.change();
  }
  // ---- מהלך המשחק
  set(phase,ms){this.phase=phase;this.began=Date.now();this.ends=ms?Date.now()+ms:0;this.ready={};this.seq++}
  start(){
    this.r=-1;this.hist=[];this.qs=[];this.ans={};this.players.forEach(p=>p.late=0);
    const crew=this.live().sort(()=>Math.random()-.5);
    for(let i=0;i<this.opts.rounds;i++){
      const p=crew[i%crew.length],taken=this.qs.map(q=>q.q);
      const pool=t=>bank.map((_,j)=>j).filter(j=>!taken.includes(j)&&inTheme(bank[j].title,t));
      let c=pool(p.th).filter(j=>!this.used.includes(j));
      if(!c.length){this.used=this.used.filter(j=>!inTheme(bank[j].title,p.th));c=pool(p.th)}
      let by=p.th?p.k:-1;if(!c.length){c=pool(0);by=-1}
      const full=c.filter(j=>!LETTER.test(bank[j].title));if(full.length&&Math.random()<.75)c=full;
      const q=c[Math.floor(Math.random()*c.length)];this.qs.push({q,by,th:p.th});this.used.push(q);
    }
    this.next();
  }
  next(){
    if(this.r+1>=this.opts.rounds){this.set("end");return this.change()}
    this.r++;this.ans={};this.votes={};this.set("count",STEP.count);this.change();
  }
  disputes(){return Object.entries(this.ans).filter(([,a])=>a.text&&!a.name).map(([k])=>+k)}
  close(){ // סוף זמן התשובות
    for(const k in this.ans){const a=this.ans[k];a.text=a.text.trim();const h=a.text?find(this.qs[this.r].q,a.text):null;a.name=h?h.name:"";a.tier=h?h.tier:null}
    const judges=k=>this.live().some(p=>p.k!==k);
    if(this.disputes().some(judges)){this.set("vote",STEP.vote);this.change()}else this.reveal();
  }
  reveal(){
    for(const k of this.disputes()){const v=Object.values(this.votes[k]||{}).sort((a,b)=>a-b);const m=v.length?v[Math.floor((v.length-1)/2)]:-1;this.ans[k].tier=m<0?null:m}
    const last=this.r===this.opts.rounds-1,key=a=>norm(a.name||a.text);
    const list=this.players.map(p=>{const a=this.ans[p.k]||{text:"",name:"",tier:null};return{k:p.k,text:a.text,name:a.name||"",tier:a.tier??null}});
    for(const a of list){a.twin=a.tier!=null&&list.some(b=>b!==a&&b.tier!=null&&key(a)===key(b));a.m=a.tier==null?0:BELTS[a.tier][1]/(a.twin?2:1);a.pts=a.m*(last?2:1)}
    this.hist[this.r]=list;this.set("show",STEP.show);this.change();
  }
  check(){ // כולם סיימו? ממשיכים מיד
    const l=this.live();if(!l.length)return;
    if(this.phase==="ask"&&l.every(p=>this.ans[p.k]?.lock))this.close();
    else if(this.phase==="vote"&&this.disputes().every(k=>l.every(p=>p.k===k||this.votes[k]?.[p.k]!==undefined)))this.reveal();
    else if(this.phase==="show"&&l.every(p=>this.ready[p.k]))this.next();
  }
  tick(){
    if(!this.ends||Date.now()<this.ends)return;
    if(this.phase==="count"){this.set("ask",this.opts.secs*1000);this.change()}
    else if(this.phase==="ask")this.close();
    else if(this.phase==="vote")this.reveal();
    else if(this.phase==="show")this.next();
  }
  // ---- מה ששולחים לכולם. בזמן השאלה רואים רק מי ענה, לא מה.
  view(){
    const{phase,r,opts,seq}=this,q=this.qs[r],tot={};
    this.hist.forEach(l=>l.forEach(a=>tot[a.k]=(tot[a.k]||0)+a.pts));
    const v={phase,r,seq,rounds:opts.rounds,secs:opts.secs,left:this.ends?Math.max(0,this.ends-Date.now()):0,
      players:this.players.map(p=>({k:p.k,n:p.n,gi:p.gi,th:p.th,on:p.on,t:tot[p.k]||0,ok:phase==="ask"?!!this.ans[p.k]?.lock:phase==="show"?!!this.ready[p.k]:false}))};
    if(q&&phase!=="lobby"){v.by=q.by;v.th=q.th;if(phase!=="count")v.q=q.q}
    if(phase==="vote")v.cases=this.disputes().map(k=>({k,text:this.ans[k].text,votes:this.votes[k]||{}}));
    if(phase==="show")v.list=this.hist[r];
    if(phase==="end")v.hist=this.hist.map((list,i)=>({q:this.qs[i].q,list}));
    return v;
  }
}
