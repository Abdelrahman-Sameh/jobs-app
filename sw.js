// Opens the app without internet. Online, the newest version always wins.
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open('jobs-app').then(c=>c.addAll(['./','index.html','style.css','app.js','store.js','manifest.json','icon.png'])))});
addEventListener('activate',e=>e.waitUntil(clients.claim()));
addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open('jobs-app').then(k=>k.put(e.request,c)))}return r}).catch(async()=>await(await caches.open('jobs-app')).match(e.request,{ignoreSearch:true})||Response.error()));
});
