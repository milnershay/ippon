"use strict";
// מנוע המשחק: חגורות, נושאים, בדיקת תשובות, ציור הדמויות, קול
const BELTS=[["לבנה",10,"#fff","#171532"],["צהובה",30,"#ffe14a","#171532"],["כתומה",60,"#ff8b1f","#171532"],["ירוקה",100,"#178a45","#fff"],["חומה",160,"#7a4020","#fff"],["שחורה",250,"#17171c","#fff"]];
const GIS=["#2b5be8","#e2312b","#169c57","#8d3fd0","#0c9aa6","#ec4c9a"];
const MAX=250;
const esc=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");

// נושאים: כל שחקן בוחר אחד, והשאלות מגיעות מהבחירות. המילים הן תחילת הכותרת של הקטגוריה.
const THEMES=[
  ["הפתעה",null],
  ["סביב העולם",["מדינה","עיר בירה","עיר ב","עיר שאירחה","אחת מ","נהר","אי$","ים,","מטבע","שפה$","הר ","אגם","מדבר$","אתר תיירות","חברת תעופה","נמל תעופה"]],
  ["ישראל ויהדות",["עיר בישראל","קיבוץ","ספר בתנ","זמר, זמרת או להקה מישראל","גן לאומי","מושב בישראל","שכונה","ראש ממשלה","נשיא מדינת","רמטכ","דמות מהתנ","שבט","חג,","חודש","משורר","ספורטאי או ספורטאית מישראל","סרט ישראלי","סדרה ישראלית","רשת חנויות","יחידה","שם של רחוב","יונק בר","קבוצת כדורגל או כדורסל","מאכל ישראלי"]],
  ["אוכל ושתייה",["פרי","ירק$","תבלין","גבינה","צורת פסטה","קוקטייל","קינוח","ממרח","משקה","מאכל","סוג לחם","סוג בשר","דגן","ממתק","סוג סלט","מסעדה","כלי מטבח"]],
  ["חיות וטבע",["גזע","ציפור","דג","דינוזאור","חרק","עץ$","פרח","חיה","חיית","זוחל","יונק","צמח","אבן חן","הר געש","גן לאומי"]],
  ["מדע וטכנולוגיה",["יסוד","ירח","מדען","עצם","שפת תכנות","קונסולת","יצרנית רכב","כוכב,","משימת חלל","המצאה","איבר","שריר","אתר, אפליקציה","חברת הייטק","צורה הנדסית","מושג","מחלה","מטוס","אבן חן"]],
  ["תרבות והיסטוריה",["מלחין","צייר","פילוסוף","דמות מהמית","מחזה","כלי נגינה","צבע","ריקוד","משורר","ספר ","דת,","אישיות","מנהיג","מלחמה","נשיא ארצות","ראש ממשלה","דמות מהתנ"]],
  ["מסך, מוזיקה ומשחקים",["דמות מעולם","דמות ממשפחת","דמות ממלחמת","דמות מסרט","סרט","סדר","פוקימון","משחק","להקת","קונסולת","שחקן או שחקנית","במאי","זמר","ז׳אנר","אלבום"]],
  ["ספורט",["קבוצת","ענף","אמנות לחימה","שחקן NBA","כדורגלן","טניסאי","ספורטאי","נהג","תחביב","שריר","עיר שאירחה"]],
  ["חיי היומיום",["דבר ","תירוץ","מכשיר","רהיט","כלי מטבח","כלי עבודה","כלי תחבורה","פריט לבוש","בד או","מקצוע","תחביב","חפץ","מותג","רשת חנויות","דגם","חלק במכונית","מסעדה","מחלה","חודש"]]
];
const LETTER=/ באות .׳$/;
const inTheme=(title,t)=>!THEMES[t][1]||THEMES[t][1].some(p=>p.endsWith("$")?title===p.slice(0,-1):title.startsWith(p));

