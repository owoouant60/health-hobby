/* 건강이 취미입니다. 모으기 앱의 일꾼(서비스 워커)
   화면 파일을 휴대폰에 담아 두어 인터넷이 없어도 열리게 한다.
   인터넷이 되면 늘 새 파일을 받아 쓰고(고친 앱이 바로 들어오게), 안 되면 담아 둔 것을 쓴다.
   모은 것(글·사진·영상)은 여기서 다루지 않는다: 화면이 휴대폰 저장소(store.js)에 바로 넣는다.
   하나 예외: 안드로이드에서 다른 앱의 '공유 → 건강 취미'로 받은 묶은 파일은 잠깐 맡아 두었다가 화면에 넘긴다. */
const CACHE = 'health-collect-15', INBOX = 'share-inbox';
const FILES = ['./', 'index.html', 'store.js', 'pack.js', 'heic.js', 'ai.js', 'site.js', 'look.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== 'fonts' && k !== INBOX).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* 화면 파일: 인터넷에서 먼저(4초 안에), 안 되면 담아 둔 것 */
async function shell(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok && res.type === 'basic') c.put(req, res.clone());
    return res;
  });
  net.catch(() => {});
  const late = new Promise(ok => setTimeout(ok, 4000, null));
  let res = null;
  try { res = await Promise.race([net, late]); } catch (e) {}
  if (res) return res;
  const hit = (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? (await c.match('index.html')) || (await c.match('./')) : null);
  if (hit) return hit;
  return net;   /* 담아 둔 것도 없으면 인터넷을 끝까지 기다린다 */
}
/* 손글씨 글씨체: 한 번 받으면 담아 둔다(인터넷이 없을 때도 같은 글씨로) */
async function font(req) {
  const c = await caches.open('fonts'), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone());
  return res;
}

/* 공유로 받은 파일: 맡아 두고 '내보내기' 화면으로 보낸다(화면이 '넣을까요?' 하고 묻는다) */
async function shared(req) {
  const home = new URL('./', self.location.href).href;
  let file = null;
  try {
    const form = await req.formData();
    file = form.getAll('file').find(f => f && typeof f === 'object' && f.size > 0) || null;
  } catch (e) {}
  if (!file) return Response.redirect(home + '?shared=no#send', 303);
  const c = await caches.open(INBOX);
  await c.put('inbox', new Response(file, { headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-Size': String(file.size), 'X-Name': encodeURIComponent(file.name || '받은 파일.zip') } }));
  return Response.redirect(home + '?shared=1#send', 303);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'POST' && url.origin === self.location.origin && url.pathname.endsWith('/share-target')) { e.respondWith(shared(req)); return; }
  if (req.method !== 'GET') return;
  if (url.origin === self.location.origin) e.respondWith(shell(req));
  else if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) e.respondWith(font(req));
});
