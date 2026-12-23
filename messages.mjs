/* בניית נוסח ההתראות. בלי שמות קורסים – הם מופיעים רק בתוך המערכת */
export const CATS={commanders:"מפקדים",instructors:"מדריכים",instr_officers:"קציני הדרכה",rmd:"רמ״די הדרכה",school:"כלל ביה״ס"};
const KINDS={alert:"פקודת התראה",summon:"הור״ז",approve:"אישור תוכניות",summary:"סיכום"};
const DAYS=["ראשון","שני","שלישי","רביעי","חמישי","שישי","שבת"];
const dow=iso=>new Date(iso+"T12:00:00Z").getUTCDay();
const add=(iso,n)=>{const d=new Date(iso+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const count=n=>n===1?"משימה אחת":`${n} משימות`;
const kinds=l=>Object.keys(KINDS).map(k=>[KINDS[k],l.filter(t=>t.kind===k).length]).filter(x=>x[1]).map(([k,n])=>n>1?`${k} (${n})`:k).join(", ");
const perCat=l=>Object.keys(CATS).map(c=>[CATS[c],l.filter(t=>t.cat===c).length]).filter(x=>x[1]).map(([c,n])=>`${c} ${n}`).join(" · ");
const kindsPerCat=l=>Object.keys(CATS).map(c=>[CATS[c],l.filter(t=>t.cat===c)]).filter(x=>x[1].length).map(([c,x])=>`${c}: ${kinds(x)}`).join("\n");

export function tasksOf(courses){
  const out=[];
  for(const c of courses){ if(c.status==="cancelled")continue;
    for(const t of c.tasks||[]) if(KINDS[t.kind]&&t.due) out.push({kind:t.kind,due:t.due,done:!!t.done,cat:c.cat}); }
  return out;
}
/* mode: daily (בוקר, ובראשון גם פתיחת שבוע) / summary (חמישי, רק למי שעל כל המדורים) */
export function messageFor(officer,all,today,mode){
  if(!officer)return null;
  const over=!!officer.overseer; if(!over&&!CATS[officer.cat])return null;
  const mine=over?all:all.filter(t=>t.cat===officer.cat);
  const from=add(today,-dow(today)),to=add(from,6);
  const week=mine.filter(t=>t.due>=from&&t.due<=to);
  if(mode==="summary"){
    if(!over||!week.length)return null;
    const left=week.filter(t=>!t.done);
    return {title:`סיכום השבוע: ${week.length-left.length} מתוך ${week.length} בוצעו`,body:left.length?`נשארו: ${perCat(left)}`:"כל המשימות בוצעו",hash:"#track-week",tag:"summary"};
  }
  const open=week.filter(t=>!t.done), now=open.filter(t=>t.due===today);
  if(dow(today)===0){
    const late=mine.filter(t=>!t.done&&t.due<today);
    if(!open.length&&!late.length)return null;
    const lines=[];
    if(over){ if(open.length)lines.push(perCat(open)); if(now.length)lines.push(`להיום: ${count(now.length)}`); }
    else for(let i=0;i<7;i++){const d=add(from,i),l=open.filter(t=>t.due===d);if(l.length)lines.push(`${i===0?"היום":"יום "+DAYS[i]}: ${kinds(l)}`);}
    if(late.length)lines.push(`באיחור: ${count(late.length)}`);
    const where=over?"השבוע בכל המדורים":"השבוע";
    return {title:open.length?`${where}: ${count(open.length)}`:`${where}: אין משימות חדשות`,body:lines.join("\n"),hash:open.length?"#track-week":"#track-late",tag:"daily"};
  }
  if(!now.length)return null;
  return {title:`להיום: ${count(now.length)}`,body:over?kindsPerCat(now):kinds(now),hash:"#track-day",tag:"daily"};
}
/* מה לשלוח עכשיו, לפי שעון ישראל ומה שכבר נשלח היום */
export function dueModes(now,state){
  const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now).map(x=>[x.type,x.value]));
  const today=`${p.year}-${p.month}-${p.day}`,m=+p.hour*60+ +p.minute,modes=[];
  if(m>=440&&m<780&&state.daily!==today)modes.push("daily");                 // 07:20–13:00
  if(dow(today)===4&&m>=950&&m<1290&&state.summary!==today)modes.push("summary"); // חמישי 15:50–21:30
  return {today,modes};
}
