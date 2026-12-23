/* מרכז ההכשרות – קבלת התראות כשהאתר סגור */
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("push",e=>{
  let d={};try{d=e.data.json();}catch(_){}
  e.waitUntil(self.registration.showNotification(d.title||"מרכז ההכשרות",{
    body:d.body||"",icon:"icon-192.png",tag:d.tag||"hc",renotify:true,dir:"rtl",lang:"he",data:{hash:d.hash||"#track-week"}}));
});
self.addEventListener("notificationclick",e=>{
  e.notification.close();
  const hash=(e.notification.data||{}).hash||"#track-week";
  e.waitUntil((async()=>{
    const list=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const c=list.find(x=>x.url.startsWith(self.registration.scope));
    if(c){try{await c.focus();}catch(_){}c.postMessage({hash});return;}
    await self.clients.openWindow(self.registration.scope+hash);
  })());
});
