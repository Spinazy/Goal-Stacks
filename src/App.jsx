import { useState, useEffect, useRef } from "react";

const SUPABASE_URL = "https://wvgpjjndizlrbgnqtrso.supabase.co";
const SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind2Z3Bqam5kaXpscmJnbnF0cnNvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE5NDI0MTYsImV4cCI6MjA4NzUxODQxNn0.w-O9Rr1EIu8J_NkJez2FaquL3Sel78roQmSPbRAfVfvU";
const H = { "Content-Type":"application/json","apikey":SUPABASE_ANON,"Authorization":`Bearer ${SUPABASE_ANON}` };

async function dbLoad(uid) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/habits?user_id=eq.${uid}&select=data`,{headers:H});
  const d = await r.json(); return d?.[0]?.data||null;
}
async function dbSave(uid,data) {
  await fetch(`${SUPABASE_URL}/rest/v1/habits`,{
    method:"POST",headers:{...H,"Prefer":"resolution=merge-duplicates,return=minimal"},
    body:JSON.stringify({user_id:uid,data,updated_at:new Date().toISOString()})
  });
}

const CATS = {
  "Health & Fitness":  {icon:"🏃",color:"#dcfce7",dot:"#16a34a"},
  "Career & Learning": {icon:"📚",color:"#dbeafe",dot:"#2563eb"},
  "Personal Projects": {icon:"🛠️",color:"#fce7f3",dot:"#db2777"},
  "Financial":         {icon:"💰",color:"#fef9c3",dot:"#ca8a04"},
  "Mindfulness":       {icon:"🧘",color:"#ede9fe",dot:"#7c3aed"},
  "Outdoor":           {icon:"🌿",color:"#d1fae5",dot:"#059669"},
};

const UID_KEY = "goalstack-uid";
const LOCAL_KEY = "goalstack-habits-v3";

const DEFAULTS = [
  {id:"1",title:"Meditate",      category:"Mindfulness",      checkins:{},note:"Find stillness every day"},
  {id:"2",title:"Claude AI Spelen", category:"Career & Learning",checkins:{},note:"Explore and learn"},
  {id:"3",title:"Outside",       category:"Outdoor",          checkins:{},note:"Fresh air daily"},
  {id:"4",title:"Sport",         category:"Health & Fitness", checkins:{},note:"Move your body"},
  {id:"5",title:"Traden",        category:"Financial",        checkins:{},note:"Stay consistent"},
];

// Points per action
const POINTS = { checkin:10, streak3:25, streak7:75, streak14:150, streak30:300, perfect:50 };

function getUID() {
  let u=localStorage.getItem(UID_KEY);
  if(!u){u="user_"+Math.random().toString(36).slice(2,11);localStorage.setItem(UID_KEY,u);}
  return u;
}
function localLoad(){try{const d=localStorage.getItem(LOCAL_KEY);return d?JSON.parse(d):null;}catch{return null;}}
function localSave(h){try{localStorage.setItem(LOCAL_KEY,JSON.stringify(h));}catch{}}

const todayKey=()=>new Date().toISOString().slice(0,10);
const dBetween=(a,b)=>Math.round((new Date(b)-new Date(a))/86400000);

function calcStreak(c){
  let s=0,d=new Date();d.setHours(0,0,0,0);
  while(c[d.toISOString().slice(0,10)]){s++;d.setDate(d.getDate()-1);}
  return s;
}
function calcLongest(c){
  const days=Object.keys(c).filter(k=>c[k]).sort();
  if(!days.length)return 0;
  let best=1,run=1;
  for(let i=1;i<days.length;i++){if(dBetween(days[i-1],days[i])===1){run++;if(run>best)best=run;}else run=1;}
  return best;
}
function last7(c){
  return Array.from({length:7},(_,i)=>{
    const d=new Date();d.setDate(d.getDate()-(6-i));d.setHours(0,0,0,0);
    const k=d.toISOString().slice(0,10);
    return{key:k,done:!!c[k],label:["S","M","T","W","T","F","S"][d.getDay()]};
  });
}
function last30(c){
  return Array.from({length:30},(_,i)=>{
    const d=new Date();d.setDate(d.getDate()-(29-i));d.setHours(0,0,0,0);
    return!!c[d.toISOString().slice(0,10)];
  });
}

function calcPoints(habits){
  let pts=0;
  const tk=todayKey();
  const allDone=habits.length>0&&habits.every(h=>h.checkins[tk]);
  habits.forEach(h=>{
    const total=Object.values(h.checkins).filter(Boolean).length;
    pts+=total*POINTS.checkin;
    const s=calcStreak(h.checkins);
    if(s>=30)pts+=POINTS.streak30;
    else if(s>=14)pts+=POINTS.streak14;
    else if(s>=7)pts+=POINTS.streak7;
    else if(s>=3)pts+=POINTS.streak3;
  });
  if(allDone)pts+=POINTS.perfect;
  return pts;
}

function getLevel(pts){
  if(pts<100)return{name:"Beginner",next:100,icon:"🌱"};
  if(pts<300)return{name:"Consistent",next:300,icon:"🌿"};
  if(pts<600)return{name:"Committed",next:600,icon:"⚡"};
  if(pts<1000)return{name:"Dedicated",next:1000,icon:"🔥"};
  if(pts<2000)return{name:"Champion",next:2000,icon:"🏆"};
  return{name:"Legend",next:pts+500,icon:"👑"};
}

export default function App(){
  const [habits,setHabits]=useState(()=>localLoad()||DEFAULTS);
  const [view,setView]=useState("today");
  const [sel,setSel]=useState(null);
  const [form,setForm]=useState({title:"",category:"Mindfulness",note:""});
  const [sync,setSync]=useState("loading");
  const [showUID,setShowUID]=useState(false);
  const [copied,setCopied]=useState(false);
  const [mounted,setMounted]=useState(false);
  const [tapped,setTapped]=useState(null);
  const [celebrate,setCelebrate]=useState(false);
  const uid=useRef(getUID());
  const timer=useRef(null);
  const ready=useRef(false);

  useEffect(()=>{
    setTimeout(()=>setMounted(true),50);
    dbLoad(uid.current).then(d=>{
      if(d&&Array.isArray(d)&&d.length>0){setHabits(d);localSave(d);}
      setSync("synced");ready.current=true;
    }).catch(()=>{setSync("error");ready.current=true;});
  },[]);

  useEffect(()=>{
    if(!ready.current)return;
    localSave(habits);
    clearTimeout(timer.current);
    setSync("saving");
    timer.current=setTimeout(()=>{
      dbSave(uid.current,habits).then(()=>setSync("synced")).catch(()=>setSync("error"));
    },800);
  },[habits]);

  const tk=todayKey();
  const todayDone=habits.filter(h=>h.checkins[tk]).length;
  const pct=habits.length?Math.round(todayDone/habits.length*100):0;
  const selHabit=habits.find(h=>h.id===sel);
  const totalPoints=calcPoints(habits);
  const level=getLevel(totalPoints);
  const levelPct=Math.min(100,Math.round((totalPoints/(level.next||1))*100));
  const dateStr=new Date().toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});

  function toggle(id){
    const h=habits.find(h=>h.id===id);
    const wasDone=!!h?.checkins[tk];
    setTapped(id);setTimeout(()=>setTapped(null),600);
    setHabits(hs=>hs.map(h=>{
      if(h.id!==id)return h;
      const c={...h.checkins};
      c[tk]?delete c[tk]:c[tk]=true;
      return{...h,checkins:c};
    }));
    if(!wasDone){
      // Check if this completes all habits
      const newDone=habits.filter(h=>h.checkins[tk]).length+1;
      if(newDone===habits.length){setCelebrate(true);setTimeout(()=>setCelebrate(false),2000);}
    }
  }

  function addHabit(){
    if(!form.title.trim())return;
    setHabits(hs=>[...hs,{id:Date.now().toString(),title:form.title.trim(),category:form.category,checkins:{},note:form.note}]);
    setForm({title:"",category:"Mindfulness",note:""});
    setView("today");
  }
  function del(id){setHabits(hs=>hs.filter(h=>h.id!==id));setView("today");setSel(null);}

  const syncDot={loading:"#94a3b8",synced:"#22c55e",saving:"#f59e0b",error:"#ef4444"}[sync];
  const syncTxt={loading:"loading",synced:"synced",saving:"saving…",error:"error"}[sync];

  // Shared input style
  const inp={width:"100%",background:"#fff",border:"1px solid #e8e6e1",borderRadius:"12px",padding:"14px 16px",color:"#1a1a1a",fontSize:"16px",outline:"none",fontFamily:"'Cormorant Garamond',serif",fontStyle:"italic",boxSizing:"border-box"};

  return(
    <div style={{minHeight:"100vh",background:"#f8f7f4",fontFamily:"'Cormorant Garamond',Georgia,serif",color:"#1a1a1a"}}>
      <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,600&family=DM+Sans:wght@300;400;500;600&display=swap" rel="stylesheet"/>
      <style>{`
        *{box-sizing:border-box;-webkit-tap-highlight-color:transparent;}
        body{margin:0;}
        @keyframes slideUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
        @keyframes pop{0%{transform:scale(1)}40%{transform:scale(1.15)}100%{transform:scale(1)}}
        @keyframes confetti{0%{transform:scale(0.8);opacity:0}50%{transform:scale(1.05);opacity:1}100%{transform:scale(1);opacity:1}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.5}}
        @keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
        .card{animation:slideUp 0.45s cubic-bezier(0.34,1.2,0.64,1) both;}
        .card:active{transform:scale(0.98)!important;}
        input{font-family:'DM Sans',sans-serif!important;}
        input::placeholder{color:#bbb;}
        ::-webkit-scrollbar{width:0;}
        button{font-family:'DM Sans',sans-serif;}
      `}</style>

      {/* Celebrate overlay */}
      {celebrate&&(
        <div style={{position:"fixed",inset:0,zIndex:100,display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none",animation:"confetti 0.5s ease both"}}>
          <div style={{background:"#1a1a1a",color:"#f8f7f4",padding:"20px 36px",borderRadius:"20px",fontSize:"22px",fontStyle:"italic",boxShadow:"0 20px 60px rgba(0,0,0,0.3)"}}>
            Perfect day! +{POINTS.perfect} pts 🎉
          </div>
        </div>
      )}

      {/* Nav */}
      <header style={{background:"#f8f7f4",borderBottom:"1px solid #e8e6e1",padding:"14px 20px",display:"flex",alignItems:"center",justifyContent:"space-between",position:"sticky",top:0,zIndex:10}}>
        <div style={{display:"flex",alignItems:"center",gap:"10px"}}>
          <span style={{fontSize:"22px",fontStyle:"italic",fontWeight:600,letterSpacing:"-0.02em"}}>GoalStack</span>
          <div onClick={()=>setShowUID(v=>!v)} style={{display:"flex",alignItems:"center",gap:"5px",cursor:"pointer",padding:"4px 10px",background:"#fff",borderRadius:"20px",border:"1px solid #e8e6e1"}}>
            <div style={{width:"7px",height:"7px",borderRadius:"50%",background:syncDot,transition:"background 0.3s",boxShadow:sync==="synced"?`0 0 6px ${syncDot}55`:"none",animation:sync==="saving"?"pulse 1s infinite":"none"}}/>
            <span style={{fontSize:"11px",color:"#999",fontFamily:"'DM Sans',sans-serif",letterSpacing:"0.04em"}}>{syncTxt}</span>
          </div>
        </div>
        <nav style={{display:"flex",gap:"3px"}}>
          {[["today","Today"],["stats","Stats"],["add","+ New"]].map(([v,l])=>(
            <button key={v} onClick={()=>{setView(v);setSel(null);}} style={{
              background:view===v?"#1a1a1a":"transparent",
              color:view===v?"#f8f7f4":"#999",
              border:"none",borderRadius:"8px",padding:"7px 12px",
              cursor:"pointer",fontSize:"13px",fontWeight:500,letterSpacing:"0.02em",transition:"all 0.2s"
            }}>{l}</button>
          ))}
        </nav>
      </header>

      {/* Sync ID panel */}
      {showUID&&(
        <div style={{background:"#fff",borderBottom:"1px solid #e8e6e1",padding:"16px 20px"}}>
          <p style={{margin:"0 0 10px",color:"#999",fontSize:"13px",fontFamily:"'DM Sans',sans-serif"}}>Your sync ID:</p>
          <div style={{display:"flex",gap:"8px",alignItems:"center"}}>
            <code style={{background:"#f8f7f4",padding:"10px 14px",borderRadius:"10px",fontSize:"11px",color:"#1a1a1a",flex:1,wordBreak:"break-all",fontFamily:"monospace",border:"1px solid #e8e6e1"}}>{uid.current}</code>
            <button onClick={()=>{navigator.clipboard.writeText(uid.current);setCopied(true);setTimeout(()=>setCopied(false),2000);}} style={{background:copied?"#f0fdf4":"#1a1a1a",border:"none",borderRadius:"10px",color:copied?"#22c55e":"#fff",cursor:"pointer",padding:"10px 14px",fontSize:"12px",flexShrink:0,transition:"all 0.2s"}}>{copied?"✓":"Copy"}</button>
          </div>
          <div style={{display:"flex",gap:"8px",marginTop:"10px"}}>
            <input id="uid-in" placeholder="Paste ID from another device…" style={{flex:1,background:"#f8f7f4",border:"1px solid #e8e6e1",borderRadius:"10px",padding:"10px 14px",fontSize:"13px",outline:"none",color:"#1a1a1a"}}/>
            <button onClick={()=>{
              const v=document.getElementById("uid-in").value.trim();
              if(!v)return;
              localStorage.setItem(UID_KEY,v);uid.current=v;
              setSync("loading");ready.current=false;
              dbLoad(v).then(d=>{if(d&&d.length>0){setHabits(d);localSave(d);}setSync("synced");ready.current=true;setShowUID(false);}).catch(()=>setSync("error"));
            }} style={{background:"#1a1a1a",border:"none",borderRadius:"10px",color:"#fff",cursor:"pointer",padding:"10px 16px",fontSize:"13px",flexShrink:0}}>Load</button>
          </div>
        </div>
      )}

      {/* ── TODAY ── */}
      {view==="today"&&!sel&&(
        <main style={{padding:"28px 20px",maxWidth:"600px",margin:"0 auto"}}>
          {/* Points + level bar */}
          <div className="card" style={{background:"#1a1a1a",borderRadius:"20px",padding:"18px 22px",marginBottom:"24px",animationDelay:"0ms"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"10px"}}>
              <div style={{display:"flex",alignItems:"center",gap:"10px"}}>
                <span style={{fontSize:"22px"}}>{level.icon}</span>
                <div>
                  <div style={{fontSize:"13px",color:"#888",fontFamily:"'DM Sans',sans-serif",letterSpacing:"0.04em"}}>{level.name}</div>
                  <div style={{fontSize:"22px",fontStyle:"italic",color:"#f8f7f4",fontWeight:600,lineHeight:1}}>{totalPoints.toLocaleString()} pts</div>
                </div>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontSize:"11px",color:"#555",fontFamily:"'DM Sans',sans-serif"}}>next level</div>
                <div style={{fontSize:"16px",color:"#888",fontFamily:"'DM Sans',sans-serif",fontWeight:600}}>{level.next.toLocaleString()}</div>
              </div>
            </div>
            <div style={{background:"#2a2a2a",borderRadius:"4px",height:"4px",overflow:"hidden"}}>
              <div style={{height:"100%",background:"linear-gradient(90deg,#a78bfa,#60a5fa)",width:`${levelPct}%`,borderRadius:"4px",transition:"width 0.8s cubic-bezier(0.34,1,0.64,1)"}}/>
            </div>
          </div>

          {/* Date + heading */}
          <div className="card" style={{marginBottom:"28px",animationDelay:"60ms"}}>
            <p style={{fontSize:"11px",color:"#bbb",letterSpacing:"0.12em",textTransform:"uppercase",marginBottom:"8px",fontFamily:"'DM Sans',sans-serif"}}>{dateStr}</p>
            <h1 style={{fontSize:"clamp(26px,5vw,38px)",fontWeight:600,fontStyle:"italic",lineHeight:1.1,margin:"0 0 20px",letterSpacing:"-0.02em"}}>
              {pct===100?"Perfect day! 🎉":pct===0?"Let's build today's streak.":<>{todayDone} of {habits.length} <span style={{fontStyle:"normal",fontWeight:400,color:"#bbb"}}>done.</span></>}
            </h1>
            <div style={{position:"relative",height:"3px",background:"#e8e6e1",borderRadius:"2px",overflow:"hidden"}}>
              <div style={{position:"absolute",top:0,left:0,height:"100%",width:`${pct}%`,background:"#1a1a1a",borderRadius:"2px",transition:"width 0.6s cubic-bezier(0.34,1,0.64,1)"}}/>
            </div>
            <div style={{display:"flex",justifyContent:"space-between",marginTop:"6px"}}>
              <span style={{fontSize:"11px",color:"#bbb",fontFamily:"'DM Sans',sans-serif"}}>{todayDone} done</span>
              <span style={{fontSize:"11px",color:"#bbb",fontFamily:"'DM Sans',sans-serif"}}>{pct}%</span>
            </div>
          </div>

          {/* Habit cards */}
          <div style={{display:"flex",flexDirection:"column",gap:"10px"}}>
            {habits.map((h,i)=>{
              const done=!!h.checkins[tk];
              const cat=CATS[h.category]||{icon:"◉",color:"#f0f0f0",dot:"#1a1a1a"};
              const s=calcStreak(h.checkins);
              return(
                <div key={h.id} className="card" style={{
                  animationDelay:`${120+i*60}ms`,
                  background:done?cat.color:"#fff",
                  border:`1px solid ${done?"transparent":"#ece9e3"}`,
                  borderRadius:"18px",padding:"18px 20px",
                  display:"flex",alignItems:"center",gap:"14px",
                  boxShadow:done?"none":"0 1px 4px rgba(0,0,0,0.04)",
                  transition:"background 0.3s,box-shadow 0.3s",
                }}>
                  <button onClick={()=>toggle(h.id)} style={{
                    width:"44px",height:"44px",borderRadius:"50%",flexShrink:0,
                    background:done?cat.dot:"transparent",
                    border:`2px solid ${done?cat.dot:"#d4d0c8"}`,
                    display:"flex",alignItems:"center",justifyContent:"center",
                    fontSize:"18px",color:"#fff",cursor:"pointer",
                    boxShadow:done?`0 4px 14px ${cat.dot}44`:"none",
                    transition:"all 0.3s cubic-bezier(0.34,1.56,0.64,1)",
                    animation:tapped===h.id?"pop 0.4s ease":"none",
                  }}>{done?"✓":""}</button>
                  <div onClick={()=>{setSel(h.id);setView("detail");}} style={{flex:1,cursor:"pointer",minWidth:0}}>
                    <div style={{fontSize:"11px",color:done?cat.dot:"#bbb",marginBottom:"2px",fontFamily:"'DM Sans',sans-serif",letterSpacing:"0.04em",textTransform:"uppercase"}}>{cat.icon} {h.category}</div>
                    <div style={{fontSize:"18px",fontWeight:done?600:400,fontStyle:done?"italic":"normal",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",transition:"all 0.2s"}}>{h.title}</div>
                  </div>
                  <div style={{display:"flex",flexDirection:"column",alignItems:"center",flexShrink:0,gap:"2px"}}>
                    {s>0&&<><div style={{fontSize:"16px"}}>🔥</div><div style={{fontSize:"11px",fontWeight:600,color:cat.dot,fontFamily:"'DM Sans',sans-serif"}}>{s}d</div></>}
                    {done&&<div style={{fontSize:"10px",color:cat.dot,fontFamily:"'DM Sans',sans-serif",fontWeight:600}}>+{POINTS.checkin}pts</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* ── STATS ── */}
      {view==="stats"&&(
        <main style={{padding:"28px 20px",maxWidth:"680px",margin:"0 auto"}}>
          <h2 className="card" style={{fontSize:"32px",fontStyle:"italic",fontWeight:600,letterSpacing:"-0.02em",marginBottom:"24px",animationDelay:"0ms"}}>Your Stats</h2>

          {/* Points card */}
          <div className="card" style={{background:"#1a1a1a",borderRadius:"20px",padding:"24px",marginBottom:"16px",animationDelay:"60ms"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:"16px"}}>
              <div>
                <p style={{fontSize:"11px",color:"#555",fontFamily:"'DM Sans',sans-serif",letterSpacing:"0.08em",textTransform:"uppercase",margin:"0 0 4px"}}>Total Points</p>
                <div style={{fontSize:"48px",fontStyle:"italic",fontWeight:600,color:"#f8f7f4",lineHeight:1}}>{totalPoints.toLocaleString()}</div>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontSize:"32px"}}>{level.icon}</div>
                <div style={{fontSize:"14px",color:"#888",fontFamily:"'DM Sans',sans-serif",marginTop:"4px"}}>{level.name}</div>
              </div>
            </div>
            <div style={{background:"#2a2a2a",borderRadius:"6px",height:"6px",overflow:"hidden",marginBottom:"8px"}}>
              <div style={{height:"100%",background:"linear-gradient(90deg,#a78bfa,#60a5fa)",width:`${levelPct}%`,borderRadius:"6px",transition:"width 1s ease"}}/>
            </div>
            <div style={{display:"flex",justifyContent:"space-between"}}>
              <span style={{fontSize:"11px",color:"#555",fontFamily:"'DM Sans',sans-serif"}}>{totalPoints} pts</span>
              <span style={{fontSize:"11px",color:"#555",fontFamily:"'DM Sans',sans-serif"}}>{level.next} pts to next level</span>
            </div>
          </div>

          {/* Points legend */}
          <div className="card" style={{background:"#fff",borderRadius:"20px",padding:"20px",marginBottom:"16px",border:"1px solid #ece9e3",animationDelay:"100ms"}}>
            <p style={{fontSize:"11px",color:"#bbb",letterSpacing:"0.1em",textTransform:"uppercase",marginBottom:"14px",fontFamily:"'DM Sans',sans-serif"}}>How to earn points</p>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"10px"}}>
              {[
                ["✅","Daily check-in",`+${POINTS.checkin} pts`],
                ["🌟","Perfect day (all habits)",`+${POINTS.perfect} pts`],
                ["3️⃣","3-day streak",`+${POINTS.streak3} pts`],
                ["7️⃣","7-day streak",`+${POINTS.streak7} pts`],
                ["2️⃣","14-day streak",`+${POINTS.streak14} pts`],
                ["🏆","30-day streak",`+${POINTS.streak30} pts`],
              ].map(([ic,l,v])=>(
                <div key={l} style={{display:"flex",alignItems:"center",gap:"10px",padding:"10px",background:"#f8f7f4",borderRadius:"12px"}}>
                  <span style={{fontSize:"18px"}}>{ic}</span>
                  <div>
                    <div style={{fontSize:"13px",fontFamily:"'DM Sans',sans-serif",fontWeight:500}}>{l}</div>
                    <div style={{fontSize:"12px",color:"#22c55e",fontFamily:"'DM Sans',sans-serif",fontWeight:600}}>{v}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Per-habit stats */}
          <div style={{display:"flex",flexDirection:"column",gap:"12px"}}>
            {habits.map((h,i)=>{
              const cat=CATS[h.category]||{icon:"◉",color:"#f0f0f0",dot:"#1a1a1a"};
              const s=calcStreak(h.checkins);
              const l=calcLongest(h.checkins);
              const total=Object.values(h.checkins).filter(Boolean).length;
              const month=last30(h.checkins);
              const monthDone=month.filter(Boolean).length;
              const consistency=Math.round(monthDone/30*100);
              return(
                <div key={h.id} className="card" style={{background:"#fff",border:"1px solid #ece9e3",borderRadius:"20px",padding:"20px",animationDelay:`${150+i*50}ms`}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"14px"}}>
                    <div>
                      <p style={{fontSize:"11px",color:cat.dot,marginBottom:"3px",fontFamily:"'DM Sans',sans-serif",textTransform:"uppercase",letterSpacing:"0.06em"}}>{cat.icon} {h.category}</p>
                      <p style={{fontSize:"18px",fontStyle:"italic",fontWeight:600,margin:0}}>{h.title}</p>
                    </div>
                    <div style={{background:cat.color,borderRadius:"12px",padding:"8px 14px",textAlign:"center"}}>
                      <div style={{fontSize:"11px",color:cat.dot,fontFamily:"'DM Sans',sans-serif",fontWeight:600}}>{consistency}%</div>
                      <div style={{fontSize:"10px",color:cat.dot,fontFamily:"'DM Sans',sans-serif",opacity:0.7}}>30d</div>
                    </div>
                  </div>

                  {/* Stats row */}
                  <div style={{display:"flex",gap:"8px",marginBottom:"14px"}}>
                    {[["🔥",s+"d","streak"],["🏆",l+"d","best"],["✅",total+"d","total"]].map(([ic,v,l_])=>(
                      <div key={l_} style={{flex:1,background:"#f8f7f4",borderRadius:"10px",padding:"10px 8px",textAlign:"center"}}>
                        <div style={{fontSize:"15px"}}>{ic}</div>
                        <div style={{fontSize:"16px",fontWeight:600,letterSpacing:"-0.01em",marginTop:"2px"}}>{v}</div>
                        <div style={{fontSize:"10px",color:"#bbb",fontFamily:"'DM Sans',sans-serif",textTransform:"uppercase",letterSpacing:"0.06em"}}>{l_}</div>
                      </div>
                    ))}
                  </div>

                  {/* Streak meter */}
                  <div style={{marginBottom:"12px"}}>
                    <div style={{display:"flex",justifyContent:"space-between",marginBottom:"5px"}}>
                      <span style={{fontSize:"10px",color:"#bbb",fontFamily:"'DM Sans',sans-serif",textTransform:"uppercase",letterSpacing:"0.06em"}}>Streak meter</span>
                      <span style={{fontSize:"10px",color:cat.dot,fontFamily:"'DM Sans',sans-serif",fontWeight:600}}>{s} / 30 days</span>
                    </div>
                    <div style={{background:"#f0ede8",borderRadius:"6px",height:"8px",overflow:"hidden"}}>
                      <div style={{height:"100%",background:`linear-gradient(90deg,${cat.dot}88,${cat.dot})`,width:`${Math.min(100,(s/30)*100)}%`,borderRadius:"6px",transition:"width 1s ease"}}/>
                    </div>
                    <div style={{display:"flex",justifyContent:"space-between",marginTop:"4px"}}>
                      {[0,3,7,14,30].map(n=>(
                        <div key={n} style={{textAlign:"center"}}>
                          <div style={{width:"1px",height:"4px",background:s>=n?cat.dot:"#e0ddd8",margin:"0 auto"}}/>
                          <span style={{fontSize:"9px",color:s>=n?cat.dot:"#ccc",fontFamily:"'DM Sans',sans-serif"}}>{n}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 30-day heatmap */}
                  <div>
                    <p style={{fontSize:"10px",color:"#bbb",letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:"8px",fontFamily:"'DM Sans',sans-serif"}}>Last 30 days</p>
                    <div style={{display:"grid",gridTemplateColumns:"repeat(10,1fr)",gap:"3px"}}>
                      {month.map((done,i)=>(
                        <div key={i} style={{aspectRatio:"1",borderRadius:"3px",background:done?cat.dot:"#f0ede8",transition:"background 0.2s",boxShadow:done?`0 1px 4px ${cat.dot}44`:"none"}}/>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* ── DETAIL ── */}
      {view==="detail"&&selHabit&&(()=>{
        const h=selHabit;
        const cat=CATS[h.category]||{icon:"◉",color:"#f0f0f0",dot:"#1a1a1a"};
        const done=!!h.checkins[tk];
        const s=calcStreak(h.checkins);
        const l=calcLongest(h.checkins);
        const total=Object.values(h.checkins).filter(Boolean).length;
        const week=last7(h.checkins);
        return(
          <main style={{padding:"28px 20px",maxWidth:"520px",margin:"0 auto",animation:"slideUp 0.3s ease both"}}>
            <button onClick={()=>{setView("today");setSel(null);}} style={{background:"none",border:"none",color:"#bbb",cursor:"pointer",fontSize:"13px",padding:0,marginBottom:"20px",fontFamily:"'DM Sans',sans-serif"}}>← back</button>
            <div style={{background:done?cat.color:"#fff",borderRadius:"24px",padding:"26px",border:`1px solid ${done?"transparent":"#ece9e3"}`,boxShadow:done?"none":"0 1px 4px rgba(0,0,0,0.04)",transition:"background 0.3s"}}>
              <p style={{fontSize:"11px",color:cat.dot,marginBottom:"6px",fontFamily:"'DM Sans',sans-serif",letterSpacing:"0.06em",textTransform:"uppercase"}}>{cat.icon} {h.category}</p>
              <h2 style={{fontSize:"26px",fontStyle:"italic",fontWeight:600,letterSpacing:"-0.02em",margin:"0 0 20px"}}>{h.title}</h2>
              <button onClick={()=>toggle(h.id)} style={{width:"100%",padding:"16px",borderRadius:"14px",background:done?"#1a1a1a":"#f8f7f4",border:`1px solid ${done?"#1a1a1a":"#e8e6e1"}`,color:done?"#f8f7f4":"#bbb",cursor:"pointer",fontSize:"16px",fontWeight:500,letterSpacing:"0.02em",marginBottom:"20px",boxShadow:done?"0 4px 20px rgba(0,0,0,0.12)":"none",transition:"all 0.3s cubic-bezier(0.34,1.2,0.64,1)"}}>
                {done?"✓  Done today  (+"+POINTS.checkin+" pts)":"Mark complete"}
              </button>
              <div style={{display:"flex",gap:"8px",marginBottom:"20px"}}>
                {[["🔥",s+" days","streak"],["🏆",l+" days","best"],["✅",total+" days","total"]].map(([ic,v,l_])=>(
                  <div key={l_} style={{flex:1,background:"rgba(255,255,255,0.6)",borderRadius:"12px",padding:"12px 8px",textAlign:"center"}}>
                    <div style={{fontSize:"16px"}}>{ic}</div>
                    <div style={{fontSize:"16px",fontWeight:600,marginTop:"4px"}}>{v}</div>
                    <div style={{fontSize:"10px",color:"#bbb",fontFamily:"'DM Sans',sans-serif",textTransform:"uppercase",letterSpacing:"0.06em"}}>{l_}</div>
                  </div>
                ))}
              </div>
              <p style={{fontSize:"10px",color:"#bbb",letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:"8px",fontFamily:"'DM Sans',sans-serif"}}>Last 7 days</p>
              <div style={{display:"flex",gap:"5px",marginBottom:"20px"}}>
                {week.map(w=>(
                  <div key={w.key} style={{flex:1,textAlign:"center"}}>
                    <div style={{height:"34px",borderRadius:"8px",background:w.done?cat.dot:"#f0ede8",boxShadow:w.done?`0 2px 8px ${cat.dot}44`:"none",transition:"background 0.3s"}}/>
                    <div style={{fontSize:"10px",color:"#bbb",marginTop:"4px",fontFamily:"'DM Sans',sans-serif"}}>{w.label}</div>
                  </div>
                ))}
              </div>
              {h.note&&<div style={{background:"rgba(255,255,255,0.5)",borderRadius:"12px",padding:"12px 14px",marginBottom:"18px",fontSize:"15px",color:"#888",fontStyle:"italic"}}>"{h.note}"</div>}
              <button onClick={()=>del(h.id)} style={{width:"100%",background:"none",border:"1px solid #e8e6e1",borderRadius:"12px",padding:"11px",color:"#bbb",cursor:"pointer",fontSize:"13px",transition:"all 0.2s"}}>Remove habit</button>
            </div>
          </main>
        );
      })()}

      {/* ── ADD ── */}
      {view==="add"&&(
        <main style={{padding:"28px 20px",maxWidth:"480px",margin:"0 auto",animation:"slideUp 0.3s ease both"}}>
          <h2 style={{fontSize:"30px",fontStyle:"italic",fontWeight:600,letterSpacing:"-0.02em",marginBottom:"24px"}}>New Habit</h2>
          <div style={{display:"flex",flexDirection:"column",gap:"18px"}}>
            {[{label:"What's your habit?",key:"title",ph:"e.g. Evening walk"},{label:"Why it matters (optional)",key:"note",ph:"Your motivation…"}].map(f=>(
              <div key={f.key}>
                <label style={{fontSize:"11px",color:"#bbb",letterSpacing:"0.1em",textTransform:"uppercase",display:"block",marginBottom:"8px",fontFamily:"'DM Sans',sans-serif"}}>{f.label}</label>
                <input value={form[f.key]} onChange={e=>setForm(p=>({...p,[f.key]:e.target.value}))} placeholder={f.ph} style={inp}/>
              </div>
            ))}
            <div>
              <label style={{fontSize:"11px",color:"#bbb",letterSpacing:"0.1em",textTransform:"uppercase",display:"block",marginBottom:"10px",fontFamily:"'DM Sans',sans-serif"}}>Category</label>
              <div style={{display:"flex",flexDirection:"column",gap:"7px"}}>
                {Object.entries(CATS).map(([cat,meta])=>(
                  <button key={cat} onClick={()=>setForm(p=>({...p,category:cat}))} style={{
                    background:form.category===cat?meta.color:"#fff",
                    border:`1px solid ${form.category===cat?meta.dot:"#e8e6e1"}`,
                    borderRadius:"12px",padding:"12px 16px",cursor:"pointer",
                    color:form.category===cat?"#1a1a1a":"#bbb",
                    fontSize:"15px",textAlign:"left",
                    fontFamily:"'Cormorant Garamond',serif",fontStyle:form.category===cat?"italic":"normal",
                    fontWeight:form.category===cat?600:400,transition:"all 0.2s",
                  }}>{meta.icon} {cat}</button>
                ))}
              </div>
            </div>
            <button onClick={addHabit} style={{background:"#1a1a1a",border:"none",borderRadius:"14px",padding:"16px",color:"#f8f7f4",cursor:"pointer",fontSize:"16px",fontWeight:500,letterSpacing:"0.02em",boxShadow:"0 4px 16px rgba(0,0,0,0.12)",transition:"transform 0.15s"}}>
              Add habit →
            </button>
          </div>
        </main>
      )}
    </div>
  );
}
