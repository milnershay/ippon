"use strict";
// תקשורת: כל הטלפונים מתחברים החוצה לשירותי הודעות ציבוריים (MQTT מעל WebSocket), ולכן זה עובד בכל רשת, גם סלולרית.
// שולחים דרך כולם במקביל ומסננים כפילויות, כך שאם שירות אחד נופל המשחק ממשיך. ההודעות אינן פרטיות: שמות ותשובות בלבד.
const LOCAL=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&new URLSearchParams(location.search).has("dev");
const BROKERS=LOCAL?["ws://127.0.0.1:9101","ws://127.0.0.1:9102"]:["wss://broker.hivemq.com:8884/mqtt","wss://broker.emqx.io:8084/mqtt","wss://public.cloud.shiftr.io/mqtt"];
// shiftr עובד בפורט 443, ולכן עובר גם ברשתות שחוסמות פורטים אחרים. public/public הוא החשבון הציבורי שהם מפרסמים לניסיונות.
const LOGIN={"wss://public.cloud.shiftr.io/mqtt":["public","public"]};
const enc=new TextEncoder,dec=new TextDecoder;
const mstr=s=>{const b=enc.encode(s);return[b.length>>8,b.length&255,...b]};
function packet(type,body){const h=[type];let n=body.length;do{let b=n%128;n=n>>7;if(n)b|=128;h.push(b)}while(n);const p=new Uint8Array(h.length+body.length);p.set(h);p.set(body,h.length);return p}

class Bus{
  constructor(base,topics,onMsg,onState){
    Object.assign(this,{base,topics,onMsg,onState,off:false,seen:new Set,n:0,sid:Math.random().toString(36).slice(2,9)});
    this.links=BROKERS.map(url=>({url,up:false,ws:null,timer:0,wait:800,buf:new Uint8Array}));
    this.links.forEach(l=>this.open(l));
    this.beat=setInterval(()=>this.links.forEach(l=>{
      if(l.up)try{l.ws.send(new Uint8Array([0xC0,0]))}catch{}
      if(l.ws&&Date.now()-l.at>35000)this.retry(l,l.ws);
    }),12000);
  }
  get up(){return this.links.some(l=>l.up)}
  open(l){
    clearTimeout(l.timer);if(this.off)return;
    let ws;try{ws=new WebSocket(l.url,"mqtt")}catch{l.timer=setTimeout(()=>this.open(l),5000);return}
    ws.binaryType="arraybuffer";l.ws=ws;l.at=Date.now();l.buf=new Uint8Array;
    l.timer=setTimeout(()=>{if(!l.up)this.retry(l,ws)},9000);
    const login=LOGIN[l.url];
    ws.onopen=()=>ws.send(packet(0x10,[...mstr("MQTT"),4,login?0xC2:2,0,30,...mstr("ippon"+Math.random().toString(36).slice(2,14)),...(login||[]).flatMap(mstr)]));
    ws.onmessage=e=>{if(ws===l.ws){l.at=Date.now();this.feed(l,new Uint8Array(e.data))}};
    ws.onclose=ws.onerror=()=>this.retry(l,ws);
  }
  retry(l,ws){
    if(ws!==l.ws)return;const was=this.up;l.up=false;l.ws=null;clearTimeout(l.timer);try{ws.close()}catch{}
    if(this.off)return;l.timer=setTimeout(()=>this.open(l),l.wait);l.wait=Math.min(8000,l.wait*1.7);
    if(was&&!this.up)this.onState(false);
  }
  feed(l,d){
    const b=new Uint8Array(l.buf.length+d.length);b.set(l.buf);b.set(d,l.buf.length);let i=0;
    for(;;){
      let j=i+1,n=0,m=1,x;
      do{if(j>=b.length){l.buf=b.slice(i);return}x=b[j++];n+=(x&127)*m;m*=128}while(x&128);
      if(j+n>b.length){l.buf=b.slice(i);return}
      this.packet(l,b[i],b.subarray(j,j+n));i=j+n;
    }
  }
  packet(l,h,p){
    const t=h>>4;
    if(t===2){if(p[1])return this.retry(l,l.ws);l.ws.send(packet(0x82,[0,1,...this.topics.flatMap(x=>[...mstr(this.base+x),0])]))}
    else if(t===9){const was=this.up;l.up=true;l.wait=800;clearTimeout(l.timer);if(!was)this.onState(true);else this.onState(true,true)}
    else if(t===3){
      const n=p[0]<<8|p[1];let m;try{m=JSON.parse(dec.decode(p.subarray(2+n+((h>>1&3)?2:0))))}catch{return}
      if(!m||typeof m.i!=="string"||this.seen.has(m.i))return;
      this.seen.add(m.i);if(this.seen.size>400)this.seen=new Set([...this.seen].slice(-200));
      this.onMsg(m.d,dec.decode(p.subarray(2,2+n)).slice(this.base.length));
    }
  }
  send(topic,d){
    const body=new Uint8Array([...mstr(this.base+topic),...enc.encode(JSON.stringify({i:this.sid+(++this.n),d}))]),p=packet(0x30,body);let ok=false;
    for(const l of this.links)if(l.up&&l.ws?.readyState===1)try{l.ws.send(p);ok=true}catch{}
    return ok;
  }
  wake(){for(const l of this.links)if(!l.up||l.ws?.readyState!==1){l.wait=800;if(l.ws)this.retry(l,l.ws);this.open(l)}}
  close(){this.off=true;clearInterval(this.beat);for(const l of this.links){clearTimeout(l.timer);l.up=false;const w=l.ws;l.ws=null;try{w?.close()}catch{}}}
}
