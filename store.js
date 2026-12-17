/* 건강이 취미입니다. 모으기 앱: 휴대폰 안의 저장소(IndexedDB)
   entries: 모은 것(글, 사진·영상 목록, 영상 주소, 있었던 날, 고치기 전 것)
   media:   사진·영상 파일
   unsent:  아직 내보내지 않은 것('e:번호')
   지금은 모으기만 한다. 나누기(분류)는 나중에 컴퓨터에서 한다. */
(function (G) {
  'use strict';

  /* ---------- 저장소 열기 ---------- */
  let dbp = null;
  function db() {
    return dbp || (dbp = new Promise((ok, no) => {
      const r = indexedDB.open('health-collect', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('entries', { keyPath: 'id' });
        d.createObjectStore('media', { keyPath: 'name' });
        d.createObjectStore('unsent');
      };
      r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); dbp = null; }; ok(d); };
      r.onerror = () => { dbp = null; no(r.error); };
    }));
  }
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  /* 한 번에 처리하는 일. fn 안에서는 저장소 일만 기다린다(다른 기다림이 끼면 중간에 닫힌다) */
  function tx(names, mode, fn) {
    return db().then(d => new Promise((ok, no) => {
      const t = d.transaction(names, mode);
      let out, bad = null;
      const fail = e => { bad = e; try { t.abort(); } catch (x) {} };
      try { Promise.resolve(fn(t)).then(v => { out = v; }, fail); } catch (e) { fail(e); }
      t.oncomplete = () => bad ? no(bad) : ok(out);
      t.onabort = () => no(bad || t.error || new Error('저장하지 못했어요'));
    }));
  }

  /* ---------- 사진·영상 ---------- */
  const MEDIA_TYPES = { '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.gif':'image/gif', '.webp':'image/webp',
    '.mp4':'video/mp4', '.m4v':'video/mp4', '.webm':'video/webm', '.mov':'video/quicktime' };
  const EXT_OF = { 'image/jpeg':'.jpg', 'image/png':'.png', 'image/gif':'.gif', 'image/webp':'.webp',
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
  const body = e => JSON.stringify([e.text || '', e.files || [], e.links || [], e.day || '']);
  const usedBy = list => { const s = new Set(); list.forEach(e => [e].concat(e.history || []).forEach(v => (v.files || []).forEach(f => s.add(f.file)))); return s; };

  /* 아무 글에도 쓰이지 않는 사진·영상을 지운다(같은 tx 안에서) */
  async function sweep(t) {
    const used = usedBy(await req(t.objectStore('entries').getAll()));
    const names = await req(t.objectStore('media').getAllKeys());
    names.forEach(n => { if (!used.has(n)) t.objectStore('media').delete(n); });
  }

  /* ---------- 모으기 ----------
     d: { id(고칠 때), day, text, links, items: [{file, name, kind, blob?}] } — blob이 있는 것은 새로 넣는 파일 */
  function saveEntry(d) {
    const now = new Date();
    return tx(['entries', 'media', 'unsent'], 'readwrite', async t => {
      const E = t.objectStore('entries'), M = t.objectStore('media');
      const have = new Set(await req(M.getAllKeys()));
      for (const it of d.items || []) {
        if (!it.blob) continue;
        M.put({ name: it.file, blob: it.blob, type: MEDIA_TYPES[(/\.[a-z0-9]+$/.exec(it.file) || [''])[0]] || it.blob.type, size: it.blob.size, orig: cleanName(it.name) });
        have.add(it.file);
      }
      const e = { day: DAY.test(d.day || '') ? d.day : ymd(now), text: cleanText(d.text),
        files: fileList(d.items, have), links: linkList(d.links) };
      if (!e.text && !e.files.length && !e.links.length) throw new Error('적은 것이 없어요');
      const old = d.id ? await req(E.get(d.id)) : null;
      let out;
      if (old) {
        if (body(old) === body(e)) return old;
        const hist = (old.history || []).concat([{ text: old.text, files: old.files, links: old.links, day: old.day, at: old.edited || old.made }]);
        out = Object.assign({}, old, e, { edited: stamp(now), history: hist.slice(-50) });
      } else {
        if (d.id) throw new Error('고치려던 것을 찾지 못했어요');
        out = Object.assign({ id: digits(now) + '-' + hex(3), made: stamp(now), edited: '', history: [] }, e);
      }
      E.put(out);
      t.objectStore('unsent').put(1, 'e:' + out.id);
      await sweep(t);
      return out;
    });
  }
  function deleteEntry(id) {
    return tx(['entries', 'media', 'unsent'], 'readwrite', async t => {
      t.objectStore('entries').delete(String(id));
      t.objectStore('unsent').delete('e:' + id);
      await sweep(t);
    });
  }
  const getMedia = name => tx(['media'], 'readonly', t => req(t.objectStore('media').get(String(name))));

  /* 저장된 것 전체: { entries, media: Map(이름 → 크기), unsent: Set } */
  function overview() {
    return tx(['entries', 'media', 'unsent'], 'readonly', async t => {
      const entries = await req(t.objectStore('entries').getAll());
      const media = new Map();
      await new Promise((ok, no) => {   /* 파일 내용은 읽지 않고 크기만 센다 */
        const c = t.objectStore('media').openCursor();
        c.onsuccess = () => { const x = c.result; if (!x) return ok(); media.set(x.value.name, x.value.size || (x.value.blob && x.value.blob.size) || 0); x.continue(); };
        c.onerror = () => no(c.error);
      });
      const unsent = new Set(await req(t.objectStore('unsent').getAllKeys()));
      return { entries, media, unsent };
    });
  }
  const markSent = keys => tx(['unsent'], 'readwrite', t => { keys.forEach(k => t.objectStore('unsent').delete(k)); });

  /* ---------- 내보낸 파일로 되살리기(다른 휴대폰이나 다시 깐 앱으로 옮길 때) ----------
     같은 번호가 있으면 나중에 고친 쪽을 남긴다. 되살린 것은 이미 내보낸 것으로 친다 */
  function b64Blob(s, type) {
    const parts = [], CH = 4 * 1024 * 1024;   /* 4의 배수로 잘라야 글자를 맞게 되돌린다 */
    for (let o = 0; o < s.length; o += CH) {
      const bin = atob(s.slice(o, o + CH)), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      parts.push(u);
    }
    return new Blob(parts, { type });
  }
  async function restore(d) {
    if (!d || typeof d !== 'object' || d.app !== '건강이 취미입니다' || !Array.isArray(d.entries)) throw new Error('이 앱의 \'내보내기\'로 만든 파일이 아니에요');
    const media = d.media && typeof d.media === 'object' ? d.media : {};
    const blobs = [];
    for (const name of Object.keys(media)) {
      const type = mediaType(name);
      if (!type || typeof media[name] !== 'string') continue;
      try { blobs.push({ name, blob: b64Blob(media[name], type), type }); } catch (e) {}
    }
    const got = { entries: 0, media: 0, same: 0 };
    await tx(['entries', 'media'], 'readwrite', async t => {
      const E = t.objectStore('entries'), M = t.objectStore('media');
      const have = new Set(await req(M.getAllKeys()));
      blobs.forEach(b => { if (!have.has(b.name)) { M.put({ name: b.name, blob: b.blob, type: b.type, size: b.blob.size, orig: '' }); have.add(b.name); got.media++; } });
      for (const x of d.entries) {
        if (!x || !ID.test(String(x.id || '')) || !STAMP.test(String(x.made || ''))) continue;
        const e = { id: x.id, made: x.made, edited: STAMP.test(String(x.edited || '')) ? x.edited : '', day: DAY.test(String(x.day || '')) ? x.day : x.made.slice(0, 10),
          text: cleanText(x.text), files: fileList(x.files, have), links: linkList(x.links),
          history: (Array.isArray(x.history) ? x.history : []).filter(h => h && typeof h === 'object').slice(-50)
            .map(h => ({ text: cleanText(h.text), files: fileList(h.files, have), links: linkList(h.links), day: DAY.test(String(h.day || '')) ? h.day : '', at: STAMP.test(String(h.at || '')) ? h.at : '' })) };
        if (!e.text && !e.files.length && !e.links.length) continue;
        const old = await req(E.get(e.id));
        if (old && (body(old) === body(e) || (e.edited || e.made) <= (old.edited || old.made))) { got.same++; continue; }
        E.put(e);
        got.entries++;
      }
      await sweep(t);
    });
    return got;
  }

  G.STORE = { MEDIA_TYPES, MAX_MEDIA, MAX_TEXT, mediaType, extOf, newMediaName, pad, ymd, hm, stamp, usedBy,
    saveEntry, deleteEntry, getMedia, overview, markSent, restore };
})(self);
