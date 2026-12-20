const prefix = 'valve-tracker-web:' + self.registration.scope + ':'
const cacheName = prefix + '__BUILD_VERSION__'
const files = __PRECACHE_FILES__
const index = new URL('index.html', self.registration.scope).href

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName)
    .then(cache => cache.addAll(files.map(file=>new Request(new URL(file,self.registration.scope), {cache:'reload'}))))
    .then(()=>self.skipWaiting()))
})
self.addEventListener('activate', event => {
  // One previous cache protects hashed chunks still referenced by an open page during an update.
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(prefix)&&key!==cacheName).slice(0,-1).map(key=>caches.delete(key))))
    .then(()=>self.clients.claim()))
})
self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  const scope = new URL(self.registration.scope)
  if (request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname)) return
  if (request.mode==='navigate') {
    event.respondWith(fetch(request,{cache:'no-cache'}).then(async response=>{
      if(response.ok)return response
      return await (await caches.open(cacheName)).match(index) ?? response
    }).catch(()=>caches.open(cacheName).then(cache=>cache.match(index))))
    return
  }
  // Only cache this application's static files. Game API responses belong to IndexedDB.
  if (!/^\/(?:assets|heroes|profile|pwa)\//.test('/'+url.pathname.slice(scope.pathname.length)) && !files.includes(url.pathname.slice(scope.pathname.length))) return
  event.respondWith(caches.open(cacheName).then(async cache=>{
    const saved = await cache.match(request)
    if (saved) return saved
    if (url.pathname.startsWith(scope.pathname+'assets/')) {
      const previous = (await caches.keys()).filter(key=>key.startsWith(prefix)&&key!==cacheName).at(-1)
      const oldChunk = previous ? await (await caches.open(previous)).match(request) : undefined
      if (oldChunk) return oldChunk
    }
    const response = await fetch(request)
    if (response.ok && response.type==='basic') await cache.put(request,response.clone())
    return response
  }))
})
