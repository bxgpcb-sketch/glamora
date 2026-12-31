import { db, authApi } from "./fb.js";
import DEFAULTS from "./default-config.json";
const APP=window.GlamoraAndroid||null; // present only inside the Android app

const STAFF=[{id:"tina",name:"Tina G",role:"Coafor",color:"var(--tina)"},{id:"mymy",name:"Mymy C",role:"Cosmetică",color:"var(--mymy)"},{id:"irina",name:"Irina B",role:"Manichiură",color:"var(--irina)"}];
const DURS=[15,30,45,60,75,90,105,120,150,180,210,240];
const STEP=15;
const ICON={
  call:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
  sms:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  wa:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9c0 3 3 6 6 6l1-1.5-2-1-1 1c-1-.4-2-1.4-2.5-2.5l1-1-1-2z"/></svg>',
  copy:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  cal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  today:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  out:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/></svg>',
  user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>'};
const S={db:null,date:todayStr(),appts:[],clients:[],services:[],hours:{start:"09:00",end:"20:00"},unsubAppts:null,needScroll:true};
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function pad(n){return String(n).padStart(2,"0")}
function ymd(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())}
function todayStr(){return ymd(new Date())}
function toMin(t){const[h,m]=(t||"0:0").split(":").map(Number);return h*60+m}
function toTime(m){return pad(Math.floor(m/60))+":"+pad(m%60)}
function durLabel(m){const h=Math.floor(m/60),r=m%60;return h?(h+" h"+(r?" "+r:"")):m+" min"}
function shiftDate(s,n){const d=new Date(s+"T12:00:00");d.setDate(d.getDate()+n);return ymd(d)}
function fmtDate(s,opt){return new Date(s+"T12:00:00").toLocaleDateString("ro-RO",opt||{weekday:"long",day:"numeric",month:"long"})}
function relDay(s){const t=todayStr();return s===t?"Azi":s===shiftDate(t,1)?"Mâine":s===shiftDate(t,-1)?"Ieri":fmtDate(s,{year:"numeric"})}
/* Cifrele unui număr. Dacă în fața unui număr românesc de 10 cifre (07…, 02…, 03…) a rămas o cifră din nume
   (ex. „Ecaterina 2 0712…” salvat ca „2 0712…”), cifra în plus se ignoră. */
function digits(p){const d=String(p||"").replace(/\D/g,"");
  if(d.length>10&&!String(p).trim().startsWith("+")&&!d.startsWith("40")&&!d.startsWith("00")&&d.slice(-10).startsWith("0"))return d.slice(-10);
  return d}
function ppm(){return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ppm"))||2.4}
function toast(msg){const t=$("#toast");t.textContent=msg;t.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(()=>t.hidden=true,2200)}
function staffName(id){return (STAFF.find(s=>s.id===id)||{}).name||id}
/* "Maria Pop 0744 123 456" -> {name:"Maria Pop", phone:"0744 123 456"} */
/* "Ecaterina 2 0712 345 678" -> {name:"Ecaterina 2", phone:"0712 345 678"}: cifrele dinaintea unui număr valid rămân în nume. */
function goodPhone(t){const d=t.replace(/\D/g,"");return (/^0\d{9}$/.test(d))||(/^(\+|00|40)/.test(t)&&d.length>=11&&d.length<=15)}
/* Numerele copiate din Contacte / Telefon pe iPhone vin cu caractere invizibile (‭…‬) și spații speciale: le curățăm. */
function cleanInput(v){return String(v||"").replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g,"").replace(/[\u00A0\u2007\u202F]/g," ").replace(/[()]/g," ").replace(/\s+/g," ").trim()}
function splitClient(v){v=cleanInput(v);const m=v.match(/^(.*?)[\s,;-]*((?:\+?\d[\d\s.\-]{5,}\d))$/);
  if(!m)return {name:v,phone:""};
  let name=m[1],ph=m[2];
  const parts=ph.split(/\s+/).filter(Boolean); // fără lookbehind: iPhone-urile mai vechi nu-l înțeleg
  if(!goodPhone(ph.replace(/[\s.\-]/g,"")))for(let i=1;i<parts.length;i++){const rest=parts.slice(i).join(" ");
    if(goodPhone(rest.replace(/[\s.\-]/g,""))){name=(name+" "+parts.slice(0,i).join(" "));ph=rest;break}}
  return {name:name.trim(),phone:ph.trim()}}
function isBlock(name){const n=String(name||"").trim().toLowerCase();return S.services.some(s=>s.block&&s.name.toLowerCase()===n)||n==="pauză"||n==="pauza"||n==="ocupat"}
/* Mesajele către cliente. Se pot schimba aici; aplicația Android le citește din config/salon.templates. */
const TPL_VERSION=2;
const TEMPLATES={
  confirm:"Buna ziua, {zi} {data} la {ora} aveti programare la Salon Vintage piata Mihail Kogalniceanu nr. 6 bl. I2 sc. D ap. 46 zona muzeului de istorie. Va asteptam!",
  remind:"Buna ziua, {zi} {data} la {ora} aveti programare la Salon Vintage piata Mihail Kogalniceanu nr. 6 bl. I2 sc. D ap. 46 zona muzeului de istorie. Va asteptam!",
  remind10:"Buna ziua, {zi} {data} la {ora} aveti programare la Salon Vintage piata Mihail Kogalniceanu nr. 6 bl. I2 sc. D ap. 46 zona muzeului de istorie. Raspundeti cu 1 pentru confirmare sau 0 pentru anulare. Va asteptam!"};
const ZILE=["duminica","luni","marti","miercuri","joi","vineri","sambata"];
/* {zi}: „astazi” / „maine” dacă mesajul pleacă în ziua programării sau cu o zi înainte, altfel ziua săptămânii. */
function dayWord(date){const t=new Date(todayStr()+"T12:00:00"),d=new Date(date+"T12:00:00"),n=Math.round((d-t)/864e5);
  return n===0?"astazi":n===1?"maine":ZILE[d.getDay()]}
function fillTpl(t,a){const d=new Date((a.date||todayStr())+"T12:00:00");
  return t.replace(/\{zi\}/g,dayWord(a.date||todayStr())).replace(/\{data\}/g,pad(d.getDate())+"."+pad(d.getMonth()+1)+"."+d.getFullYear())
    .replace(/\{ora\}/g,a.start||"").replace(/\{nume\}/g,a.client||"").replace(/\{lucratoare\}/g,staffName(a.staff))
    .replace(/\{serviciu\}/g,a.service||"")}
function confirmation(a){return fillTpl(TEMPLATES.confirm,a)}
function reminder(a){return fillTpl(TEMPLATES.remind,a)}
function detailed(a){return fillTpl(TEMPLATES.remind10,a)}
function clientLine(a){return a.phone?`${a.client} ${a.phone}`:(a.client||"")}
function intl(phone){let d=digits(phone);if(String(phone).trim().startsWith("+"))return d;if(d.startsWith("00"))return d.slice(2);if(d.startsWith("0"))return "40"+d.slice(1);return d}
const STATUSES=[["acceptata","Acceptată"],["confirmata","Confirmată"],["anulata","Anulată"]];
function statusLabel(k){return (STATUSES.find(x=>x[0]===k)||STATUSES[0])[1]}
function durOptions(sel){const list=DURS.includes(Number(sel))?DURS:[...DURS,Number(sel)].sort((a,b)=>a-b);return list.map(d=>`<option value="${d}" ${d===Number(sel)?"selected":""}>${durLabel(d)}</option>`).join("")}
async function copyText(t){try{await navigator.clipboard.writeText(t);toast("Text copiat")}catch(e){toast("Nu s-a putut copia")}}
function lockScroll(on){document.body.style.overflow=on?"hidden":""}

/* ---------- calendar picker ---------- */
function openCalendar(current,onPick){
  const m=$("#calModal");let view=new Date(current+"T12:00:00");view.setDate(1);
  const draw=()=>{const y=view.getFullYear(),mo=view.getMonth();
    const first=(new Date(y,mo,1).getDay()+6)%7,days=new Date(y,mo+1,0).getDate(),t=todayStr();
    let cells=["L","Ma","Mi","J","V","S","D"].map(d=>`<div class="wd">${d}</div>`).join("");
    for(let i=0;i<first;i++)cells+="<div></div>";
    for(let d=1;d<=days;d++){const s=y+"-"+pad(mo+1)+"-"+pad(d),dow=(first+d-1)%7;
      cells+=`<button type="button" data-d="${s}" class="${s===current?"sel":""} ${s===t?"today":""} ${dow===6?"sun":""}">${d}</button>`}
    m.innerHTML=`<div class="sheet fit" role="dialog" aria-modal="true" aria-label="Calendar"><div class="cal">
      <div class="cal-head">
        <button type="button" class="btn icon" data-nav="-12" aria-label="Anul anterior">«</button>
        <button type="button" class="btn icon" data-nav="-1" aria-label="Luna anterioară">‹</button>
        <div class="m">${view.toLocaleDateString("ro-RO",{month:"long",year:"numeric"})}</div>
        <button type="button" class="btn icon" data-nav="1" aria-label="Luna următoare">›</button>
        <button type="button" class="btn icon" data-nav="12" aria-label="Anul următor">»</button>
      </div>
      <div class="cal-grid">${cells}</div>
      <div class="cal-foot"><button type="button" class="btn" id="calClose">Închide</button><button type="button" class="btn primary" id="calToday">Azi</button></div>
    </div></div>`;
    m.querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>{view.setMonth(view.getMonth()+Number(b.dataset.nav));draw()});
    m.querySelectorAll("[data-d]").forEach(b=>b.onclick=()=>{close();onPick(b.dataset.d)});
    $("#calClose").onclick=close;$("#calToday").onclick=()=>{close();onPick(todayStr())}};
  const close=()=>{m.hidden=true;m.innerHTML="";if($("#modal").hidden)lockScroll(false)};
  m.onclick=e=>{if(e.target===m)close()};
  draw();m.hidden=false;lockScroll(true);
}

