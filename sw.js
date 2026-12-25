/* Keeps the player on the phone so it opens with no signal. Change V whenever any file changes. Songs are kept separately (store.js) and never pass through here. */
const V='practice-player-25', FILES=['./','index.html','style.css','store.js','sound.js','app.js','songs.js','lyrics.js','export.js','stretch.js','takes.js','record.js','rec.js','measure.js','mini.js','copies.js','tune.js','SignalsmithStretch.js','manifest.webmanifest','icon-180.png','icon-512.png'];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('practice-player-')&&n!==V).map(n=>caches.delete(n)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
