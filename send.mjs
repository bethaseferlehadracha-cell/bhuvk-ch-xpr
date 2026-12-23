/* שליחת התראות. רץ ב-GitHub Actions. המפתח הסודי נמצא ב-Secrets בשם VAPID_PRIVATE */
import * as webpush from "web-push";
import {tasksOf,messageFor,dueModes} from "./messages.mjs";
const PROJECT="management-f690d",API_KEY="AIzaSyDGc2Nnf4C-P7FJ5utuexiGF-DqG53eH9Q";
const VAPID_PUBLIC="BFd86FUWQlctzeqi7-opCztrlb959KLRgeE44JNuGqHv6-Xoi1vYoMw40ieV44OrCJgm3GeCrV3w_RYloPGtrQE";
const BASE=process.env.FIRESTORE_BASE||`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const [owner,repo]=(process.env.GITHUB_REPOSITORY||"example/app").split("/");
const SITE=`https://${owner}.github.io/${repo}/`;
const ALLOWED=[/^fcm\.googleapis\.com$/,/\.push\.apple\.com$/,/\.push\.services\.mozilla\.com$/,/\.notify\.windows\.com$/];

const dec=v=>v==null||"nullValue" in v?null:"stringValue" in v?v.stringValue:"integerValue" in v?+v.integerValue:"doubleValue" in v?v.doubleValue:"booleanValue" in v?v.booleanValue:
  "arrayValue" in v?(v.arrayValue.values||[]).map(dec):"mapValue" in v?fields(v.mapValue.fields):null;
const fields=f=>Object.fromEntries(Object.entries(f||{}).map(([k,v])=>[k,dec(v)]));
async function api(path,opt={}){
  const u=`${BASE}/${path}${path.includes("?")?"&":"?"}key=${API_KEY}`;
  const r=await fetch(u,{...opt,headers:{"Content-Type":"application/json",Referer:SITE}});
  if(r.status===404)return null;
  if(!r.ok)throw new Error(`Firestore ${opt.method||"GET"} ${path.split("?")[0]} → ${r.status}${r.status===403?" (חסרה הרשאה ב-Security Rules)":""}`);
  return r.json();
}
async function list(col){
  const out=[];let tok="";
  do{const j=await api(`${col}?pageSize=300${tok?"&pageToken="+encodeURIComponent(tok):""}`);(j?.documents||[]).forEach(d=>out.push({_id:d.name.split("/").pop(),...fields(d.fields)}));tok=j?.nextPageToken||"";}while(tok);
  return out;
}
const saveState=st=>api("hc_push/_state",{method:"PATCH",body:JSON.stringify({fields:Object.fromEntries(Object.entries(st).map(([k,v])=>[k,{stringValue:String(v)}]))})});

if(!process.env.VAPID_PRIVATE)throw new Error("חסר Secret בשם VAPID_PRIVATE");
webpush.setVapidDetails(SITE,VAPID_PUBLIC,process.env.VAPID_PRIVATE.trim());
const docs=await list("hc_push"),old=docs.find(d=>d._id==="_state")||{},state={daily:old.daily||"",summary:old.summary||""};
const devices=docs.filter(d=>d.uid&&d.sub);
const force=process.env.MODE||"",{today,modes}=dueModes(new Date(),state);
const run=force?[force]:modes;
console.log(`תאריך ${today} · מכשירים רשומים ${devices.length} · לשליחה: ${run.join(", ")||"אין"}`);
if(!run.length)process.exit(0);
const [officers,courses]=await Promise.all([list("officers"),list("courses")]);
const all=tasksOf(courses);let failed=0;
for(const mode of run){
  let sent=0,none=0,bad=0;
  for(const d of devices){
    const o=officers.find(x=>(x.id||x._id)===d.uid);
    const msg=mode==="test"?{title:"בדיקה: ההתראות עובדות",body:"לחיצה פותחת את משימות השבוע",hash:"#track-week",tag:"test"}:messageFor(o,all,today,mode);
    if(!msg||!o){none++;continue;}
    try{
      const sub=JSON.parse(d.sub),h=new URL(sub.endpoint);
      if(h.protocol!=="https:"||!ALLOWED.some(r=>r.test(h.hostname)))throw new Error("כתובת לא מוכרת");
      await webpush.sendNotification(sub,JSON.stringify(msg),{TTL:12*3600,urgency:"high"});sent++;
    }catch(e){
      if(e.statusCode===404||e.statusCode===410){await api(`hc_push/${d._id}`,{method:"DELETE"}).catch(()=>{});none++;}
      else{bad++;console.warn(`נכשל (${d.device||"?"}): ${e.statusCode||e.message}`);}
    }
  }
  console.log(`${mode}: נשלחו ${sent}, ללא הודעה ${none}, נכשלו ${bad}`);
  if(bad&&!sent)failed++;
  else if(!force){state[mode]=today;await saveState(state);}
}
if(failed)process.exit(1);