/* ---------- agenda ---------- */
/* Program salon: săptămânile alternează dimineața / după-amiaza (luni 12.10.2026 = dimineața).
   Sâmbăta 09:00–18:00, duminica 09:00–14:00. În afara programului rândurile sunt gri, dar se pot face programări. */
const GRID=["05:00","23:00"]; // rândurile din afara programului sunt gri, dar se pot folosi oricând
const SCHEDULE={ref:"2026-10-12",morning:["08:00","14:00"],afternoon:["14:00","20:00"],sat:["09:00","18:00"],sun:["09:00","14:00"]};
function workRange(ds){const d=new Date(ds+"T12:00:00"),dow=d.getDay();
  if(dow===6)return SCHEDULE.sat.map(toMin);if(dow===0)return SCHEDULE.sun.map(toMin);
  const mon=new Date(d);mon.setDate(d.getDate()-((dow+6)%7));
  const weeks=Math.round((mon-new Date(SCHEDULE.ref+"T12:00:00"))/(7*864e5));
  return (((weeks%2)+2)%2===0?SCHEDULE.morning:SCHEDULE.afternoon).map(toMin)}
function workLabel(ds){const [a,b]=workRange(ds);return toTime(a)+"–"+toTime(b-15)}
/* Agenda arată 08:00–20:00; dacă în ziua respectivă e o programare mai devreme sau mai târziu, se extinde până la ea. */
function dayRange(){let s=toMin(GRID[0]),e=toMin(GRID[1]);
  for(const a of S.appts){const m=toMin(a.start);if(isNaN(m))continue;s=Math.min(s,Math.floor(m/60)*60);e=Math.max(e,Math.min(24*60,Math.ceil((m+(a.dur||30))/60)*60))}
  return [s,e]}
/* Programări care se suprapun la aceeași colegă (ex. o clientă așteaptă vopseaua, alta e pe scaun):
   se pun una lângă alta, ca să se vadă amândouă. Întoarce id -> {lane, n}. */
function laneLayout(list){const out=new Map();
  const items=list.map(a=>({id:a.id,s:toMin(a.start),e:toMin(a.start)+Math.max(STEP,a.dur||30)})).filter(x=>!isNaN(x.s)).sort((x,y)=>x.s-y.s||y.e-x.e);
  let group=[],ends=[],groupEnd=-1;
  const flush=()=>{const n=ends.length;group.forEach(g=>out.set(g.id,{lane:g.lane,n}));group=[];ends=[]};
  for(const it of items){if(it.s>=groupEnd)flush();
    let lane=ends.findIndex(e=>e<=it.s);if(lane<0){lane=ends.length;ends.push(it.e)}else ends[lane]=it.e;
    it.lane=lane;group.push(it);groupEnd=Math.max(groupEnd,it.e)}
  flush();return out}
function renderGrid(){
  const [start,end]=dayRange(),k=ppm(),H=(end-start)*k,[ws,we]=workRange(S.date);
  let html="";
  const laneMap={},widths=STAFF.map(st=>{const L=laneLayout(S.appts.filter(a=>a.staff===st.id));laneMap[st.id]=L;
    return 205});
  for(const st of STAFF)html+=`<div class="colhead" style="border-bottom-color:${st.color}"><span class="nm">${esc(st.name)}</span><span class="rl">${esc(st.role)}</span></div>`;
  const d=new Date(),nowM=d.getHours()*60+d.getMinutes();
  for(const st of STAFF){let c=`<div class="col" style="height:${H}px" data-staff="${st.id}">`;
    for(let m=start;m<end;m+=STEP)c+=`<button class="slot${m%60===0?" hour":""}${m<ws||m>=we?" off":""}" style="top:${(m-start)*k}px;height:${STEP*k}px;${m===start?"border-top:0":""}" data-t="${toTime(m)}" aria-label="Programare nouă la ${st.name}, ${toTime(m)}">${toTime(m)}</button>`;
    if(S.date===todayStr()&&nowM>=start&&nowM<=end)c+=`<div class="now" style="top:${(nowM-start)*k}px"></div>`;
    const lanes=laneMap[st.id];
    for(const a of S.appts.filter(a=>a.staff===st.id)){const top=(toMin(a.start)-start)*k+1,h=Math.max(STEP*k-2,(a.dur||30)*k-2);
      const ln=lanes.get(a.id)||{lane:0,n:1};
      const blk=isBlock(a.service);
      const st2=blk?"":(a.status&&a.status!=="acceptata"?" st-"+a.status:"");
      const mark=blk?"":a.status==="confirmata"?"✓ ":a.status==="anulata"?"✕ ":a.confirmRequestedAt?"⏳ ":"";
      const title=blk?(a.service||"Ocupat")+(a.client?" · "+a.client:""):(a.client||"Fără nume");
      const svcTxt=!blk&&a.service?a.service:"";
      const size=h<40?"tiny":h<70?"short":"long";
      const note=String(a.note||"").trim(),ntTxt=note?`<span class="nt">✎ ${esc(note)}</span>`:"";
      const body=size==="tiny"
        ?`<span class="row1"><span class="n">${mark}${esc(title)}</span>${svcTxt?`<span class="s">${esc(svcTxt)}</span>`:""}${ntTxt}</span>`
        :`<span class="n">${mark}${esc(title)}</span>${svcTxt?`<span class="s">${esc(svcTxt)}</span>`:""}${ntTxt}${size==="long"?`<span class="t">${esc(a.start)}–${toTime(toMin(a.start)+(a.dur||30))}</span>`:""}`;
      /* suprapuse: în cascadă, fiecare următoare puțin mai la dreapta, deasupra; din cea de dedesubt rămâne o fâșie cu numele */
      const off=ln.n>1?(ln.n===2?64:Math.max(40,Math.floor(80/(ln.n-1)))):0,under=ln.n>1&&ln.lane<ln.n-1;
      const pos=ln.n>1?`left:${50+ln.lane*off}px;z-index:${2+ln.lane};--vis:${off-10}px;`:"";
      c+=`<button class="appt ${size}${blk?" block":""}${st2}${ln.n>1&&ln.lane>0?" casc":""}${under?" under":""}" data-id="${esc(a.id)}" style="top:${top}px;height:${h}px;${pos}border-left-color:${st.color}">${body}</button>`}
    html+=c+`</div>`}
  const g=$("#grid");g.innerHTML=html;
  g.style.gridTemplateColumns=widths.map(w=>`minmax(${w}px,1fr)`).join(" ");g.style.minWidth=widths.reduce((x,y)=>x+y,0)+"px";
  g.querySelectorAll(".slot").forEach(b=>b.onclick=()=>openAppt(null,{staff:b.parentElement.dataset.staff,start:b.dataset.t}));
  g.querySelectorAll(".appt").forEach(b=>b.onclick=()=>openAppt(S.appts.find(a=>a.id===b.dataset.id)));
  $("#dateLabel").textContent=fmtDate(S.date);
  {const r=relDay(S.date);$("#dateSub").textContent=(/^\d{4}$/.test(r)?"":r+" · ")+workLabel(S.date)+" · "+S.appts.length+" prog."}
  if(S.needScroll){S.needScroll=false;const sc=$("#scroller");
    const target=S.date===todayStr()&&nowM>ws&&nowM<we?nowM-30:ws;
    sc.scrollTop=Math.max(0,(target-start)*k);centerMyColumn()}
}
/* permission-denied: refresh the sign-in token once and resubscribe; if it persists, say what to check */
let deniedRetry=0;
async function dataError(e,what){
  if(e&&e.code==="permission-denied"&&deniedRetry<1){deniedRetry++;
    try{await authApi.refresh()}catch(x){}
    stopData();startData();return}
  const n=$("#dbNotice");n.hidden=false;
  n.textContent=e&&e.code==="permission-denied"
    ?"Baza de date refuză accesul (permission-denied). Verifică în Firebase → Firestore Database → Rules că regulile Glamora sunt publicate, apoi deschide din nou aplicația."
    :what+" nu s-a încărcat ("+(e&&e.code)+"). Verifică internetul și încearcă din nou.";
}
/* open on the signed-in colleague's column (centred) */
function centerMyColumn(){const i=STAFF.findIndex(x=>x.id===S.profile?.staff);if(i<0)return;
  const sc=$("#scroller");if(!sc)return;const h=document.querySelectorAll("#grid .colhead")[i];if(!h)return;
  sc.scrollLeft=Math.max(0,Math.min(sc.scrollWidth-sc.clientWidth,h.getBoundingClientRect().left-sc.getBoundingClientRect().left+sc.scrollLeft+h.offsetWidth/2-sc.clientWidth/2))}
/* Programările se țin în memorie pentru o fereastră de zile (1 în urmă, 4 înainte),
   ca trecerea de la o zi la alta să fie instantă. Fereastra se mută când te apropii de margine. */
