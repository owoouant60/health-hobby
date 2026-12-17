/* 건강이 취미입니다. 모으기 앱: 모두 묶기(압축 파일 .zip 만들기·읽기)
   묶은 파일 안:
     건강이 취미입니다.json  — 모은 것 전부(고치기 전 것까지), 사진·영상 목록, 적다 만 글
     사진과 영상/…           — 사진·영상 파일 그대로
     읽어 보세요.txt         — 여는 방법과 모은 글(앱이 없어도 읽을 수 있게)
   다른 휴대폰의 앱에 이 파일을 넣으면 적은 그대로 다시 모인다. 컴퓨터 '가져오기'도 이 파일을 받는다.
   사진·영상은 이미 압축된 것이라 그대로 넣고(빨리 묶이게), 글은 줄여서 넣는다. */
(function (G) {
  'use strict';

  const JSON_NAME = '건강이 취미입니다.json', MEDIA_DIR = '사진과 영상/', README = '읽어 보세요.txt';
  const enc = new TextEncoder();

  /* ---------- 틀림 검사 값(CRC-32): 압축을 풀 때 파일이 깨지지 않았는지 보는 값 ---------- */
  const TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crcAdd(crc, u) {
    let c = crc ^ 0xFFFFFFFF;
    for (let i = 0; i < u.length; i++) c = TABLE[(c ^ u[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function bufOf(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => no(f.error); f.readAsArrayBuffer(blob); });
  }
  /* 큰 파일도 조금씩 읽어서 검사 값을 낸다(휴대폰 메모리를 아끼려고) */
  async function crcOf(blob, step) {
    const CH = 4 * 1024 * 1024;
    let crc = 0;
    for (let o = 0; o < blob.size; o += CH) {
      crc = crcAdd(crc, new Uint8Array(await bufOf(blob.slice(o, o + CH))));
      if (step) step(Math.min(blob.size, o + CH));
    }
    return crc;
  }
  /* 글 줄이기(안 되는 브라우저면 그대로 넣는다) */
  async function deflate(u) {
    if (typeof CompressionStream === 'undefined') return null;
    try {
      const out = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
      return out.length < u.length ? out : null;
    } catch (e) { return null; }
  }
  async function inflate(blob) {
    if (typeof DecompressionStream === 'undefined') throw named('이 브라우저로는 묶은 파일을 풀 수 없어요. 크롬이나 사파리를 새것으로 바꿔 주세요.', 'NoInflate');
    return new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
  }
  const named = (msg, name) => { const e = new Error(msg); e.name = name; return e; };

  /* ---------- 묶기 ----------
     files: [{ name, blob }] 또는 [{ name, bytes(Uint8Array), squeeze:true }]  (squeeze: 줄여서 넣기)
     tick(i, n, done, all): 얼마나 했는지 알려 줄 곳(파일 i / n개, done / all 바이트) */
  async function zip(files, tick) {
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const parts = [], central = [];
    const all = files.reduce((s, f) => s + (f.bytes ? f.bytes.length : f.blob.size), 0);
    let off = 0, done = 0;
    for (let i = 0; i < files.length; i++) {
      const f = files[i], nameU = enc.encode(f.name);
      let data, method = 0, crc, usize;
      if (f.bytes) {
        crc = crcAdd(0, f.bytes); usize = f.bytes.length;
        const z = f.squeeze ? await deflate(f.bytes) : null;
        if (z) { data = new Blob([z]); method = 8; } else data = new Blob([f.bytes]);
      } else {
        data = f.blob; usize = f.blob.size; crc = await crcOf(f.blob, d => { if (tick) tick(i, files.length, done + d, all); });
      }
      done += usize;
      const csize = data.size;
      if (usize > 0xFFFFFFFE || off + 30 + nameU.length + csize > 0xFFFFFFFE) throw named('모은 것이 너무 커서(4GB 넘게) 한 파일로 묶을 수 없어요.', 'TooBig');
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);   /* 0x0800: 이름은 UTF-8(한글) */
      h.setUint16(8, method, true); h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true);
      h.setUint32(14, crc, true); h.setUint32(18, csize, true); h.setUint32(22, usize, true);
      h.setUint16(26, nameU.length, true); h.setUint16(28, 0, true);
      parts.push(h.buffer, nameU, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, method, true); c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true);
      c.setUint32(16, crc, true); c.setUint32(20, csize, true); c.setUint32(24, usize, true);
      c.setUint16(28, nameU.length, true); c.setUint32(42, off, true);
      central.push(c.buffer, nameU);
      off += 30 + nameU.length + csize;
      if (tick) tick(i + 1, files.length, done, all);
    }
    const cdSize = central.reduce((s, b) => s + b.byteLength, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [e.buffer]), { type: 'application/zip' });
  }

  /* ---------- 풀기: 파일을 다 읽지 않고 필요한 것만 꺼낸다 ---------- */
  async function unzip(file) {
    const size = file.size, tailLen = Math.min(size, 65557);
    if (size < 22) throw named('묶은 파일이 아니에요', 'NotZip');
    const tail = new DataView(await bufOf(file.slice(size - tailLen)));
    let at = -1;
    for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { at = i; break; }
    if (at < 0) throw named('묶은 파일이 아니거나 깨졌어요', 'NotZip');
    const count = tail.getUint16(at + 10, true), cdSize = tail.getUint32(at + 12, true), cdOff = tail.getUint32(at + 16, true);
    if (cdOff + cdSize > size) throw named('묶은 파일이 끝까지 오지 않았어요. 다시 받아 주세요.', 'Broken');
    const cd = new DataView(await bufOf(file.slice(cdOff, cdOff + cdSize)));
    const dec = new TextDecoder(), list = new Map();
    let p = 0;
    for (let n = 0; n < count && p + 46 <= cd.byteLength; n++) {
      if (cd.getUint32(p, true) !== 0x02014b50) break;
      const nlen = cd.getUint16(p + 28, true), xlen = cd.getUint16(p + 30, true), clen = cd.getUint16(p + 32, true);
      const name = dec.decode(new Uint8Array(cd.buffer, p + 46, nlen));
      list.set(name, { method: cd.getUint16(p + 10, true), crc: cd.getUint32(p + 16, true), csize: cd.getUint32(p + 20, true), usize: cd.getUint32(p + 24, true), off: cd.getUint32(p + 42, true) });
      p += 46 + nlen + xlen + clen;
    }
    async function blob(name, type) {
      const x = list.get(name);
      if (!x) return null;
      const h = new DataView(await bufOf(file.slice(x.off, x.off + 30)));
      if (h.getUint32(0, true) !== 0x04034b50) throw named('묶은 파일이 깨졌어요', 'Broken');
      const start = x.off + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      if (start + x.csize > size) throw named('묶은 파일이 끝까지 오지 않았어요. 다시 받아 주세요.', 'Broken');
      const raw = file.slice(start, start + x.csize, type || '');
      if (x.method === 0) return raw;
      if (x.method === 8) { const b = await inflate(raw); return type ? new Blob([b], { type }) : b; }
      throw named('풀 수 없는 방식으로 묶인 파일이에요', 'Method');
    }
    /* 꺼내면서 깨지지 않았는지 본다 */
    async function bytes(name) {
      const b = await blob(name);
      if (!b) return null;
      const u = new Uint8Array(await bufOf(b));
      if (u.length !== list.get(name).usize || crcAdd(0, u) !== list.get(name).crc) throw named(name + '이(가) 깨졌어요. 파일을 다시 받아 주세요.', 'Broken');
      return u.buffer;
    }
    return { names: Array.from(list.keys()), has: n => list.has(n), blob, bytes, text: async n => { const b = await bytes(n); return b ? dec.decode(b) : null; } };
  }
  /* 앞 몇 글자로 묶은 파일(.zip)인지 본다 */
  async function isZip(file) {
    const u = new Uint8Array(await bufOf(file.slice(0, 4)));
    return u[0] === 0x50 && u[1] === 0x4B && u[2] === 3 && u[3] === 4;
  }

  G.PACK = { JSON_NAME, MEDIA_DIR, README, zip, unzip, isZip, crcAdd };
})(self);
