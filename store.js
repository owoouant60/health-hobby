/* 건강이 취미입니다. 모으기 앱: 휴대폰 안의 저장소(IndexedDB)
   entries: 모은 것(글, 사진·영상 목록, 영상 주소, 있었던 날, 고치기 전 것)
   media:   사진·영상 파일 { name, type, size, orig, blob 또는 data }
   unsent:  아직 내보내지 않은 것('e:번호')
   AI 이름표: entries 하나에 tags(이름표 목록)와 tagOf(이름표를 붙인 글의 표시)가 붙는다.
     글을 고치면 tagOf가 맞지 않게 되어 다시 붙인다. 이름표는 ai.js가 받아 온다.
   AI 영상 정리: entries 하나에 guides = { 유튜브 영상 번호: { at, title, sum, tags, steps:[{s,e,t,how}] } }가 붙는다.
     그 기록에 그 영상 주소가 있을 때만 남는다. 못 한 것은 { err(쉬운 말), why(구글이 알려 준 말), at }(이 휴대폰에만, 내보내지 않는다).
     자막으로 정리한 것은 src: 'script'. 그때는 시간을 모르는 장면(s: -1)도 있을 수 있다.
   영상 그림: entries 하나에 pics = { 영상 번호: { 칸 묶음: [그림 이름 또는 ''(아직 빈 칸)] } }가 붙는다.
     사람이 영상을 보다가 직접 캡처해서 넣는 그림. 칸 묶음 -1은 첫 장면 앞(정리한 것이 없으면 모두 여기), 0부터는 그 번째 장면 뒤.
     영상 주소를 빼도 그림은 지우지 않는다(자료가 사라지지 않게).
     －로 뺀 그림은 picsOut(뺀 그림 보관함)으로 옮겨 두고, '완전히 지우기'를 해야 지운다. 보관함은 이 휴대폰에만 둔다.
   자막: entries 하나에 scripts = { 영상 번호: 붙여 넣은 자막 글 }(AI가 영상을 못 볼 때 이 글로 정리한다).
   주의할 점: entries 하나에 caution = 글(있을 때만). 글처럼 고치면 고치기 전 것이 남는다.
   넣은 곳(구경하기): entries 하나에 places = [{ to:'body', layer, part(없으면 null) } 또는 { to:'pose'|'food', kind, name }].
     사람이 고른 것만 저장한다. places가 없으면 화면이 글과 이름표를 보고 넣을 곳을 그때그때 고른다(빈 목록이면 구경하기에 넣지 않음).
     pin: 구경하기의 '여기에 적기'로 적은 곳 하나(앱이 고르는 곳에 늘 더한다).
     read: AI가 글을 적힌 그대로 읽은 것 { of: 글 표시, items: [{ k: 'p'(문제)|'d'(한 것)|'c'(달라진 것), s: 적힌 말, at: 넣을 곳|null }] }.
       글을 고치면 맞지 않게 되어 쓰지 않는다. 사람이 고른 places와 같이 두면 나중에 AI가 얼마나 맞게 골랐는지 볼 수 있다.

   휴대폰마다 다른 점 두 가지를 피해 간다.
   1) 사진·영상을 파일(Blob) 그대로 넣지 못하는 곳이 있다(카카오톡 같은 앱 안의 브라우저 등).
      그래서 먼저 파일로 넣어 보고, 안 되면 바이트(ArrayBuffer) 그대로 넣는다.
   2) 저장소 일 중간에 다른 기다림(await)을 끼우면 일이 닫혀 버리는 브라우저가 있다.
      그래서 한 번의 일(transaction) 안에서는 기다리지 않고, 읽기와 쓰기를 나눠서 한다. */