const WIN_BACK=1,WIN_FWD=4; // fereastră mică: fiecare deschidere a aplicației citește mai puține programări (cota zilnică Firestore)
function showDay(){S.appts=(S.allAppts||[]).filter(a=>a.date===S.date);renderGrid()}
function subscribeDay(){
  const c=S.date,from=shiftDate(c,-WIN_BACK),to=shiftDate(c,WIN_FWD);
  if(S.unsubAppts){S.unsubAppts();S.unsubAppts=null}
  S.win={from,to};S.needScroll=true;showDay();if(!S.db)return;
  S.unsubAppts=S.db.collection("appointments").where("date",">=",from).where("date","<=",to).onSnapshot(snap=>{
    S.allAppts=snap.docs.map(d=>({id:d.id,...d.data()}));showDay();
    if(APP&&S.profile?.staff)S.allAppts.filter(x=>x.needsConfirm===S.profile.staff).forEach(x=>{try{APP.newAppointment(x.id)}catch(e){}})},e=>dataError(e,"Agenda"));
}
function goDate(d){S.date=d;
  const w=S.win;
  if(S.db&&w&&d>=w.from&&d<=w.to){S.needScroll=true;showDay();return} // already loaded: instant
  subscribeDay()}
$("#prevDay").onclick=()=>goDate(shiftDate(S.date,-1));
$("#nextDay").onclick=()=>goDate(shiftDate(S.date,1));
$("#dateBtn").onclick=()=>openCalendar(S.date,goDate);
$("#newBtn").onclick=()=>{const d=new Date(),nm=Math.ceil((d.getHours()*60+d.getMinutes())/STEP)*STEP,[s,e]=workRange(S.date);
  openAppt(null,{staff:S.profile?.staff||"tina",start:toTime(S.date===todayStr()&&nm>s&&nm<e?nm:s)})};

/* ---------- menu ---------- */
$("#menuBtn").onclick=()=>{const dr=$("#drawer");
  const me=S.profile||{};
  dr.innerHTML=`<nav class="drawer" aria-label="Meniu"><h2>Glamora</h2><p class="sub">Salon Vintage · Piatra Neamț</p>
    <div class="who"><b>${esc(me.staff?staffName(me.staff):(me.name||"Cont"))}</b><span>${esc(S.user?.email||"")}</span></div>
    <button class="item" id="mToday">${ICON.today}Mergi la azi</button>
    <button class="item" id="mCal">${ICON.cal}Alege data</button>
    <button class="item" id="mRem">${ICON.sms}Reamintiri pentru mâine</button>
    <button class="item" id="mClients">${ICON.user}Caută clientă</button>
    <button class="item" id="mAcc">${ICON.user}Detalii cont</button>
    <button class="item" id="mImp">${ICON.cal}Importă din CityBPM</button>
    ${APP?`<button class="item" id="mSms">${ICON.sms}SMS automate</button>`:""}
    ${!APP&&/android/i.test(navigator.userAgent)?`<a class="item" href="./glamora-sms.apk" download="glamora-sms.apk" style="display:flex;align-items:center;gap:12px;min-height:52px;padding:0 10px;border-radius:12px;font-size:16px;font-weight:600">${ICON.sms}Descarcă Glamora SMS</a>`:""}
    <span style="flex:1"></span>
    <button class="item danger-item" id="mOut">${ICON.out}Deconectare</button>
    <button class="btn" id="mClose">Închide</button></nav>`;
  dr.hidden=false;
  const close=()=>{dr.hidden=true;dr.innerHTML=""};
  dr.onclick=e=>{if(e.target===dr)close()};
  $("#mClose").onclick=close;
  $("#mToday").onclick=()=>{close();goDate(todayStr())};
  $("#mCal").onclick=()=>{close();openCalendar(S.date,goDate)};
  $("#mClients").onclick=()=>{close();openClients()};
  $("#mRem").onclick=()=>{close();openReminders(shiftDate(todayStr(),1))};
  $("#mAcc").onclick=()=>{close();openAccount()};
  $("#mImp").onclick=()=>{close();openImport()};
  if(APP)$("#mSms").onclick=()=>{close();openSmsSettings()};
  let armedOut=false;$("#mOut").onclick=async()=>{if(!armedOut){armedOut=true;$("#mOut").lastChild.textContent="Apasă din nou pentru deconectare";return}
    close();if(APP)try{APP.clearSession()}catch(e){}await authApi.signOut()};
};

/* ---------- appointment sheet ---------- */
function timeOptions(sel){const s=toMin("05:00"),e=toMin("23:00");let o="";
  for(let m=s;m<e;m+=STEP)o+=`<option ${toTime(m)===sel?"selected":""}>${toTime(m)}</option>`;
  if(sel&&(toMin(sel)<s||toMin(sel)>=e))o=`<option selected>${sel}</option>`+o;return o}
