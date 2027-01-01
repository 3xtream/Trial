const SHELL='wk-shell-v6',MEDIA='wk-media';
const FILES=['./','index.html','data.js','coach.js','manifest.webmanifest','icons/192.png','icons/512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==SHELL&&n!==MEDIA).map(n=>caches.delete(n)))).then(()=>clients.claim())));
async function media(req){
  const c=await caches.open(MEDIA);
  let r=await c.match(req.url);
  if(!r){r=await fetch(req.url);if(r.status===200)await c.put(req.url,r.clone());}
  const m=/bytes=(\d+)-(\d*)/.exec(req.headers.get('range')||'');
  if(!m||r.status!==200)return r;
  const b=await r.blob(),s=+m[1],end=m[2]?Math.min(+m[2],b.size-1):b.size-1;
  return new Response(b.slice(s,end+1),{status:206,headers:{'Content-Type':r.headers.get('Content-Type')||'video/mp4','Content-Range':`bytes ${s}-${end}/${b.size}`,'Content-Length':end-s+1,'Accept-Ranges':'bytes'}});
}
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(/\/(videos|images)\//.test(u.pathname))e.respondWith(media(e.request));
  else e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)));
});
