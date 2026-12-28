// Opens the app without internet and shows alerts. Online, the newest version always wins.
const FILES=['./','index.html','style.css','app.js','data.js','texts.js','store.js','manifest.json','icon.png'];
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open('jobs-app').then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'no-cache'})))))});
addEventListener('activate',e=>e.waitUntil(clients.claim()));
addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  // no-cache asks the server whether the file changed, so that all parts of the app come from the same version
  e.respondWith(fetch(u.href,{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open('jobs-app').then(k=>k.put(u.origin+u.pathname,c)))}return r}).catch(async()=>await(await caches.open('jobs-app')).match(u.origin+u.pathname)||Response.error()));
});
// iPhones stop delivering alerts to an app that receives one without showing it, so something is always shown.
addEventListener('push',e=>{
  let n={};try{n=e.data.json()}catch{}
  e.waitUntil(registration.showNotification(n.title||'Jobs',{body:n.body||'Open the app to see what is new.',icon:'icon.png',tag:n.tag||'jobs',renotify:true}));
});
addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>l.length?l[0].focus():clients.openWindow('./')));
});