function openAppt(a,pre){
  const isNew=!a;a=a||{date:S.date,staff:pre.staff,start:pre.start,dur:30,client:"",phone:"",service:"",note:""};
  let staff=a.staff,date=a.date;
  const m=$("#modal");
  m.innerHTML=`<div class="sheet compact" role="dialog" aria-modal="true" aria-labelledby="mTitle">
    <div class="sheet-head"><h2 id="mTitle">${isNew?"Programare nouă":"Programare"}</h2>
      <button type="button" class="btn ghost icon" id="xBtn" aria-label="Închide">✕</button></div>
    <div class="sheet-body">
    <form class="cform" id="apForm" autocomplete="off">
      <div class="trio">
        <div class="field"><span class="lbl">Data</span><button type="button" class="pick" id="fDate"></button></div>
        <div class="field"><label for="fStart">Ora</label><select id="fStart">${timeOptions(a.start)}</select></div>
        <div class="field"><label for="fDur">Durată</label><select id="fDur">${durOptions(a.dur||30)}</select></div>
      </div>
      <div class="field"><span class="lbl">Lucrătoare</span><div class="staffpick" id="fStaff">${STAFF.map(s=>`<button type="button" data-id="${s.id}" aria-pressed="${s.id===staff}" style="border-bottom-color:${s.color}">${s.name}</button>`).join("")}</div></div>
      <div class="field"><span class="lbl">Serviciu</span><button type="button" class="pick" id="fSvc"></button></div>
      <div class="field"><span class="lbl">Status</span><div class="stpick" id="fStatus">${STATUSES.map(([k,l])=>`<button type="button" class="st-${k}" data-s="${k}" aria-pressed="${k===(a.status||"acceptata")}">${l}</button>`).join("")}</div></div>
      <div class="field"><label for="fClient">Clientă și telefon</label>
        <div style="position:relative" id="cliField"><input id="fClient" value="${esc(clientLine(a))}" placeholder="Ex: Maria Pop 0744 123 456" autocapitalize="words" role="combobox" aria-expanded="false" aria-controls="cliList">
        <div class="combo-list up" id="cliList" hidden></div></div>
        <div class="crow" id="contact"><a class="call" id="cCall" href="#">${ICON.call}Sună</a><a class="sms" id="cSms" href="#">${ICON.sms}SMS</a><a class="smsd" id="cSmsD" href="#">${ICON.sms}SMS detaliat</a><a class="wa" id="cWa" href="#" target="_blank" rel="noopener">${ICON.wa}WhatsApp</a></div></div>
      <div class="field"><label for="fNote">Notițe</label><input id="fNote" value="${esc(a.note)}" placeholder="Opțional"></div>
      <div class="warn" id="fWarn" hidden></div>
    </form>
    </div>
    <div class="sheet-foot">
      ${isNew?"":`<button type="button" class="btn danger" id="delBtn">Șterge</button>`}
      <button type="button" class="btn" id="cancelBtn">Renunță</button>
      <button type="submit" form="apForm" class="btn primary" id="saveBtn">Salvează</button>
    </div></div>`;
  m.hidden=false;lockScroll(true);
  const f=id=>m.querySelector(id);

  /* date */
  const showDate=()=>{f("#fDate").textContent=fmtDate(date,{weekday:"short",day:"numeric",month:"short"}).replace(/\./g,"")};showDate();
  f("#fDate").onclick=()=>openCalendar(date,d=>{date=d;showDate();check();updContact()});

  /* staff */
  f("#fStaff").querySelectorAll("button").forEach(b=>b.onclick=()=>{staff=b.dataset.id;f("#fStaff").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));
    const cur=svcIn.value.trim().toLowerCase();if(cur&&!isBlock(cur)&&!S.services.some(s=>s.staff===staff&&s.name.toLowerCase()===cur))svcIn.value="";showSvc();
    check();updContact()});

  /* searchable service list */
  const svcIn={value:a.service||""};
  const showSvc=()=>{const b=f("#fSvc");b.textContent=svcIn.value||"Alege serviciul";b.style.color=svcIn.value?"":"var(--muted)";b.style.fontWeight=svcIn.value?"600":"400";b.style.textTransform="none"};showSvc();
  f("#fSvc").onclick=()=>openServicePicker(staff,svcIn.value,s=>{svcIn.value=s.name;if(s.dur)f("#fDur").innerHTML=durOptions(s.dur);showSvc();check();updContact()});

  /* contact buttons */
  /* Dacă s-a scris doar numele unei cliente cunoscute, numărul ei se ia din lista de cliente. */
  const knownPhone=name=>{const n=fold(name).trim();if(!n)return "";
    const hit=S.clients.filter(c=>fold(c.name).trim()===n||(c.alias||[]).some(x=>fold(x).trim()===n));
    return hit.length===1?hit[0].phone||"":""};
  const current=()=>{const sc=splitClient(f("#fClient").value);if(!digits(sc.phone))sc.phone=knownPhone(sc.name);
    return {...sc,date,start:f("#fStart").value,staff,service:svcIn.value.trim()}};
  const updContact=()=>{const c=current(),ok=digits(c.phone).length>=6;f("#contact").setAttribute("aria-disabled",String(!ok));if(!ok)return;
    const msg=reminder({client:c.name,date:c.date,start:c.start,staff:c.staff,service:c.service});
    f("#cCall").href="tel:"+digits(c.phone);
    f("#cSms").href="sms:"+digits(c.phone)+"?&body="+encodeURIComponent(msg);
    f("#cSmsD").href="sms:"+digits(c.phone)+"?&body="+encodeURIComponent(detailed({client:c.name,date:c.date,start:c.start,staff:c.staff,service:c.service}));
    f("#cWa").href="https://wa.me/"+intl(c.phone)+"?text="+encodeURIComponent(msg)};
  f("#fClient").addEventListener("input",updContact);f("#fStart").addEventListener("change",updContact);

  /* client suggestions: saved clients + imported phone contacts */
  const cliIn=f("#fClient"),cliList=f("#cliList");
  const closeCli=()=>{cliList.hidden=true;cliIn.setAttribute("aria-expanded","false")};
  const drawCli=()=>{const q=cliIn.value.trim();if(q.length<2){closeCli();return}
    const hits=searchPeople(q,8);if(!hits.length){closeCli();return}
    cliList.innerHTML=hits.map((p,i)=>`<button type="button" data-i="${i}">${esc(p.name)}<span class="num">${esc(p.phone)}</span></button>`).join("");
    cliList.querySelectorAll("button").forEach(b=>b.onclick=()=>{const p=hits[+b.dataset.i];cliIn.value=p.phone?p.name+" "+p.phone:p.name;closeCli();updContact()});
    cliList.hidden=false;cliIn.setAttribute("aria-expanded","true")};
  cliIn.addEventListener("input",drawCli);
  m.onpointerdown=e=>{const c=f("#cliField");if(c&&!c.contains(e.target))closeCli()};

  /* status */
  let status=a.status||"acceptata";
  f("#fStatus").querySelectorAll("button").forEach(b=>b.onclick=()=>{status=b.dataset.s;f("#fStatus").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b))});
  /* remember what was sent (existing appointments only) */
  if(!isNew){const now=()=>new Date().toISOString(),ref=()=>S.db.collection("appointments").doc(a.id);
    f("#cSms").addEventListener("click",()=>ref().update({remindedAt:now(),remindedVia:"sms"}).catch(()=>{}));
    f("#cSmsD").addEventListener("click",()=>ref().update({confirmRequestedAt:now(),confirmRequestedVia:"manual",phoneKey:digits(current().phone).slice(-9)}).catch(()=>{}));
    f("#cWa").addEventListener("click",()=>ref().update({remindedAt:now(),remindedVia:"wa"}).catch(()=>{}));}

  /* overlap check */
  const check=()=>{const s=toMin(f("#fStart").value),e=s+(Number(f("#fDur").value)||30);
    const clash=(date===S.date?S.appts:[]).find(x=>x.id!==a.id&&x.staff===staff&&x.status!=="anulata"&&toMin(x.start)<e&&toMin(x.start)+(x.dur||30)>s);
    const w=f("#fWarn");w.hidden=!clash;if(clash)w.textContent=`Se suprapune cu ${clash.client} (${clash.start}) la ${staffName(staff)}.`};
  ["#fStart","#fDur"].forEach(id=>f(id).addEventListener("change",check));check();updContact();

  if(!isNew){let armed=false;f("#delBtn").onclick=async()=>{if(!armed){armed=true;f("#delBtn").textContent="Sigur?";return}
      try{await S.db.collection("appointments").doc(a.id).delete();close();toast("Programare ștearsă")}catch(e){toast("Nu s-a putut șterge ("+e.code+")")}}}
  f("#cancelBtn").onclick=close;f("#xBtn").onclick=close;
  f("#apForm").onsubmit=async e=>{e.preventDefault();if(!S.db){toast("Salvarea nu e disponibilă aici");return}
    const cp=splitClient(f("#fClient").value);if(!digits(cp.phone))cp.phone=knownPhone(cp.name);
    if(!cp.name&&!isBlock(svcIn.value)){f("#fClient").focus();toast("Scrie numele clientei");return}
    const now=new Date().toISOString();
    const data={date,staff,start:f("#fStart").value,dur:Number(f("#fDur").value)||30,
      client:cp.name,phone:cp.phone,phoneKey:digits(cp.phone).slice(-9),service:svcIn.value.trim(),status,note:f("#fNote").value.trim(),updatedAt:now,createdAt:a.createdAt||now};
    const mineHere=APP&&S.profile?.staff===staff; // salvată chiar din aplicația ei: pleacă pe loc
    const auto=isNew&&digits(data.phone).length>=6&&!isBlock(data.service)&&S.autoSms&&S.autoSms[staff]&&(mineHere||phoneAlive(staff));
    if(auto)data.needsConfirm=staff;
    f("#saveBtn").disabled=true;
    try{let id=a.id;if(isNew)id=(await S.db.collection("appointments").add(data)).id;else{const {id:_omit,...prev}=a;await S.db.collection("appointments").doc(a.id).set({...prev,...data})}
      await saveClient(data).catch(()=>{});if(data.date!==S.date)goDate(data.date);
      if(auto){close();
        if(APP&&S.profile?.staff===staff){try{APP.newAppointment(id)}catch(e){}toast("Salvată · SMS de confirmare trimis automat")}
        else toast("Salvată · SMS-ul pleacă automat de pe telefonul lui "+staffName(staff));return}
      if(isNew&&digits(data.phone).length>=6&&!isBlock(data.service)){showAccepted(id,data,S.autoSms&&S.autoSms[staff]&&!mineHere?phoneWarn(staff):"");return}
      close();toast("Programare salvată")}
    catch(err){f("#saveBtn").disabled=false;toast(err.code==="permission-denied"?"Nu ai drept de modificare":"Nu s-a salvat ("+err.code+")")}};
  function close(){m.hidden=true;m.innerHTML="";lockScroll(false)}
}
document.addEventListener("keydown",e=>{if(e.key!=="Escape")return;
  for(const id of ["#calModal","#drawer","#modal"]){const el=$(id);if(!el.hidden){el.hidden=true;el.innerHTML="";break}}});

async function saveClient(d){const key=digits(d.phone);if(key.length<6)return;
  const ex=S.clients.find(c=>c.id===key);
  if(ex&&(fold(ex.name)===fold(d.client)||(ex.alias||[]).some(n=>fold(n)===fold(d.client))))return;
  await S.db.collection("clients").doc(key).set({name:d.client,phone:d.phone,createdAt:ex?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()});
  const alias=ex?[ex.name,...(ex.alias||[])].filter(n=>n&&fold(n)!==fold(d.client)):[];
  await S.db.appendToList("clientIndex/recent","list",{i:key,n:d.client,p:d.phone,a:alias}).catch(()=>{})}
/* Lista de cliente se ține în câteva documente-index (nu câte un document citit pentru fiecare clientă),
   ca deschiderea aplicației să coste câteva citiri, nu mii. */
/* O clientă poate avea alt nume în lista de cliente decât în programări (ex. „Laura APIA” vs. numele complet).
   Numele principal = cel din cea mai recentă programare; celelalte rămân ca „alias” și se găsesc la căutare. */
const IDX_VERSION=2;
async function rebuildClientIndex(){
  const [cs,as]=await Promise.all([S.db.collection("clients").get(),S.db.collection("appointments").get()]);
  const by=new Map();
  const add=(k,name,phone,when)=>{name=String(name||"").trim();if(k.length<6)return;
    let e=by.get(k);if(!e){e={i:k,p:phone||"",names:new Map()};by.set(k,e)}
    if(!e.p&&phone)e.p=phone;if(!name)return;
    const f=fold(name),cur=e.names.get(f);if(!cur||when>cur.when)e.names.set(f,{name,when})};
  cs.docs.forEach(d=>{const x=d.data();add(d.id,x.name,x.phone,x.source==="citybpm"?"0":String(x.updatedAt||"0").replace("T",""))});
  as.docs.forEach(d=>{const x=d.data();if(isBlock(x.service))return;add(digits(x.phone),x.client,x.phone,(x.date||"")+(x.start||""))});
  const all=[...by.values()].map(e=>{const ns=[...e.names.values()].sort((a,b)=>b.when.localeCompare(a.when));
    return {i:e.i,n:ns[0]?ns[0].name:"",p:e.p,a:ns.slice(1).map(x=>x.name)}});
  const at=new Date().toISOString(),items=[];
  for(let k=0;k*1200<all.length||k===0;k++)items.push({path:"clientIndex/c"+k,data:{list:all.slice(k*1200,(k+1)*1200),at,v:IDX_VERSION}});
  items.push({path:"clientIndex/recent",data:{list:[],at}});
  await S.db.batchSet(items);return all.length}