const FIN={"ך":"כ","ם":"מ","ן":"נ","ף":"פ","ץ":"צ"};
const norm=s=>s.toLowerCase().replace(/[\u0591-\u05C7]/g,"").replace(/[ךםןףץ]/g,c=>FIN[c]).replace(/[^א-תa-z0-9+#]/g,"");
const loose=s=>s.replace(/יי/g,"י").replace(/וו/g,"ב").replace(/א(?=[^א])/g,(m,i)=>i?"":m);
const bank=QUESTIONS.map(([title,raw])=>{
  const exact=new Map(),soft=new Map(),list=[];
  raw.split("|").forEach((tier,t)=>tier.split(",").forEach(a=>{
    const forms=a.split("/"),e={name:forms[0],tier:t};list.push(e);
    for(const f of forms){const k=norm(f);if(!exact.has(k))exact.set(k,e);const l=loose(k);if(!soft.has(l))soft.set(l,e)}
  }));
  return{title,exact,soft,list};
});
// מילה מוכרת מקטגוריה אחרת היא לא שגיאת כתיב: "אוסטרליה" לא תהפוך ל"אוסטריה"
const known=new Set(["אוסטרליה","ניו זילנד","פיג'י"].map(norm));bank.forEach(q=>q.exact.forEach((_,k)=>known.add(k)));
function dist(a,b,max){
  if(Math.abs(a.length-b.length)>max)return 9;
  let p=[...Array(b.length+1).keys()];
  for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=c}
  return p[b.length];
}
function find(qi,text){
  const q=bank[qi],k=norm(text);if(!k)return null;
  for(const v of[k,k.replace(/^ה/,""),"ה"+k])if(v&&q.exact.has(v))return q.exact.get(v);
  const l=loose(k);
  for(const v of[l,l.replace(/^ה/,"")])if(v&&q.soft.has(v))return q.soft.get(v);
  if(k.length<5||known.has(k))return null;
  const max=k.length>=9?2:1;let best=9,hits=new Set;
  for(const[f,e]of q.exact){if(f.length<5)continue;const d=dist(k,f,max);if(d>max)continue;if(d<best){best=d;hits=new Set([e])}else if(d===best)hits.add(e)}
  return hits.size===1?[...hits][0]:null;
}

const STAND=["....hhhhh.....","...hhhhhhh....","...sshhhhh....","...esshhhh....","...ssssshh....","....ssss......","...ggggggg....","..gggsggggg...",".gggggsggggg..","sgg.gggggdgg..","ss..gggggd.gg.","....bbbbbb.ss.","....ggbggd....","....gggbgd....","...ggggggdd...","...ggg..gdd...","...ggg..ggd...","...gg....gd...","..sss...sss..."];
const THROW=["......hhhhh...",".....hhhhhhh..",".....sshhhhh..",".....esshhhh..",".....ssssshh..","s.....ssss....","sgg..gggggg...",".gggggggsggg..","..ggggggggsg..","....ggggggdg..","s.gggggggdd...","sggg.bbbbb....",".....ggbggd...","....gggggggd..","...gggg.gggd..","..ggg....gggd.",".ggg......ggd.",".gg........gd.","sss........sss"];
const shade=h=>"#"+[1,3,5].map(i=>Math.round(parseInt(h.substr(i,2),16)*.72).toString(16).padStart(2,"0")).join("");
const cache={};
function sprite(rows,gi,belt="#17171c",hair="#2a1a14",flip=false){
  const id=[rows===STAND,gi,belt,hair,flip].join();if(cache[id])return cache[id];
  const w=rows[0].length+2,h=rows.length+2,c=document.createElement("canvas");c.width=w;c.height=h;
  const x=c.getContext("2d"),col={h:hair,s:"#e9ae80",e:"#171532",g:gi,d:gi==="#ffffff"?"#c9cede":shade(gi),b:belt};
  const at=(r,q)=>{const v=rows[r-1]?.[q-1];return v&&v!=="."?v:""};
  if(flip){x.translate(w,0);x.scale(-1,1)}
  for(let r=0;r<h;r++)for(let q=0;q<w;q++){const v=at(r,q);
    if(v)x.fillStyle=col[v];else if(at(r-1,q)||at(r+1,q)||at(r,q-1)||at(r,q+1))x.fillStyle="#171532";else continue;
    x.fillRect(q,r,1,1)}
  return cache[id]=c.toDataURL();
}
const foeSprite=()=>sprite(STAND,"#ffffff","#e2312b","#5a3a22",true);
const beltTag=t=>`<span class="belt" style="background:${BELTS[t][2]};color:${BELTS[t][3]}">${BELTS[t][0]}</span>`;

let ac,sound=true;
const wake=()=>{try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume()}catch{}};
function beep(f,d=.08,type="square",v=.05,to=f){
  if(!sound||!ac)return;
  try{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(ac.destination);o.start();o.stop(t+d)}catch{}
}