(function (G) {
  'use strict';

  /* ---------- 저장소 열기 ---------- */
  let dbp = null;
  function db() {
    return dbp || (dbp = new Promise((ok, no) => {
      let r;
      try { r = indexedDB.open('health-collect', 2); } catch (e) { dbp = null; no(e); return; }
      r.onupgradeneeded = ev => {
        const d = r.result;
        if (ev.oldVersion < 1) {
          d.createObjectStore('entries', { keyPath: 'id' });
          d.createObjectStore('media', { keyPath: 'name' });
          d.createObjectStore('unsent');
        }
        /* 2판: 사진·영상 크기만 따로 셀 수 있게(파일 내용을 읽지 않고) */
        const m = r.transaction.objectStore('media');
        if (!m.indexNames.contains('size')) m.createIndex('size', 'size');
      };
      r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); dbp = null; }; ok(d); };
      r.onerror = () => { dbp = null; no(r.error); };
    }));
  }
  /* 한 번의 일. fn은 요청만 내고 기다리지 않는다. fn이 돌려준 것(결과를 담을 상자)을 일이 끝나면 돌려준다 */
  function tx(names, mode, fn) {
    return db().then(d => new Promise((ok, no) => {
      let t, out;
      try { t = d.transaction(names, mode); } catch (e) { no(e); return; }
      t.oncomplete = () => ok(out);
      t.onabort = () => no(t.error || new Error('저장소 일이 멈췄어요'));
      try { out = fn(t); } catch (e) { try { t.abort(); } catch (x) {} no(e); }
    }));
  }

  /* ---------- 사진·영상 ---------- */
  const MEDIA_TYPES = { '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.gif':'image/gif', '.webp':'image/webp',
    '.heic':'image/heic', '.heif':'image/heif',   /* JPG로 못 바꾼 HEIC 사진은 원본 그대로 */
    '.mp4':'video/mp4', '.m4v':'video/mp4', '.webm':'video/webm', '.mov':'video/quicktime' };
  const EXT_OF = { 'image/jpeg':'.jpg', 'image/png':'.png', 'image/gif':'.gif', 'image/webp':'.webp', 'image/heic':'.heic', 'image/heif':'.heif',
    'video/mp4':'.mp4', 'video/webm':'.webm', 'video/quicktime':'.mov' };
  const MEDIA_NAME = /^\d{8}-\d{6}-[0-9a-f]{6}(\.[a-z0-9]{3,4})$/;   /* 컴퓨터(server.py)와 같은 이름 짓기 */
  const mediaType = name => { const m = MEDIA_NAME.exec(String(name || '')); return m ? MEDIA_TYPES[m[1]] || null : null; };
  const MAX_MEDIA = 100 * 1024 * 1024;   /* 파일 하나에 100MB까지(휴대폰 저장 공간과 내보내는 파일 크기 때문에) */
  /* 넣을 수 있는 파일이면 확장자('.jpg' 등), 아니면 '' */
  function extOf(file) {
    const e = (/\.[a-z0-9]{3,4}$/i.exec(file.name || '') || [''])[0].toLowerCase();
    if (MEDIA_TYPES[e]) return e === '.jpeg' ? '.jpg' : e;
    return EXT_OF[(file.type || '').toLowerCase()] || '';
  }
  /* 파일 내용을 바이트로 읽는다(오래된 브라우저도 되게) */
  function bufOf(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => no(f.error); f.readAsArrayBuffer(blob); });
  }
  const named = (msg, name) => { const e = new Error(msg); e.name = name; return e; };

  /* ---------- 날짜와 번호 ---------- */
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
  const stamp = d => ymd(d) + ' ' + hm(d);                                   /* 2026-12-17 15:30 */
  const digits = d => ymd(d).replace(/-/g, '') + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
  const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
  const newMediaName = (ext, d) => digits(d).slice(0, 8) + '-' + digits(d).slice(8) + '-' + hex(3) + ext;

  /* ---------- 글 다듬기 ---------- */
  const MAX_TEXT = 5000;
  const DAY = /^\d{4}-\d{2}-\d{2}$/, STAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/, ID = /^\d{14}-[0-9a-f]{4,8}$/;
  const cleanText = v => String(v || '').replace(/\r/g, '').split('\n').map(l => l.replace(/\s+$/, '')).join('\n').trim().slice(0, MAX_TEXT);
  const cleanName = v => String(v || '').replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  const linkList = v => (Array.isArray(v) ? v : []).map(u => String(u || '').trim())
    .filter((u, i, a) => /^https?:\/\/[^\s<>"']{4,300}$/.test(u) && a.indexOf(u) === i).slice(0, 5);
  /* 사진·영상 목록: 저장소에 있는 파일만 남긴다 */
  function fileList(v, have) {
    const out = [];
    for (const x of Array.isArray(v) ? v : []) {
      const f = String(x && x.file || ''), kind = mediaType(f);
      if (kind && have.has(f) && !out.some(o => o.file === f)) out.push({ file: f, name: cleanName(x.name) || f, kind: kind.split('/')[0] });
    }
    return out.slice(0, 30);
  }
  const MAX_CAUTION = 1000;
  const cleanCaution = v => cleanText(v).slice(0, MAX_CAUTION);
  const body = e => JSON.stringify([e.text || '', e.files || [], e.links || [], e.day || ''].concat(e.caution ? [e.caution] : []));
  /* 넣은 곳 다듬기(구경하기). 이름들은 화면(site.js)이 알아서 맞지 않는 것은 보여 주지 않는다 */
  const PID = /^[a-z]{2,12}$/;
  function placeList(v) {
    const out = [], seen = new Set();
    (Array.isArray(v) ? v : []).forEach(x => {
      if (!x || typeof x !== 'object') return;
      let o = null;
      if (x.to === 'body' && PID.test(String(x.layer || ''))) o = { to: 'body', layer: x.layer, part: PID.test(String(x.part || '')) ? x.part : null };
      else if ((x.to === 'pose' || x.to === 'food') && PID.test(String(x.kind || ''))) o = { to: x.to, kind: x.kind, name: one(x.name, 20) };
      if (!o) return;
      const k = JSON.stringify(o);
      if (!seen.has(k) && out.length < 12) { seen.add(k); out.push(o); }
    });
    return out;
  }
  /* AI 이름표: 글의 표시(글이 바뀌면 달라진다)와 이름표 다듬기 */
  function textKey(v) {
    const s = cleanText(v);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0') + s.length.toString(16);
  }
  const TAGOF = /^[0-9a-f]{9,16}$/;
  const tagList = v => {
    const out = [];
    (Array.isArray(v) ? v : []).forEach(t => { const s = String(t == null ? '' : t).replace(/^[#\s]+/, '').replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20); if (s && !out.includes(s)) out.push(s); });
    return out.slice(0, 5);
  };
  const tagged = e => !!(e && e.tagOf && e.tagOf === textKey(e.text));
  /* AI가 글을 읽은 것 다듬기. 맞지 않으면 null */
  const RK = ['p', 'd', 'c'];
  function readOf(v) {
    if (!v || typeof v !== 'object' || !TAGOF.test(String(v.of || ''))) return null;
    const items = [];
    (Array.isArray(v.items) ? v.items : []).forEach(x => {
      if (!x || typeof x !== 'object' || !RK.includes(x.k) || items.length >= 12) return;
      const s = one(x.s, 40);
      if (s) items.push({ k: x.k, s, at: x.at ? placeList([x.at])[0] || null : null });
    });
    return { of: v.of, items };
  }
  const wasRead = e => !!(e && e.read && e.read.of && e.read.of === textKey(e.text));
  const pinOf = v => v ? placeList([v])[0] || null : null;

  /* 유튜브: 주소 → 영상 번호(11자). 아니면 '' */
  function ytId(u) {
    try {
      const x = new URL(String(u || '')), h = x.hostname.replace(/^(www|m|music)\./, '');
      let id = '';
      if (h === 'youtu.be') id = x.pathname.slice(1).split('/')[0];
      else if (h === 'youtube.com' || h === 'youtube-nocookie.com') {
        const m = /^\/(?:shorts|embed|live)\/([^/?#]+)/.exec(x.pathname);
        id = m ? m[1] : x.pathname === '/watch' ? (x.searchParams.get('v') || '') : '';
      }
      return /^[\w-]{11}$/.test(id) ? id : '';
    } catch (e) { return ''; }
  }
  /* 기록에 든 유튜브 영상 번호들(영상 주소 칸 + 글 속 주소, 겹치지 않게) */
  function vidsOf(e) {
    const out = [];
    const add = u => { const id = ytId(u); if (id && !out.includes(id)) out.push(id); };
    for (const m of String(e && e.text || '').matchAll(/https?:\/\/[^\s<>"']+/g)) add(m[0].replace(/[.,!?)\]]+$/, ''));
    ((e && e.links) || []).forEach(add);
    return out;
  }
  const one = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  /* 영상 정리 하나 다듬기. 장면이 없으면 null */
  function guideOne(g) {
    if (!g || typeof g !== 'object' || g.err) return null;
    const steps = [];
    (Array.isArray(g.steps) ? g.steps : []).slice(0, 12).forEach(x => {
      if (!x || typeof x !== 'object') return;
      const s = Math.floor(Number(x.s)), t = one(x.t, 80);
      if (t && Number(x.s) === -1) { steps.push({ s: -1, e: -1, t, how: one(x.how, 30) }); return; }   /* 시간을 모르는 장면(자막에 시간이 없을 때) */
      if (!(s >= 0 && s <= 86400) || !t) return;
      let e = Math.floor(Number(x.e));
      if (!(e > s && e <= 86400 + 600)) e = s + 20;
      steps.push({ s, e, t, how: one(x.how, 30) });
    });
    if (!steps.length) return null;
    if (steps.every(x => x.s >= 0)) steps.sort((a, b) => a.s - b.s);
    const out = { at: STAMP.test(String(g.at || '')) ? g.at : '', title: one(g.title, 100), sum: one(g.sum, 80), tags: tagList(g.tags), steps };
    if (g.src === 'script') out.src = 'script';
    return out;
  }
  /* 영상 정리 묶음 다듬기: 그 기록에 있는 영상의 것만, 못 한 것(err)은 keepErr일 때만 */
  function guideMap(v, vids, keepErr) {
    const out = {};
    if (!v || typeof v !== 'object') return out;
    vids.forEach(id => {
      const g = v[id];
      if (!g || typeof g !== 'object') return;
      if (g.err) { if (keepErr) { out[id] = { err: one(g.err, 300), at: STAMP.test(String(g.at || '')) ? g.at : '' }; if (g.why) out[id].why = one(g.why, 300); } return; }
      const c = guideOne(g);
      if (c) out[id] = c;
    });
    return out;
  }
  const guideKeys = e => Object.keys(guideMap(e && e.guides, vidsOf(e), false)).sort().join(',');

  /* 영상 그림 칸 다듬기. have: 있는 사진 이름들(없으면 따지지 않는다), dropEmpty: 빈 칸은 뺀다(내보낼 때) */
  const VID = /^[\w-]{11}$/, MAX_PICS = 60, MAX_SCRIPT = 30000;
  const isPic = n => { const t = mediaType(n); return !!t && t.startsWith('image/'); };
  function picMap(v, have, dropEmpty) {
    const out = {};
    if (!v || typeof v !== 'object') return out;
    Object.keys(v).slice(0, 30).forEach(vid => {
      const gv = v[vid];
      if (!VID.test(vid) || !gv || typeof gv !== 'object') return;
      const gs = {};
      let n = 0;
      Object.keys(gv).map(Number).filter(k => Number.isInteger(k) && k >= -1 && k < 100).sort((a, b) => a - b).forEach(k => {
        const a = [];
        (Array.isArray(gv[k]) ? gv[k] : []).forEach(x => {
          const s = String(x == null ? '' : x);
          if (n >= MAX_PICS) return;
          if (!s) { if (!dropEmpty) { a.push(''); n++; } return; }
          if (isPic(s) && (!have || have.has(s)) && !a.includes(s)) { a.push(s); n++; }
        });
        if (a.length) gs[k] = a;
      });
      if (Object.keys(gs).length) out[vid] = gs;
    });
    return out;
  }
  /* 그림 이름들(빈 칸 빼고) */
  function picFiles(e) {
    const out = [], p = e && e.pics;
    if (p && typeof p === 'object') Object.keys(p).forEach(v => { const g = p[v]; if (g && typeof g === 'object') Object.keys(g).forEach(k => { if (Array.isArray(g[k])) g[k].forEach(n => { if (n) out.push(String(n)); }); }); });
    return out;
  }
  /* 두 쪽 그림을 합친다: a를 그대로 두고 b에만 있는 그림을 같은 칸 묶음 끝에 붙인다(어느 쪽 그림도 잃지 않게) */
  function picUnion(a, b) {
    const out = JSON.parse(JSON.stringify(a || {}));
    Object.keys(b || {}).forEach(vid => {
      const have = new Set(picFiles({ pics: { [vid]: out[vid] || {} } }));
      Object.keys(b[vid]).forEach(k => b[vid][k].forEach(n => {
        if (!n || have.has(n)) return;
        out[vid] = out[vid] || {};
        (out[vid][k] = out[vid][k] || []).push(n);
        have.add(n);
      }));
    });
    return picMap(out, null, false);
  }
  /* 정리한 장면이 n개일 때, 그보다 뒤에 걸린 칸 묶음은 마지막 장면 뒤로 모은다 */
  function picClamp(gs, n) {
    if (!gs || !(n > 0)) return gs;
    const out = {};
    Object.keys(gs).map(Number).sort((a, b) => a - b).forEach(k => { const kk = k >= n ? n - 1 : k; out[kk] = (out[kk] || []).concat(gs[k]); });
    return out;
  }
  const cleanScript = v => String(v == null ? '' : v).replace(/\r/g, '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, MAX_SCRIPT);
  function scriptMap(v) {
    const out = {};
    if (!v || typeof v !== 'object') return out;
    Object.keys(v).slice(0, 30).forEach(vid => { const s = VID.test(vid) ? cleanScript(v[vid]) : ''; if (s) out[vid] = s; });
    return out;
  }
  /* 쓰이는 사진·영상 이름: 지금 것 + 고치기 전 것 + 영상 그림(내보낼 때 묶는 것) */
  const usedBy = list => { const s = new Set(); list.forEach(e => { [e].concat(Array.isArray(e.history) ? e.history : []).forEach(v => (Array.isArray(v && v.files) ? v.files : []).forEach(f => f && s.add(f.file))); picFiles(e).forEach(n => s.add(n)); }); return s; };
  /* 뺀 그림 보관함: entries 하나에 picsOut = [{ n(그림 이름), v(영상 번호), k(있던 칸 묶음), at }].
     －로 뺀 그림은 바로 지우지 않고 여기 둔다(되살리기 / 완전히 지우기). 이 휴대폰에만 두고 내보내지 않는다 */
  const BIN_MAX = 300;
  function binMap(e) {
    const act = new Set(picFiles(e)), seen = new Set(), out = [];
    (Array.isArray(e && e.picsOut) ? e.picsOut : []).forEach(x => {
      if (!x || typeof x !== 'object') return;
      const n = String(x.n || ''), v = String(x.v || ''), k = Number(x.k);
      if (!isPic(n) || !VID.test(v) || act.has(n) || seen.has(n)) return;
      seen.add(n);
      out.push({ n, v, k: Number.isInteger(k) && k >= -1 && k < 100 ? k : -1, at: String(x.at || '').slice(0, 20) });
    });
    return out.slice(-BIN_MAX);
  }
  /* 이 휴대폰에 남겨 둘 사진·영상: 쓰이는 것 + 뺀 그림 보관함 */
  const keptBy = list => { const s = usedBy(list); list.forEach(e => (Array.isArray(e && e.picsOut) ? e.picsOut : []).forEach(x => { if (x && x.n) s.add(String(x.n)); })); return s; };

  /* ---------- 읽기 ---------- */
  /* 모은 것 전부와 사진·영상 이름(파일 내용은 읽지 않는다) */
  function snapshot() {
    return tx(['entries', 'media'], 'readonly', t => {
      const box = { entries: [], names: [] };
      t.objectStore('entries').getAll().onsuccess = e => { box.entries = e.target.result || []; };
      t.objectStore('media').getAllKeys().onsuccess = e => { box.names = e.target.result || []; };
      return box;
    });
  }
  /* 저장된 것 전체: { entries, media: Map(이름 → 크기), unsent: Set } */
  function overview() {
    return tx(['entries', 'media', 'unsent'], 'readonly', t => {
      const box = { entries: [], media: new Map(), unsent: new Set() };
      t.objectStore('entries').getAll().onsuccess = e => { box.entries = e.target.result || []; };
      const c = t.objectStore('media').index('size').openKeyCursor();
      c.onsuccess = () => { const x = c.result; if (x) { box.media.set(x.primaryKey, x.key); x.continue(); } };
      t.objectStore('unsent').getAllKeys().onsuccess = e => { box.unsent = new Set(e.target.result || []); };
      return box;
    });
  }
  /* 사진·영상 하나: 어떻게 넣었든 Blob으로 돌려준다 */
  function getMedia(name) {
    return tx(['media'], 'readonly', t => {
      const box = {};
      t.objectStore('media').get(String(name)).onsuccess = e => { box.m = e.target.result; };
      return box;
    }).then(({ m }) => {
      if (!m) return null;
      const blob = m.blob || (m.data ? new Blob([m.data], { type: m.type || '' }) : null);
      return { name: m.name, type: m.type, size: m.size, orig: m.orig, blob };
    });
  }

  /* ---------- 쓰기 ---------- */
  const STORES = ['entries', 'media', 'unsent'];
  /* 새 사진·영상과 다른 쓰기를 한 번에 한다. 파일 그대로(Blob) 넣다가 안 되면 바이트 그대로 넣는다 */
  async function writeWith(list, more) {
    const put = asBlob => tx(STORES, 'readwrite', t => {
      const M = t.objectStore('media');
      list.forEach(m => M.put(asBlob
        ? { name: m.name, type: m.type, size: m.buf.byteLength, orig: m.orig, blob: new Blob([m.buf], { type: m.type }) }
        : { name: m.name, type: m.type, size: m.buf.byteLength, orig: m.orig, data: m.buf }));
      more(t);
    });
    if (!list.length) return put(true);
    try { return await put(true); }
    catch (e) {
      try { return await put(false); }
      catch (e2) { throw e2 && e2.name === 'QuotaExceededError' ? e2 : (e || e2); }
    }
  }
  /* 아무 글에도 쓰이지 않는 사진·영상을 지운다(뺀 그림 보관함에 있는 것은 남긴다) */
  function sweep() {
    return tx(['entries', 'media'], 'readwrite', t => {
      const a = t.objectStore('entries').getAll(), b = t.objectStore('media').getAllKeys();
      b.onsuccess = () => {
        const used = keptBy(a.result || []);
        (b.result || []).forEach(n => { if (!used.has(n)) t.objectStore('media').delete(n); });
      };
    }).catch(() => {});
  }
  /* 새로 넣는 파일을 미리 읽어 둔다(저장소 일 안에서는 기다릴 수 없어서) */
  async function readItems(items) {
    const out = [];
    for (const it of items || []) {
      if (!it.blob) continue;
      let buf;
      try { buf = await bufOf(it.blob); }
      catch (e) { throw named((cleanName(it.name) || '파일') + '을(를) 읽지 못했어요. 다시 골라 주세요.', 'ReadError'); }
      out.push({ name: it.file, type: mediaType(it.file) || it.blob.type || '', buf, orig: cleanName(it.name) });
    }
    return out;
  }

  /* ---------- 모으기 ----------
     d: { id(고칠 때), day, text, links, caution, places(고른 곳이 있을 때만), pin(새로 적을 때 '여기에 적기'로 고른 곳), items: [{file, name, kind, blob?}] } — blob이 있는 것은 새로 넣는 파일 */
  async function saveEntry(d) {
    const now = new Date();
    const snap = await snapshot();
    const list = await readItems(d.items);
    const have = new Set(snap.names);
    list.forEach(m => have.add(m.name));
    const e = { day: DAY.test(d.day || '') ? d.day : ymd(now), text: cleanText(d.text),
      files: fileList(d.items, have), links: linkList(d.links) };
    const cau = cleanCaution(d.caution);
    if (cau) e.caution = cau;
    if (!e.text && !e.files.length && !e.links.length) throw named('적은 것이 없어요', 'Empty');
    const old = d.id ? snap.entries.find(x => x.id === d.id) : null;
    let out;
    if (old) {
      const pl = Array.isArray(d.places) ? placeList(d.places) : null;
      const samePl = !pl || JSON.stringify(pl) === JSON.stringify(placeList(old.places));
      if (body(old) === body(e) && samePl) return old;
      if (body(old) === body(e)) { await setPlaces(old.id, pl); return Object.assign({}, old, { places: pl }); }
      const h = { text: old.text, files: old.files, links: old.links, day: old.day, at: old.edited || old.made };
      if (old.caution) h.caution = old.caution;
      const hist = (old.history || []).concat([h]);
      out = Object.assign({}, old, e, { edited: stamp(now), history: hist.slice(-50) });
      if (!e.caution) delete out.caution;
      if (pl) out.places = pl;
      /* 영상 정리는 아직 기록에 남은 영상의 것만 둔다 */
      if (out.guides) { out.guides = guideMap(out.guides, vidsOf(out), true); if (!Object.keys(out.guides).length) delete out.guides; }
    } else {
      if (d.id) throw named('고치려던 것을 찾지 못했어요', 'NotFound');
      out = Object.assign({ id: digits(now) + '-' + hex(3), made: stamp(now), edited: '', history: [] }, e);
      if (Array.isArray(d.places)) out.places = placeList(d.places);
      const pin = pinOf(d.pin);
      if (pin) out.pin = pin;
    }
    await writeWith(list, t => { t.objectStore('entries').put(out); t.objectStore('unsent').put(1, 'e:' + out.id); });
    await sweep();
    return out;
  }
  async function deleteEntry(id) {
    await tx(['entries', 'unsent'], 'readwrite', t => { t.objectStore('entries').delete(String(id)); t.objectStore('unsent').delete('e:' + id); });
    await sweep();
  }
  const markSent = keys => tx(['unsent'], 'readwrite', t => { keys.forEach(k => t.objectStore('unsent').delete(k)); });
  /* AI가 받아 온 이름표 넣기. 그사이 글을 고쳤으면(key가 다르면) 넣지 않고 false.
     err: 이름표를 못 붙인 이유(그 글은 다시 보내지 않는다) */
  async function setTags(id, tags, key, err, read) {
    let done = false;
    await tx(['entries', 'unsent'], 'readwrite', t => {
      const s = t.objectStore('entries');
      s.get(String(id)).onsuccess = ev => {
        const e = ev.target.result;
        if (!e || textKey(e.text) !== key) return;
        e.tags = tagList(tags); e.tagOf = key;
        if (err) e.tagErr = String(err).slice(0, 200); else delete e.tagErr;
        if (Array.isArray(read)) { const r = readOf({ of: key, items: read }); if (r) e.read = r; }
        s.put(e);
        t.objectStore('unsent').put(1, 'e:' + e.id);   /* 이름표가 붙은 것도 다음에 같이 내보낸다 */
        done = true;
      };
    });
    return done;
  }
  /* AI가 정리한 영상 넣기. g: 정리한 것, { err: 못 한 이유 }, 또는 null(지우기: 다시 정리할 때).
     그사이 그 영상 주소를 뺐으면 넣지 않고 false */
  async function setGuide(id, vid, g) {
    let done = false;
    const at = stamp(new Date());
    const val = g === null ? null : g && g.err ? Object.assign({ err: one(g.err, 300), at }, g.why ? { why: one(g.why, 300) } : {}) : guideOne(Object.assign({}, g, { at }));
    if (val === undefined || (g !== null && !val)) return false;
    await tx(['entries', 'unsent'], 'readwrite', t => {
      const s = t.objectStore('entries');
      s.get(String(id)).onsuccess = ev => {
        const e = ev.target.result;
        if (!e || (val && !vidsOf(e).includes(vid))) return;
        const gs = Object.assign({}, e.guides && typeof e.guides === 'object' ? e.guides : {});
        if (val) gs[vid] = val; else delete gs[vid];
        if (Object.keys(gs).length) e.guides = gs; else delete e.guides;
        /* 장면 수가 바뀌었으면 마지막 장면보다 뒤에 걸린 그림을 마지막 장면 뒤로 */
        if (val && !val.err) { const p = picMap(e.pics, null, false); if (p[vid]) { p[vid] = picClamp(p[vid], val.steps.length); e.pics = p; } }
        s.put(e);
        if (val && !val.err) t.objectStore('unsent').put(1, 'e:' + e.id);   /* 정리한 것도 다음에 같이 내보낸다 */
        done = true;
      };
    });
    return done;
  }

  /* 영상 그림 칸 고치기. change(칸 묶음들) → 바꾼 칸 묶음들. items: 새로 넣는 그림 [{ file, name, blob }]
     그림 파일과 칸을 한 번에 저장한다. 칸에서 빠진 그림은 지우지 않고 뺀 그림 보관함으로 옮긴다 */
  async function editPics(id, vid, change, items) {
    if (!VID.test(String(vid))) return false;
    const list = await readItems(items);
    let done = false;
    const at = stamp(new Date());
    await writeWith(list, t => {
      const s = t.objectStore('entries');
      s.get(String(id)).onsuccess = ev => {
        const e = ev.target.result;
        if (!e) return;
        const all = picMap(e.pics, null, false), before = all[vid] || {};
        all[vid] = change(JSON.parse(JSON.stringify(before))) || {};
        const p = picMap(all, null, false), now = new Set(picFiles({ pics: p })), out = [];
        Object.keys(before).forEach(k => before[k].forEach(n => { if (n && !now.has(n)) out.push({ n, v: vid, k: Number(k), at }); }));
        if (Object.keys(p).length) e.pics = p; else delete e.pics;
        const bin = binMap({ pics: p, picsOut: (Array.isArray(e.picsOut) ? e.picsOut : []).concat(out) });
        if (bin.length) e.picsOut = bin; else delete e.picsOut;
        s.put(e);
        t.objectStore('unsent').put(1, 'e:' + e.id);
        done = true;
      };
    });
    await sweep();
    return done;
  }
  /* 뺀 그림 보관함에서: back이면 있던 칸 묶음 끝으로 되살리고, 아니면 완전히 지운다(파일도 지운다).
     돌려주는 것: true(했음) / 'full'(그 영상 그림 칸이 꽉 참) / false(못 찾음) */
  async function binPic(id, name, back) {
    let done = false;
    await tx(['entries', 'unsent'], 'readwrite', t => {
      const s = t.objectStore('entries');
      s.get(String(id)).onsuccess = ev => {
        const e = ev.target.result;
        if (!e) return;
        const bin = binMap(e), x = bin.find(b => b.n === String(name));
        if (!x) return;
        if (back) {
          const all = picMap(e.pics, null, false), gs = all[x.v] || {};
          if (Object.keys(gs).reduce((c, k) => c + gs[k].length, 0) >= MAX_PICS) { done = 'full'; return; }
          (gs[x.k] = gs[x.k] || []).push(x.n);
          all[x.v] = gs;
          e.pics = picMap(all, null, false);
          t.objectStore('unsent').put(1, 'e:' + e.id);
        }
        const rest = bin.filter(b => b !== x);
        if (rest.length) e.picsOut = rest; else delete e.picsOut;
        s.put(e);
        done = true;
      };
    });
    if (done === true && !back) await sweep();
    return done;
  }
  /* 자막 글 넣기(빈 글이면 뺀다) */
  async function setScript(id, vid, text) {
    if (!VID.test(String(vid))) return false;
    const v = cleanScript(text);
    let done = false;
    await tx(['entries', 'unsent'], 'readwrite', t => {
      const s = t.objectStore('entries');
      s.get(String(id)).onsuccess = ev => {
        const e = ev.target.result;
        if (!e) return;
        const m = scriptMap(e.scripts);
        if (v) m[vid] = v; else delete m[vid];
        if (Object.keys(m).length) e.scripts = m; else delete e.scripts;
        s.put(e);
        t.objectStore('unsent').put(1, 'e:' + e.id);
        done = true;
      };
    });
    return done;
  }

  /* 넣은 곳 고르기(구경하기). list: 고른 곳들(빈 목록이면 구경하기에 넣지 않음), null이면 다시 앱이 고른다 */
  async function setPlaces(id, list) {
    let done = false;
    await tx(['entries', 'unsent'], 'readwrite', t => {
      const s = t.objectStore('entries');
      s.get(String(id)).onsuccess = ev => {
        const e = ev.target.result;
        if (!e) return;
        if (Array.isArray(list)) e.places = placeList(list); else delete e.places;
        s.put(e);
        t.objectStore('unsent').put(1, 'e:' + e.id);
        done = true;
      };
    });
    return done;
  }

  /* ---------- 내보낸 파일로 되살리기(다른 휴대폰이나 다시 깐 앱으로 옮길 때) ----------
     같은 번호가 있으면 나중에 고친 쪽을 남긴다. 되살린 것은 이미 내보낸 것으로 친다 */
  function b64Buf(s) {
    const parts = [], CH = 4 * 1024 * 1024;   /* 4의 배수로 잘라야 글자를 맞게 되돌린다 */
    let total = 0;
    for (let o = 0; o < s.length; o += CH) {
      const bin = atob(s.slice(o, o + CH)), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      parts.push(u); total += u.length;
    }
    const all = new Uint8Array(total);
    let at = 0;
    parts.forEach(u => { all.set(u, at); at += u.length; });
    return all.buffer;
  }
  /* d: 내보낸 파일의 내용
       v3(묶은 파일 .zip): d.media = { 이름: { type, size, orig } }, 파일 내용은 opt.read(이름) → ArrayBuffer
       v2(예전 .txt):      d.media = { 이름: base64 글자 }
     사진·영상은 하나씩 넣는다(큰 영상이 많아도 휴대폰 메모리가 버티게). 글은 마지막에 한 번에 넣는다.
     opt.tick(i, n): 얼마나 했는지 */
  async function restore(d, opt) {
    opt = opt || {};
    if (!d || typeof d !== 'object' || d.app !== '건강이 취미입니다' || !Array.isArray(d.entries)) throw named('이 앱의 \'모두 묶어서 보내기\'로 만든 파일이 아니에요', 'NotOurs');
    const snap = await snapshot();
    const have = new Set(snap.names);
    const media = d.media && typeof d.media === 'object' ? d.media : {};
    const want = usedBy(d.entries.filter(x => x && typeof x === 'object'));
    const todo = Object.keys(media).filter(n => mediaType(n) && !have.has(n) && want.has(n));
    const got = { entries: 0, media: 0, same: 0, more: 0, broken: 0 };
    for (let i = 0; i < todo.length; i++) {
      const name = todo[i], v = media[name];
      let buf = null;
      try {
        if (typeof v === 'string') buf = b64Buf(v);
        else if (opt.read) buf = await opt.read(name);
      } catch (e) { if (e && e.name === 'NoInflate') throw e; buf = null; }
      if (!buf) { got.broken++; continue; }
      await writeWith([{ name, type: mediaType(name), buf, orig: cleanName(v && v.orig) }], () => {});
      have.add(name);
      got.media++;
      if (opt.tick) opt.tick(i + 1, todo.length);
    }
    const byId = new Map(snap.entries.map(e => [e.id, e])), puts = [];
    for (const x of d.entries) {
      if (!x || !ID.test(String(x.id || '')) || !STAMP.test(String(x.made || ''))) continue;
      const e = { id: x.id, made: x.made, edited: STAMP.test(String(x.edited || '')) ? x.edited : '', day: DAY.test(String(x.day || '')) ? x.day : x.made.slice(0, 10),
        text: cleanText(x.text), files: fileList(x.files, have), links: linkList(x.links),
        history: (Array.isArray(x.history) ? x.history : []).filter(h => h && typeof h === 'object').slice(-50)
          .map(h => { const o = { text: cleanText(h.text), files: fileList(h.files, have), links: linkList(h.links), day: DAY.test(String(h.day || '')) ? h.day : '', at: STAMP.test(String(h.at || '')) ? h.at : '' }; const c = cleanCaution(h.caution); if (c) o.caution = c; return o; }) };
      const cau = cleanCaution(x.caution);
      if (cau) e.caution = cau;
      if (Array.isArray(x.places)) e.places = placeList(x.places);
      const xp = pinOf(x.pin);
      if (xp) e.pin = xp;
      if (!e.text && !e.files.length && !e.links.length) continue;
      const xr = readOf(x.read);
      if (xr && xr.of === textKey(e.text)) e.read = xr;
      /* AI 이름표: 그 글에 맞는 것만 옮긴다 */
      if (TAGOF.test(String(x.tagOf || '')) && x.tagOf === textKey(e.text)) { e.tags = tagList(x.tags); e.tagOf = x.tagOf; }
      /* AI 영상 정리: 그 기록에 있는 영상의 것만 옮긴다 */
      const inG = guideMap(x.guides, vidsOf(e), false);
      if (Object.keys(inG).length) e.guides = inG;
      /* 영상 그림과 자막: 늘 두 쪽 것을 합친다(어느 쪽도 잃지 않게) */
      const inP = picMap(x.pics, have, true), inS = scriptMap(x.scripts);
      if (Object.keys(inP).length) e.pics = inP;
      if (Object.keys(inS).length) e.scripts = inS;
      const old = byId.get(e.id);
      if (old) {
        const ne = e.edited || e.made, oe = old.edited || old.made;
        const sameAll = body(old) === body(e) && JSON.stringify(old.history || []) === JSON.stringify(e.history);
        /* 같은 때 고친 같은 것이면: 전에 깨져서 빠진 사진·영상을 이번 파일이 채워 줄 때만 바꾼다 */
        if (sameAll || ne < oe || (ne === oe && usedBy([e]).size <= usedBy([old]).size)) {
          let o = null;
          /* 같은 것인데 이쪽에만 이름표가 없으면 이름표만 받는다 */
          if (sameAll && tagged(e) && !tagged(old)) { o = Object.assign({}, old, { tags: e.tags, tagOf: e.tagOf }); delete o.tagErr; }
          /* 이쪽에서 넣을 곳을 고르지 않았으면 그쪽에서 고른 곳을 받는다 */
          if (e.places && !Array.isArray(old.places)) o = Object.assign(o || Object.assign({}, old), { places: e.places });
          if (e.pin && !old.pin) o = Object.assign(o || Object.assign({}, old), { pin: e.pin });
          /* 이쪽에서 AI가 아직 안 읽었으면 그쪽에서 읽은 것을 받는다 */
          if (e.read && !wasRead(old) && e.read.of === textKey(old.text)) o = Object.assign(o || Object.assign({}, old), { read: e.read });
          /* 이쪽에 없는 영상 정리(또는 못 했던 것)는 받는다 */
          const og = guideMap(old.guides, vidsOf(old), true), ov = vidsOf(old);
          let more = false;
          Object.keys(inG).forEach(id => { if (ov.includes(id) && (!og[id] || og[id].err)) { og[id] = inG[id]; more = true; } });
          if (more) o = Object.assign(o || Object.assign({}, old), { guides: og });
          const oP = picMap(old.pics, null, false), uP = picUnion(oP, inP);
          if (JSON.stringify(uP) !== JSON.stringify(oP)) o = Object.assign(o || Object.assign({}, old), { pics: uP });
          const oS = scriptMap(old.scripts), uS = Object.assign({}, inS, oS);
          if (Object.keys(uS).length !== Object.keys(oS).length) o = Object.assign(o || Object.assign({}, old), { scripts: uS });
          if (o) { byId.set(o.id, o); puts.push(o); got.more++; }
          got.same++; continue;
        }
        if (!tagged(e) && old.tagOf && old.tagOf === textKey(e.text)) { e.tags = tagList(old.tags); e.tagOf = old.tagOf; }   /* 글이 같으면 붙어 있던 이름표는 남긴다 */
        const keepG = Object.assign(guideMap(old.guides, vidsOf(e), false), inG);   /* 영상이 그대로면 정리해 둔 것도 남긴다 */
        if (Object.keys(keepG).length) e.guides = keepG;
        const uP = picUnion(inP, picMap(old.pics, null, false)), uS = Object.assign({}, scriptMap(old.scripts), inS);
        if (Object.keys(uP).length) e.pics = uP;
        if (Object.keys(uS).length) e.scripts = uS;
        if (!e.places && Array.isArray(old.places)) e.places = placeList(old.places);   /* 이 휴대폰에서 고른 넣을 곳은 남긴다 */
        if (!e.pin && old.pin) e.pin = old.pin;
        if (!e.read && wasRead(Object.assign({}, old, { text: e.text }))) e.read = old.read;   /* 글이 같으면 AI가 읽은 것도 남긴다 */
        const ob = binMap(Object.assign({}, old, { pics: e.pics }));   /* 이 휴대폰의 뺀 그림 보관함은 그대로 둔다 */
        if (ob.length) e.picsOut = ob;
      }
      byId.set(e.id, e);
      puts.push(e);
      got.entries++;
    }
    if (puts.length) await tx(['entries'], 'readwrite', t => { puts.forEach(e => t.objectStore('entries').put(e)); });
    await sweep();
    return got;
  }

  G.STORE = { readOf, wasRead, MEDIA_TYPES, MAX_MEDIA, MAX_TEXT, mediaType, extOf, bufOf, newMediaName, pad, ymd, hm, stamp, usedBy,
    saveEntry, deleteEntry, getMedia, overview, markSent, restore, textKey, tagList, tagged, setTags,
    ytId, vidsOf, guideOne, guideMap, guideKeys, setGuide, picMap, picFiles, editPics, binMap, binPic, scriptMap, setScript, MAX_PICS, MAX_SCRIPT,
    placeList, setPlaces, MAX_CAUTION };
})(self);