/* ---------- service picker: search box on top, list right under it (stays above the phone keyboard) ---------- */
function openServicePicker(staff,current,onPick){
  const m=$("#calModal");
  m.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="spTitle">
    <div class="sheet-head"><h2 id="spTitle">Serviciu · ${esc(staffName(staff))}</h2><button type="button" class="btn ghost icon" id="spX" aria-label="Închide">✕</button></div>
    <div style="padding:12px 16px 8px"><input id="spQ" class="search" type="search" placeholder="Caută serviciul" autocomplete="off"></div>
    <div class="sheet-body" id="spList" style="padding-top:0"></div></div>`;
  m.hidden=false;lockScroll(true);
  const close=()=>{m.hidden=true;m.innerHTML="";if($("#modal").hidden)lockScroll(false)};
  m.onclick=e=>{if(e.target===m)close()};$("#spX").onclick=close;
  const draw=()=>{const raw=$("#spQ").value.trim(),q=fold(raw);
    const items=S.services.filter(s=>(!s.staff||s.staff===staff)&&(!q||fold(s.name).includes(q)));
    let h=items.map((s,i)=>`<button type="button" class="row" data-i="${i}" style="width:100%;border-left:0;border-right:0;border-bottom:0;background:${s.name===current?"var(--accent-soft)":"transparent"};text-align:left;min-height:52px;font-size:16px;padding:12px 6px"><span class="main"><b style="font-weight:${s.name===current?700:500}">${esc(s.name)}</b></span><span class="sub num">${durLabel(s.dur)}</span></button>`).join("");
    if(raw&&!items.some(s=>fold(s.name)===q))h+=`<button type="button" class="row" id="spCustom" style="width:100%;border-left:0;border-right:0;border-bottom:0;background:transparent;text-align:left;min-height:52px;font-size:16px;padding:12px 6px;color:var(--accent)"><span class="main"><b>Folosește „${esc(raw)}”</b></span></button>`;
    if(!h)h=`<div class="empty">Nu sunt servicii pentru ${esc(staffName(staff))}.</div>`;
    $("#spList").innerHTML=h;
    $("#spList").querySelectorAll("[data-i]").forEach(b=>b.onclick=()=>{close();onPick(items[+b.dataset.i])});
    const c=$("#spCustom");if(c)c.onclick=()=>{close();onPick({name:raw})}};
  $("#spQ").oninput=draw;draw();
}

/* ---------- after saving a new appointment: send the confirmation from the stylist's own phone ---------- */
/* Telefonul Android al colegei scrie la fiecare verificare automată (cam la 15 min) în config/salon.autoSmsAt.
   Dacă n-a mai dat semn de 3 ore, confirmarea se trimite manual, ca să nu rămână clienta fără mesaj. */
function phoneLast(staff){const v=String((S.autoSmsAt||{})[staff]||"").split("|")[0];const t=Date.parse(v);return isNaN(t)?null:t}
function phoneAlive(staff){const t=phoneLast(staff);if(t===null)return true; // aplicație veche, fără semn: ca înainte
  return Date.now()-t<3*3600e3}
function phoneWarn(staff){const t=phoneLast(staff);
  return "Telefonul "+staffName(staff)+" "+(t?"nu a mai verificat de "+agoText(t):"nu a dat semn")+", așa că SMS-ul nu pleacă automat. Deschide Glamora pe telefonul ei."}
function phoneStatus(){return ["tina","irina"].map(st=>{const t=phoneLast(st),on=S.autoSms&&S.autoSms[st];
    const ok=on&&t&&Date.now()-t<3*3600e3;
    return `<span style="color:${ok?"var(--ok)":"var(--bad)"}">${ok?"●":"○"}</span> Telefon ${esc(staffName(st))}: ${!on?"SMS automat oprit":t?"verificat acum "+agoText(t):"fără semn (versiune veche)"}`}).join("<br>")}
function agoText(t){const m=Math.round((Date.now()-t)/60000);return m<60?m+" min":m<48*60?Math.round(m/60)+" ore":Math.round(m/1440)+" zile"}
function showAccepted(id,a,stale){
  const m=$("#modal"),msg=confirmation(a),num=digits(a.phone);
  m.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="okTitle">
    <div class="sheet-head"><h2 id="okTitle">✓ Programare salvată</h2><button type="button" class="btn ghost icon" id="xBtn" aria-label="Închide">✕</button></div>
    <div class="sheet-body">
      <p style="margin:0 0 6px"><b>${esc(a.client)}</b> · <span class="num">${esc(a.phone)}</span></p>
      ${stale?`<p class="warn" style="margin:0 0 10px">${esc(stale)}</p>`:""}
      <p class="sub" style="margin:0 0 14px;color:var(--muted)">Trimite-i confirmarea de pe telefonul tău. Se deschide mesajul gata scris, tu apeși doar „Trimite”.</p>
      <div style="background:var(--surface-2);border:1px solid var(--line);border-radius:12px;padding:12px;font-size:15px">${esc(msg)}</div>
      <div style="display:grid;gap:10px;margin-top:16px">
        <a class="btn primary" style="min-height:58px;font-size:17px" id="okSms" href="sms:${esc(num)}?&body=${encodeURIComponent(msg)}">${ICON.sms.replace("<svg",'<svg width="22" height="22"')} Trimite SMS</a>
        <a class="btn" style="min-height:58px;font-size:17px;color:var(--wa);border-color:var(--wa)" id="okWa" href="https://wa.me/${esc(intl(a.phone))}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${ICON.wa.replace("<svg",'<svg width="22" height="22"')} Trimite pe WhatsApp</a>
        <button type="button" class="btn" id="okCopy">Copiază textul</button>
      </div>
    </div>
    <div class="sheet-foot"><button type="button" class="btn" id="okSkip">Gata</button></div></div>`;
  const close=()=>{m.hidden=true;m.innerHTML="";lockScroll(false)};
  const mark=via=>S.db.collection("appointments").doc(id).update({confirmSentAt:new Date().toISOString(),confirmVia:via,needsConfirm:""}).catch(()=>{});
  $("#okSms").addEventListener("click",()=>{mark("sms");setTimeout(close,400)});
  $("#okWa").addEventListener("click",()=>{mark("wa");setTimeout(close,400)});
  $("#okCopy").onclick=()=>copyText(msg);
  $("#xBtn").onclick=close;$("#okSkip").onclick=close;
}

/* ---------- people search: clients saved from earlier appointments ---------- */
function fold(s){return String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"")}
function searchPeople(q,max){const fq=fold(q),dq=digits(q),seen=new Set(),out=[];
  const test=p=>fold(p.name).includes(fq)||(p.alias||[]).some(n=>fold(n).includes(fq))||(dq.length>=3&&digits(p.phone).includes(dq));
  for(const src of [S.clients])for(const p of src){if(out.length>=max)return out;
    const k=digits(p.phone)||fold(p.name);if(seen.has(k)||!test(p))continue;seen.add(k);
    const name=fold(p.name).includes(fq)?p.name:((p.alias||[]).find(n=>fold(n).includes(fq))||p.name);out.push({name,phone:p.phone||""})}
  return out}

