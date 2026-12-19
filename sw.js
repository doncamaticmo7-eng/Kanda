const prefix='kanda-hse-shell-'+encodeURIComponent(new URL(self.registration.scope).pathname)+'-',version=prefix+'8.8-cloud'
const paths=['./','index.html','cloud-config.js','storage.js','field.js','inspection-tools.js','attendance.js','vault.js','dashboard.js','workspace.js','report.js','report-template.js','access.js','locale.js','theme.css','install.js','logo.jpeg','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','icon-maskable.png']
const urls=paths.map(p=>new URL(p,self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(version)
 await Promise.all(urls.filter((_,i)=>i!==1).map(async url=>{
 const r=await fetch(url,{cache:'reload',credentials:'same-origin'})
 if(!r.ok||r.redirected)throw Error('Unavailable asset')
 if(url===urls[0]){if(!(await r.clone().text()).includes('id="installBar"'))throw Error('Unexpected document')}
 else if((r.headers.get('content-type')||'').includes('text/html'))throw Error('Unexpected asset')
 await c.put(url,r)
 }))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==version)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const req=e.request,url=new URL(req.url)
 if(req.method!=='GET'||url.search||!urls.includes(url.href))return
 const key=url.href===urls[1]?urls[0]:url.href
 e.respondWith((async()=>{
 const c=await caches.open(version)
 try{const response=await fetch(req);if(response.status>=500){const cached=await c.match(key);if(cached)return cached}return response}catch(err){const r=await c.match(key);if(r)return r;throw err}
 })())
})
self.addEventListener('push',e=>{
 // Generic lock-screen content: authenticated app retrieves actual project alert.
 e.waitUntil(self.registration.showNotification('KANDA HSE',{body:'Шинэ шуурхай мэдээлэл / 新通知',icon:'icon-192.png',badge:'icon-192.png',tag:'kanda-alert',data:{url:self.registration.scope}}))
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 e.waitUntil((async()=>{const all=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const c of all){if(c.url.startsWith(self.registration.scope)){await c.focus();c.postMessage({type:'kanda-alert'});return}}await self.clients.openWindow(self.registration.scope)})())
})
