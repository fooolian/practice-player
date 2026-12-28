/* Keeps the player on the phone so it opens with no signal. Change V whenever any file changes. Songs are kept separately (store.js) and never pass through here. */
const V='practice-player-44', FILES=['./','index.html','style.css','store.js','sound.js','app.js','songs.js','lyrics.js','write.js','export.js','stretch.js','takes.js','record.js','ring.js','room.js','comp.js','shape.js','pads.js','desk.js','page.js','ducks.js','tempo.js','jog.js','rec.js','measure.js','mini.js','learn.js','feedback.js','edit.js','copies.js','newer.js','tune.js','SignalsmithStretch.js','manifest.webmanifest','icon-180.png','icon-512.png'];
/* The new files are fetched beside the old ones, which stay in use until the page says it's a good moment (newer.js). Fetched while they were being put online, some could still be the old ones: then it isn't kept, and the next look tries again. Up to version 40 the page couldn't say anything, so after those it takes over at once. */
addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(V), n=V.split('-').pop();
  try{await c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));if(!(await(await c.match('app.js')).text()).includes(`VERSION='${n}'`))throw new Error('files of two versions')}catch(x){await caches.delete(V);throw x}
  if((await caches.keys()).some(k=>/^practice-player-\d+$/.test(k)&&+k.slice(16)<41)) await skipWaiting();
})()));
addEventListener('message',e=>{if(e.data==='take over')skipWaiting()});
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('practice-player-')&&n!==V).map(n=>caches.delete(n)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