/* ---------- automatic SMS settings (Android app only) ---------- */
function openSmsSettings(){
  const m=$("#modal");let st={};
  const read=()=>{try{st=JSON.parse(APP.getSettings())}catch(e){st={}}};read();
  const testBlock=()=>st.hasTest?`<h3 class="sec">Test</h3>
        <div style="display:flex;gap:8px;margin-top:6px"><input id="sTestNr" type="tel" inputmode="tel" placeholder="Numărul tău, ex. 07…" style="flex:1;min-width:0"><button class="btn primary" id="sTest">Trimite test</button></div>
        <p class="hint" style="font-size:13px;margin:6px 0 0">Trimite un SMS de probă de pe acest telefon. Rezultatul (plecat / eroare) apare în „Ce s-a trimis / primit”.${st.smsOk?"":" Întâi permite SMS când îți cere telefonul."}</p>`:"";
  const draw=()=>{const me=S.profile?.staff;
    const can=me==="tina"||me==="irina";
    m.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sTitle">
      <div class="sheet-head"><h2 id="sTitle">SMS automate</h2><button type="button" class="btn ghost icon" id="xBtn" aria-label="Închide">✕</button></div>
      <div class="sheet-body">
      ${!S.profile?`<p class="warn">Alege mai întâi cine ești (Detalii cont → Schimbă cine sunt).</p>`:!can?`<p class="hint" style="font-size:14px">${me?`Pentru ${esc(staffName(me))} mesajele se trimit manual (SMS / SMS detaliat).`:""} Pe acest telefon nu se trimit SMS-uri automate către cliente.</p>${testBlock()}<h3 class="sec">Ce s-a trimis / primit</h3><pre class="smslog">${esc(st.log||"Nimic încă.")}</pre>`:`
        <p class="hint" style="font-size:14px;margin:0 0 6px">Mesajele pleacă de pe numărul acestui telefon, doar pentru programările lui ${esc(staffName(me))}.</p>
        <label class="tog"><input type="checkbox" id="sConf" ${st.confirm?"checked":""}><span><b>Confirmare la programare nouă</b><small>„Programarea dvs. a fost acceptată…”, imediat după salvare</small></span></label>
        <label class="tog"><input type="checkbox" id="sRem" ${st.remind?"checked":""}><span><b>Reamintire cu o zi înainte (1/0)</b><small>Răspunsul 1 sau 0 colorează programarea</small></span></label>
        <div class="field" style="margin-top:8px"><label for="sHour">Ora reamintirilor</label><select id="sHour">${[8,9,10,11,12,13,14,15,16,17,18,19,20].map(h=>`<option value="${h}" ${h===st.sendHour?"selected":""}>${String(h).padStart(2,"0")}:00</option>`).join("")}</select></div>
        <h3 class="sec">Telefon</h3>
        <div class="kv"><span>Permisiune SMS</span><b style="color:${st.smsOk?"var(--ok)":"var(--bad)"}">${st.smsOk?"✓ Da":"✕ Lipsește"}</b></div>
        ${st.smsOk?"":`<button class="btn primary" id="sPerm" style="width:100%;margin-top:8px">Permite SMS</button>`}
        <div class="kv"><span>Rulează în fundal</span><b style="color:${st.batteryOk?"var(--ok)":"var(--bad)"}">${st.batteryOk?"✓ Da":"✕ Nu"}</b></div>
        ${st.batteryOk?"":`<button class="btn" id="sBatt" style="width:100%;margin-top:8px">Permite rularea în fundal</button>`}
        ${"signedIn" in st?`<div class="kv"><span>Conectată pentru SMS</span><b style="color:${st.signedIn?"var(--ok)":"var(--bad)"}">${st.signedIn?"✓ Da":"✕ Nu – ieși și intră din nou în cont"}</b></div>
        <div class="kv"><span>Ultima verificare automată</span><b>${st.lastJobAt?new Date(st.lastJobAt).toLocaleString("ro-RO",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"niciuna încă"}</b></div>
        <div class="kv"><span>Ultima citire a SMS-urilor</span><b>${st.lastScanAt?new Date(st.lastScanAt).toLocaleString("ro-RO",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"niciuna încă"}</b></div>
        ${"chatOk" in st?`<div class="kv"><span>Răspunsuri din chat (RCS)</span><b style="color:${st.chatOk?"var(--ok)":"var(--bad)"}">${st.chatOk?"✓ Da":"✕ Nu"}</b></div>
        ${st.chatOk?"":`<button class="btn" id="sChat" style="width:100%;margin-top:8px">Permite citirea răspunsurilor din chat</button>
        <p class="hint" style="font-size:13px;margin:6px 0 0">În listă activează <b>Glamora</b>. Dacă e gri / „setare restricționată”: apasă <a href="#" id="sInfo" style="color:var(--accent);font-weight:600">informații aplicație</a> → ⋮ (sus dreapta) → <b>Permite setările restricționate</b>, apoi încearcă din nou.</p>`}`:""}
        <button class="btn primary" id="sCheck" style="width:100%;margin-top:14px">Verifică acum răspunsurile 1/0</button>
`:`<p class="warn">Actualizează aplicația (banda de sus sau butonul de mai jos) ca să vezi verificările.</p>`}
        <p class="hint" style="font-size:13px;margin:8px 0 0">Dacă clientele răspund dar nu apare nimic aici, oprește „Funcțiile de chat” (RCS) din aplicația de mesaje: răspunsurile prin chat nu sunt SMS.</p>
        <button class="btn" id="sNow" style="width:100%;margin-top:14px">Trimite acum reamintirile pentru mâine</button>
        ${testBlock()}
        <h3 class="sec">Aplicație</h3>
        <div class="kv"><span>Versiune</span><b>${esc(st.version||"?")}${st.updateAvailable?` → ${esc(st.latest)} disponibilă`:""}</b></div>
        <button class="btn" id="sUpd" style="width:100%;margin-top:8px">${st.updateAvailable?"Actualizează acum":"Caută actualizare"}</button>
        <h3 class="sec">Ce s-a trimis / primit</h3>
        <pre class="smslog">${esc(st.log||"Nimic încă.")}</pre>`}
      </div></div>`;
    $("#xBtn").onclick=close;
    const tb=$("#sTest");if(tb)tb.onclick=()=>{if(!st.smsOk){APP.requestSmsPermission();return}APP.testSms($("#sTestNr").value);toast("Se trimite testul…");setTimeout(()=>{read();if(!m.hidden)draw()},6000)};
    if(!can)return;
    const save=()=>{try{APP.setSettings(JSON.stringify({confirm:$("#sConf").checked,remind:$("#sRem").checked,sendHour:Number($("#sHour").value)}))}catch(e){}};
    $("#sConf").onchange=save;$("#sRem").onchange=save;$("#sHour").onchange=save;
    const p=$("#sPerm");if(p)p.onclick=()=>APP.requestSmsPermission();
    const b=$("#sBatt");if(b)b.onclick=()=>APP.openBatterySettings();
    $("#sUpd").onclick=()=>{if(!st.canInstall){toast("Activează „Permite din această sursă”, apoi revino");APP.openInstallSettings();return}APP.installUpdate();toast("Se verifică…")};
    const ch=$("#sChat");if(ch)ch.onclick=()=>APP.openChatAccess();
    const inf=$("#sInfo");if(inf)inf.onclick=e=>{e.preventDefault();APP.openAppInfo()};
    const chk=$("#sCheck");if(chk)chk.onclick=()=>{APP.checkReplies();toast("Se verifică mesajele…");setTimeout(()=>{read();if(!m.hidden)draw()},4000)};
    $("#sNow").onclick=()=>{APP.runNow();toast("Se trimit…");setTimeout(()=>{read();if(!m.hidden)draw()},5000)};
  };
  const close=()=>{m.hidden=true;m.innerHTML="";lockScroll(false);window.glamoraRefresh=null};
  window.glamoraRefresh=()=>{read();if(!m.hidden)draw()};
  m.hidden=false;lockScroll(true);draw();
}
/* Android app updates: banner when a newer version is on the site; installing always asks for confirmation */
window.glamoraUpdate=()=>{if(!APP)return;let st={};try{st=JSON.parse(APP.getSettings())}catch(e){}
  const b=$("#updBanner");if(!b)return;b.hidden=!st.updateAvailable;
  if(st.updateAvailable)$("#updText").textContent="Versiune nouă Glamora ("+st.latest+")";};
window.glamoraUpdateResult=msg=>{toast(msg);const btn=$("#updBtn");if(btn){btn.disabled=false;btn.textContent="Actualizează"}};
if(APP)$("#updBtn").onclick=()=>{let st={};try{st=JSON.parse(APP.getSettings())}catch(e){}
  if(!st.canInstall){toast("Activează „Permite din această sursă”, apoi revino și apasă din nou");APP.openInstallSettings();return}
  $("#updBtn").disabled=true;$("#updBtn").textContent="Se descarcă…";APP.installUpdate()};
/* Android back button: close the top overlay first */
window.glamoraBack=()=>{for(const id of ["#calModal","#drawer","#modal"]){const el=$(id);if(el&&!el.hidden){el.hidden=true;el.innerHTML="";if(id!=="#calModal"||$("#modal").hidden)lockScroll(false);return true}}return false};

/* ---------- one-time import of the CityBPM export (file prepared by Claude: glamora-import.json) ---------- */
function openImport(){
  const m=$("#modal");let plan=null;
  m.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="impTitle">
    <div class="sheet-head"><h2 id="impTitle">Import din CityBPM</h2><button type="button" class="btn ghost icon" id="xBtn" aria-label="Închide">✕</button></div>
    <div class="sheet-body" id="impBody">
      <p style="margin:0 0 12px">Alege fișierul <b>glamora-import.json</b> primit de la Claude. Programările și clientele se adaugă în Glamora. Nu se trimite niciun SMS de confirmare pentru ele.</p>
      <label class="btn primary" for="impFile" style="width:100%;min-height:52px">Alege fișierul</label>
      <input type="file" id="impFile" accept=".json,application/json" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none">
      <p class="hint" id="impMsg" style="margin:12px 0 0;font-size:14px"></p>
    </div></div>`;
  m.hidden=false;lockScroll(true);
  const close=()=>{m.hidden=true;m.innerHTML="";lockScroll(false)};$("#xBtn").onclick=close;
  const msg=t=>{const e=$("#impMsg");if(e)e.textContent=t};
  $("#impFile").onchange=async e=>{const file=e.target.files[0];if(!file)return;
    try{msg("Se citește fișierul…");
      const data=JSON.parse(await file.text());
      if(!data||!Array.isArray(data.appointments))throw new Error("fișierul nu e un export Glamora");
      msg("Se verifică ce există deja în Glamora…");
      const as=await S.db.collection("appointments").get();
      const haveIds=new Set(as.docs.map(d=>d.id)),haveSlots=new Set(as.docs.map(d=>{const x=d.data();return x.status==="anulata"?"":x.date+"|"+x.start+"|"+x.staff}));
      const haveCli=new Set(S.clients.map(c=>c.id));
      const today=todayStr();
      const newA=data.appointments.filter(a=>!haveIds.has(a.id)&&!haveSlots.has(a.date+"|"+a.start+"|"+a.staff));
      const skipped=data.appointments.length-newA.length;
      const newC=(data.clients||[]).filter(c=>c.id&&!haveCli.has(c.id));
      plan={newA,newC};
      const fut=newA.filter(a=>a.date>=today).length;
      $("#impBody").innerHTML=`<div class="kv"><span>Programări noi</span><b>${newA.length}</b></div>
        <div class="kv"><span>…dintre care de azi înainte</span><b>${fut}</b></div>
        <div class="kv"><span>Sărite (există deja în Glamora)</span><b>${skipped}</b></div>
        <div class="kv"><span>Cliente noi</span><b>${newC.length}</b></div>
        <p class="hint" style="font-size:13px;margin:10px 0 0">Programările anulate și reprogramate din CityBPM nu se importă. Cele confirmate rămân verzi.</p>
        <button class="btn primary" id="impGo" style="width:100%;min-height:52px;margin-top:14px"${newA.length+newC.length?"":" disabled"}>Importă</button>
        <p class="hint" id="impMsg" style="margin:12px 0 0;font-size:14px"></p>`;
      $("#impGo").onclick=async()=>{$("#impGo").disabled=true;
        try{const items=[...plan.newC.map(c=>({path:"clients/"+c.id,data:{name:c.name,phone:c.phone,createdAt:new Date().toISOString(),source:"citybpm"}})),
            ...plan.newA.map(a=>{const {id,...rest}=a;return {path:"appointments/"+id,data:rest}})];
          await S.db.batchSet(items,(d,t)=>msg(`Se importă… ${d} din ${t}`));
          msg("Se actualizează lista de cliente…");await rebuildClientIndex();
          msg("Gata! Importul s-a terminat.");toast("Import terminat");S.needScroll=true;subscribeDay()}
        catch(x){msg("Importul s-a oprit: "+(x.code||x.message)+". Poți încerca din nou, nu se dublează nimic.");$("#impGo").disabled=false}};
    }catch(x){msg("Nu pot citi fișierul: "+(x.message||x))}};
}

/* ---------- reminders (from the menu) ---------- */
function openReminders(day){
  const m=$("#modal");let unsub=null,rows=[];
  m.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="rTitle">
    <div class="sheet-head"><h2 id="rTitle">Reamintiri</h2><button type="button" class="btn ghost icon" id="xBtn" aria-label="Închide">✕</button></div>
    <div class="sheet-body">
      <div class="field"><span class="lbl">Programări din ziua</span><button type="button" class="pick" id="rDate"></button></div>
      <p class="hint" style="margin:10px 0 0;font-size:13px">${phoneStatus()}</p>
      <p class="hint" id="rCount" style="margin:10px 0 0"></p>
      <div id="rList"></div>
    </div></div>`;
  m.hidden=false;lockScroll(true);
  const close=()=>{if(unsub)unsub();m.hidden=true;m.innerHTML="";lockScroll(false)};
  $("#xBtn").onclick=close;
  const mark=async(id,via)=>{const t=new Date().toISOString();try{await S.db.collection("appointments").doc(id).update(via==="smsd"?{remindedAt:t,remindedVia:"sms",confirmRequestedAt:t,confirmRequestedVia:"manual",phoneKey:digits((rows.find(r=>r.id===id)||{}).phone).slice(-9)}:{remindedAt:t,remindedVia:via})}catch(e){}};
  const draw=()=>{const el=$("#rList");if(!el)return;
    const list=rows.filter(a=>!isBlock(a.service)).sort((x,y)=>x.start.localeCompare(y.start));
    const withPhone=list.filter(a=>digits(a.phone).length>=6),sent=withPhone.filter(a=>a.remindedAt).length;
    $("#rCount").textContent=list.length?`${sent} din ${withPhone.length} trimise${list.length>withPhone.length?` · ${list.length-withPhone.length} fără telefon`:""}`:"";
    if(!list.length){el.innerHTML=`<div class="empty">Nu sunt programări în ziua aceasta.</div>`;return}
    el.innerHTML=list.map(a=>{const ok=digits(a.phone).length>=6,msg=reminder(a);
      return `<div class="row"><div class="main"><b>${esc(a.client||"Fără nume")}</b><span class="sub"><span class="num">${esc(a.start)}</span> · ${esc(staffName(a.staff))}${a.service?" · "+esc(a.service):""}</span>
        <span class="sub" style="display:block;color:${a.status==="confirmata"?"var(--ok)":a.status==="anulata"?"var(--bad)":a.remindedAt?"var(--ok)":"var(--muted)"}">${a.status==="confirmata"?"✓ Confirmată de clientă":a.status==="anulata"?"✕ Anulată de clientă":a.confirmRequestedAt?"⏳ Așteaptă răspuns 1/0"+(a.confirmRequestedVia==="auto"?" (trimis automat)":""):a.remindedAt?"✓ Trimis "+(a.remindedVia==="wa"?"pe WhatsApp":"prin SMS"):ok?esc(a.phone):"Fără număr de telefon"}</span></div>
        ${ok?`<div class="mini"><a class="sms" style="color:var(--accent)" href="sms:${esc(digits(a.phone))}?&body=${encodeURIComponent(msg)}" data-id="${esc(a.id)}" data-via="sms" aria-label="Trimite SMS">${ICON.sms}</a><a class="smsd" style="color:#fff;background:var(--accent);border-color:var(--accent);font-weight:700;font-size:11px;width:auto;padding:0 8px" href="sms:${esc(digits(a.phone))}?&body=${encodeURIComponent(detailed(a))}" data-id="${esc(a.id)}" data-via="smsd" aria-label="Trimite SMS detaliat">1/0</a><a class="wa" href="https://wa.me/${esc(intl(a.phone))}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" data-id="${esc(a.id)}" data-via="wa" aria-label="Trimite pe WhatsApp">${ICON.wa}</a></div>`:""}</div>`}).join("");
    el.querySelectorAll("[data-via]").forEach(l=>l.addEventListener("click",()=>mark(l.dataset.id,l.dataset.via)))};
  const load=()=>{$("#rDate").textContent=relDay(day)+" · "+fmtDate(day,{weekday:"long",day:"numeric",month:"long"});
    if(unsub)unsub();rows=[];$("#rList").innerHTML=`<div class="empty">Se încarcă…</div>`;
    if(!S.db){$("#rList").innerHTML=`<div class="empty">Datele nu sunt disponibile aici.</div>`;return}
    unsub=S.db.collection("appointments").where("date","==",day).onSnapshot(s=>{rows=s.docs.map(d=>({id:d.id,...d.data()}));draw()},()=>{})};
  $("#rDate").onclick=()=>openCalendar(day,d=>{day=d;load()});
  load();
}

/* ---------- client search (from the menu) ---------- */
function openClients(){
  const m=$("#modal");
  m.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="cTitle">
    <div class="sheet-head"><h2 id="cTitle">Cliente</h2><button type="button" class="btn ghost icon" id="xBtn" aria-label="Închide">✕</button></div>
    <div class="sheet-body"><input id="clientSearch" class="search" type="search" placeholder="Caută nume sau telefon"><div id="clientList"></div></div></div>`;
  m.hidden=false;lockScroll(true);
  const close=()=>{m.hidden=true;m.innerHTML="";lockScroll(false)};
  $("#xBtn").onclick=close;
  const draw=()=>{const q=fold($("#clientSearch").value.trim()),qd=digits(q);
    const list=S.clients.filter(c=>!q||fold(c.name).includes(q)||(c.alias||[]).some(n=>fold(n).includes(q))||(qd&&digits(c.phone).includes(qd))).sort((a,b)=>String(a.name).localeCompare(String(b.name),"ro"));
    const el=$("#clientList");
    if(!S.clients.length){el.innerHTML=`<div class="empty">Încă nu sunt cliente salvate. Fiecare programare cu număr de telefon o adaugă aici automat.</div>`;return}
    if(!list.length){el.innerHTML=`<div class="empty">Nicio clientă nu se potrivește.</div>`;return}
    el.innerHTML=list.map(c=>`<div class="row"><div class="main" data-hist="${esc(c.id)}" role="button" tabindex="0"><b>${esc(c.name)}</b>${c.alias&&c.alias.length?`<span class="sub">și: ${esc(c.alias.join(", "))}</span>`:""}<span class="sub num">${esc(c.phone)} · istoric ▾</span></div>
      <div class="mini"><a class="call" href="tel:${esc(digits(c.phone))}" aria-label="Sună">${ICON.call}</a><a class="wa" href="https://wa.me/${esc(intl(c.phone))}" target="_blank" rel="noopener" aria-label="WhatsApp">${ICON.wa}</a></div></div><div id="h-${esc(c.id)}" hidden></div>`).join("");
    el.querySelectorAll("[data-hist]").forEach(b=>b.onclick=async()=>{const box=$("#h-"+CSS.escape(b.dataset.hist));
      if(!box.hidden){box.hidden=true;return}box.hidden=false;box.innerHTML=`<div class="row sub">Se încarcă…</div>`;
      const c=S.clients.find(x=>x.id===b.dataset.hist);
      try{const s=await S.db.collection("appointments").where("phone","==",c.phone).get();
        const items=s.docs.map(d=>d.data()).sort((x,y)=>(y.date+y.start).localeCompare(x.date+x.start));
        box.innerHTML=items.length?items.map(x=>`<div class="row" style="padding-left:16px"><div class="main"><b class="num">${esc(fmtDate(x.date,{day:"numeric",month:"short",year:"numeric"}))} · ${esc(x.start)}</b><span class="sub">${esc(x.service||"—")} · ${esc(staffName(x.staff))}${x.note?" · "+esc(x.note):""}</span></div></div>`).join(""):`<div class="row sub" style="padding-left:16px">Nicio programare încă.</div>`}
      catch(e){box.innerHTML=`<div class="row sub">Istoricul nu s-a putut încărca.</div>`}});};
  $("#clientSearch").oninput=draw;draw();
}


/* ---------- account details ---------- */
function openAccount(){
  const m=$("#modal"),me=S.profile||{};
  m.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="aTitle">
    <div class="sheet-head"><h2 id="aTitle">Detalii cont</h2><button type="button" class="btn ghost icon" id="xBtn" aria-label="Închide">✕</button></div>
    <div class="sheet-body">
      <div class="kv"><span>Email</span><b>${esc(S.user?.email||"")}</b></div>
      <div class="kv"><span>Nume</span><b>${esc(me.staff?staffName(me.staff):(me.name||"—"))}</b></div>
      <div class="kv"><span>Rol</span><b>${esc(me.staff?(STAFF.find(s=>s.id===me.staff)||{}).role:"Administrator")}</b></div>
      <button type="button" class="btn" id="aWho" style="width:100%;margin-top:6px">Schimbă cine sunt</button>
      <h3 class="sec">Schimbă parola</h3>
      <form id="pwForm" class="cform" style="margin-top:8px" autocomplete="on">
        <input type="email" autocomplete="username" value="${esc(S.user?.email||"")}" hidden>
        <div class="field"><label for="pwOld">Parola actuală</label><input id="pwOld" type="password" autocomplete="current-password" required></div>
        <div class="field"><label for="pwNew">Parola nouă (minim 6 caractere)</label><input id="pwNew" type="password" autocomplete="new-password" minlength="6" required></div>
        <div class="warn" id="pwErr" hidden></div>
        <button class="btn primary" id="pwBtn" type="submit">Salvează parola nouă</button>
      </form>
    </div></div>`;
  m.hidden=false;lockScroll(true);
  const close=()=>{m.hidden=true;m.innerHTML="";lockScroll(false)};
  $("#xBtn").onclick=close;
  $("#aWho").onclick=()=>{close();pickProfile(true)};
  $("#pwForm").onsubmit=async e=>{e.preventDefault();const err=$("#pwErr");err.hidden=true;$("#pwBtn").disabled=true;
    try{await authApi.changePassword($("#pwOld").value,$("#pwNew").value);close();toast("Parola a fost schimbată")}
    catch(x){err.hidden=false;err.textContent=authMsg(x);$("#pwBtn").disabled=false}};
}

/* ---------- which colleague is this account ---------- */
function pickProfile(force){return new Promise(res=>{
  const m=$("#modal");
  m.innerHTML=`<div class="sheet fit" role="dialog" aria-modal="true" aria-labelledby="pTitle">
    <div class="sheet-head"><h2 id="pTitle">Cine folosește contul?</h2>${force?'<button type="button" class="btn ghost icon" id="xBtn" aria-label="Închide">✕</button>':""}</div>
    <div class="sheet-body"><p class="hint" style="margin:0 0 12px;font-size:14px">Se alege o singură dată. Programările noi vor fi puse direct în coloana ta.</p>
      <div style="display:grid;gap:8px">${STAFF.map(s=>`<button type="button" class="btn who-pick" data-id="${s.id}" style="border-left:5px solid ${s.color}"><b>${s.name}</b><span>${s.role}</span></button>`).join("")}
      <button type="button" class="btn who-pick" data-id=""><b>Administrator</b><span>Vede și editează toate coloanele</span></button></div></div></div>`;
  m.hidden=false;lockScroll(true);
  const done=()=>{m.hidden=true;m.innerHTML="";lockScroll(false);res()};
  if(force)$("#xBtn").onclick=done;
  m.querySelectorAll(".who-pick").forEach(b=>b.onclick=async()=>{
    const p={staff:b.dataset.id||null,name:b.dataset.id?staffName(b.dataset.id):"Administrator",email:S.user.email,updatedAt:new Date().toISOString()};
    try{await db.doc("users/"+S.user.uid).set(p)}catch(e){}
    S.profile=p;done();centerMyColumn();toast("Bun venit, "+p.name+"!")});
})}

/* ---------- login ---------- */
function authMsg(e){const c=e&&e.code||"";
  if(/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c))return "Email sau parolă greșită.";
  if(/invalid-email/.test(c))return "Adresa de email nu e scrisă corect.";
  if(/too-many-requests/.test(c))return "Prea multe încercări. Mai încearcă peste câteva minute.";
  if(/network-request-failed/.test(c))return "Nu ai conexiune la internet.";
  if(/weak-password/.test(c))return "Parola nouă trebuie să aibă minim 6 caractere.";
  if(/user-disabled/.test(c))return "Contul este dezactivat.";
  return "Nu a mers ("+c.replace("auth/","")+").";}
function showLogin(){
  $("#appRoot").hidden=true;const L=$("#login");L.hidden=false;
  $("#lErr").hidden=true;$("#lBtn").disabled=false;$("#lBtn").textContent="Intră în cont";
}
$("#lForm").onsubmit=async e=>{e.preventDefault();const err=$("#lErr");err.hidden=true;
  $("#lBtn").disabled=true;$("#lBtn").textContent="Se conectează…";
  try{await authApi.signIn($("#lEmail").value.trim(),$("#lPass").value)}
  catch(x){err.hidden=false;err.textContent=authMsg(x);$("#lBtn").disabled=false;$("#lBtn").textContent="Intră în cont"}};
$("#lShow").onclick=()=>{const p=$("#lPass");p.type=p.type==="password"?"text":"password";$("#lShow").textContent=p.type==="password"?"Arată":"Ascunde"};
$("#lForgot").onclick=async()=>{const em=$("#lEmail").value.trim(),err=$("#lErr");
  if(!em){err.hidden=false;err.textContent="Scrie emailul tău mai sus, apoi apasă din nou.";return}
  try{await authApi.resetPassword(em);err.hidden=false;err.textContent="Ți-am trimis pe email un link pentru parolă nouă."}
  catch(x){err.hidden=false;err.textContent=authMsg(x)}};

/* ---------- data ---------- */
const subs=[];
function stopData(){while(subs.length)subs.pop()();if(S.unsubAppts){S.unsubAppts();S.unsubAppts=null}S.db=null;S.appts=[];S.allAppts=[];S.win=null;S.clients=[]}
let seeded=false;
function startData(){
  S.db=db;
  subs.push(db.doc("config/salon").onSnapshot(s=>{
    if(!s.exists){if(!s.fromCache&&!seeded){seeded=true;db.doc("config/salon").set(DEFAULTS).catch(()=>{})}return}
    const d=s.data();S.services=Array.isArray(d.services)?d.services:[];if(d.hours)S.hours=d.hours;S.autoSms=d.autoSms||{};S.autoSmsAt=d.autoSmsAt||{};renderGrid();
    if(d.templatesVersion!==TPL_VERSION&&!S.tplSaving){S.tplSaving=true;db.doc("config/salon").update({templates:TEMPLATES,templatesVersion:TPL_VERSION}).catch(()=>{}).finally(()=>{S.tplSaving=false})}},e=>dataError(e,"Setările")));
  let idxChecked=false;
  subs.push(db.collection("clientIndex").onSnapshot(s=>{
    const map=new Map();s.docs.slice().sort((a,b)=>a.id==="recent"?1:b.id==="recent"?-1:0).forEach(d=>{(d.data().list||[]).forEach(x=>{const old=map.get(x.i);
      const alias=[...(x.a||[]),...(old?[old.name,...old.alias]:[])].filter((n,j,arr)=>n&&fold(n)!==fold(x.n)&&arr.findIndex(m=>fold(m)===fold(n))===j);
      map.set(x.i,{id:x.i,name:x.n,phone:x.p,alias})})});
    S.clients=[...map.values()];
    if(!idxChecked&&!s.fromCache){idxChecked=true;const c0=s.docs.find(d=>d.id==="c0");
      if(s.empty||!c0||(c0.data().v||1)<IDX_VERSION)rebuildClientIndex().catch(()=>{})}},()=>{}));
  subscribeDay();
}

/* ---------- offline notice ---------- */
const net=()=>{$("#dbNotice").hidden=navigator.onLine};
addEventListener("online",net);addEventListener("offline",net);net();

/* ---------- boot ---------- */
S.services=DEFAULTS.services;S.hours=DEFAULTS.hours;
renderGrid();
setInterval(()=>{if(S.date===todayStr()&&$("#modal").hidden&&!$("#appRoot").hidden)renderGrid()},60000);
authApi.onChange(async user=>{
  $("#splash").hidden=true;
  if(!user){if(APP)try{APP.clearSession()}catch(e){}stopData();S.user=null;S.profile=null;showLogin();return}
  if(APP)try{APP.setSession(user.refreshToken||"",user.uid,user.email||"")}catch(e){}
  S.user=user;$("#login").hidden=true;$("#appRoot").hidden=false;$("#lPass").value="";
  try{const p=await db.doc("users/"+user.uid).get();S.profile=p.exists?p.data():null}catch(e){S.profile=null}
  requestAnimationFrame(centerMyColumn);
  startData();
  if(!S.profile)await pickProfile(false);
});
if("serviceWorker" in navigator)addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));

/* ---------- versiune nouă publicată: pagina se reîncarcă singură ----------
   Aplicația (și tab-ul din browser) pot sta deschise zile întregi; fără asta, schimbările ajung abia la repornire. */
const MY_V=(()=>{try{return new URL(import.meta.url).searchParams.get("v")||""}catch(e){return ""}})();
let verBusy=false;
async function checkNewVersion(){if(!MY_V||verBusy||document.hidden)return;verBusy=true;
  try{const t=await (await fetch("./?nv="+Date.now(),{cache:"no-store"})).text();
    const v=(t.match(/app\.js\?v=(\d+)/)||[])[1];
    if(v&&v!==MY_V){const busy=!$("#modal").hidden||!$("#calModal").hidden;
      if(!busy)location.reload();}}
  catch(e){}finally{verBusy=false}}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkNewVersion()});
addEventListener("focus",checkNewVersion);
setInterval(checkNewVersion,10*60*1000);
