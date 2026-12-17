/* 건강이 취미입니다. 모으기 앱: HEIC 사진을 JPG로 바꾸기
   아이폰·갤럭시의 HEIC 사진은 '상자(HEIF)' 안에 HEVC로 줄인 그림 조각(보통 512×512 여러 장)이 들어 있다.
   여기서는 상자를 직접 열어 조각을 꺼내고, 휴대폰에 들어 있는 HEVC 풀개(WebCodecs)로 풀어서 이어 붙인 뒤 JPG로 만든다.
   (다른 곳에서 받아 온 프로그램 없이, 휴대폰 브라우저만 쓴다)
   못 풀면 오류를 던진다: 그때 화면은 원본 HEIC를 그대로 넣는다. */
(function (G) {
  'use strict';

  const named = (msg, name) => { const e = new Error(msg); e.name = name; return e; };
  const isHeic = f => /\.(heic|heif|hif)$/i.test((f && f.name) || '') || /^image\/hei[cf](-sequence)?$/i.test((f && f.type) || '');

  /* ---------- 상자 읽기 ---------- */
  function boxesOf(dv, start, end) {
    const out = [];
    let p = start;
    while (p + 8 <= end) {
      let size = dv.getUint32(p), head = 8;
      const type = String.fromCharCode(dv.getUint8(p + 4), dv.getUint8(p + 5), dv.getUint8(p + 6), dv.getUint8(p + 7));
      if (size === 1) { size = dv.getUint32(p + 8) * 4294967296 + dv.getUint32(p + 12); head = 16; }
      else if (size === 0) size = end - p;
      if (size < head || p + size > end) break;
      out.push({ type, start: p, body: p + head, end: p + size });
      p += size;
    }
    return out;
  }
  const one = (list, type) => list.find(b => b.type === type);
  function uint(dv, p, n) {   /* n 바이트 크기의 수(0, 1, 2, 4, 8) */
    if (n === 0) return 0;
    if (n === 1) return dv.getUint8(p);
    if (n === 2) return dv.getUint16(p);
    if (n === 4) return dv.getUint32(p);
    if (n === 8) return dv.getUint32(p) * 4294967296 + dv.getUint32(p + 4);
    throw named('모르는 숫자 크기', 'HeicFormat');
  }

  function parse(buf) {
    const dv = new DataView(buf), top = boxesOf(dv, 0, buf.byteLength);
    const ftyp = one(top, 'ftyp'), meta = one(top, 'meta');
    if (!ftyp || !meta) throw named('HEIC 파일이 아니에요', 'HeicFormat');
    const mb = boxesOf(dv, meta.body + 4, meta.end);   /* meta는 앞에 4바이트(판·표시)가 있다 */
    const items = new Map();
    const item = id => { if (!items.has(id)) items.set(id, { id, type: '', props: [], extents: [], method: 0, refs: {} }); return items.get(id); };

    /* 첫 그림 번호 */
    const pitm = one(mb, 'pitm');
    if (!pitm) throw named('첫 그림이 없어요', 'HeicFormat');
    const primary = dv.getUint8(pitm.body) === 0 ? dv.getUint16(pitm.body + 4) : dv.getUint32(pitm.body + 4);

    /* 그림 종류 */
    const iinf = one(mb, 'iinf');
    if (iinf) {
      const v = dv.getUint8(iinf.body);
      for (const b of boxesOf(dv, iinf.body + 4 + (v === 0 ? 2 : 4), iinf.end)) {
        if (b.type !== 'infe') continue;
        const iv = dv.getUint8(b.body);
        if (iv < 2) continue;
        const id = iv === 2 ? dv.getUint16(b.body + 4) : dv.getUint32(b.body + 4);
        const tp = b.body + 4 + (iv === 2 ? 2 : 4) + 2;
        item(id).type = String.fromCharCode(dv.getUint8(tp), dv.getUint8(tp + 1), dv.getUint8(tp + 2), dv.getUint8(tp + 3));
      }
    }

    /* 그림이 파일 어디에 있는지 */
    const iloc = one(mb, 'iloc');
    if (!iloc) throw named('그림 자리가 없어요', 'HeicFormat');
    {
      let p = iloc.body;
      const v = dv.getUint8(p); p += 4;
      const a = dv.getUint8(p), b2 = dv.getUint8(p + 1); p += 2;
      const offSize = a >> 4, lenSize = a & 15, baseSize = b2 >> 4, idxSize = v === 1 || v === 2 ? b2 & 15 : 0;
      const count = v < 2 ? dv.getUint16(p) : dv.getUint32(p); p += v < 2 ? 2 : 4;
      for (let i = 0; i < count; i++) {
        const id = v < 2 ? dv.getUint16(p) : dv.getUint32(p); p += v < 2 ? 2 : 4;
        const it = item(id);
        if (v === 1 || v === 2) { it.method = dv.getUint16(p) & 15; p += 2; }
        p += 2;   /* data_reference_index */
        const base = uint(dv, p, baseSize); p += baseSize;
        const n = dv.getUint16(p); p += 2;
        for (let k = 0; k < n; k++) {
          p += idxSize;
          const off = uint(dv, p, offSize); p += offSize;
          const len = uint(dv, p, lenSize); p += lenSize;
          it.extents.push({ off: base + off, len });
        }
      }
    }

    /* 그림끼리 잇기(조각 목록 등) */
    const iref = one(mb, 'iref');
    if (iref) {
      const v = dv.getUint8(iref.body);
      for (const b of boxesOf(dv, iref.body + 4, iref.end)) {
        let p = b.body;
        const from = v === 0 ? dv.getUint16(p) : dv.getUint32(p); p += v === 0 ? 2 : 4;
        const n = dv.getUint16(p); p += 2;
        const to = [];
        for (let k = 0; k < n; k++) { to.push(v === 0 ? dv.getUint16(p) : dv.getUint32(p)); p += v === 0 ? 2 : 4; }
        item(from).refs[b.type] = (item(from).refs[b.type] || []).concat(to);
      }
    }

    /* 그림의 성질(크기, 돌리기, 뒤집기, 풀개 설정 등) */
    const iprp = one(mb, 'iprp');
    if (!iprp) throw named('그림 성질이 없어요', 'HeicFormat');
    const ib = boxesOf(dv, iprp.body, iprp.end), ipco = one(ib, 'ipco');
    const props = ipco ? boxesOf(dv, ipco.body, ipco.end) : [];
    for (const ipma of ib.filter(b => b.type === 'ipma')) {
      let p = ipma.body;
      const v = dv.getUint8(p), flags = dv.getUint8(p + 3); p += 4;
      const n = dv.getUint32(p); p += 4;
      for (let i = 0; i < n; i++) {
        const id = v < 1 ? dv.getUint16(p) : dv.getUint32(p); p += v < 1 ? 2 : 4;
        const k = dv.getUint8(p); p += 1;
        for (let j = 0; j < k; j++) {
          let idx;
          if (flags & 1) { idx = dv.getUint16(p) & 0x7FFF; p += 2; } else { idx = dv.getUint8(p) & 0x7F; p += 1; }
          if (idx > 0 && props[idx - 1]) item(id).props.push(props[idx - 1]);
        }
      }
    }
    const idat = one(mb, 'idat');
    return { dv, buf, items, primary, idat };
  }

  /* 그림 하나의 바이트(조각 여러 개면 이어서) */
  function dataOf(h, it) {
    const total = it.extents.reduce((s, e) => s + e.len, 0);
    const out = new Uint8Array(total);
    let at = 0;
    for (const e of it.extents) {
      const start = it.method === 1 ? (h.idat ? h.idat.body : -1) + e.off : e.off;
      if (start < 0 || start + e.len > h.buf.byteLength) throw named('그림 자리가 파일 밖이에요', 'HeicFormat');
      out.set(new Uint8Array(h.buf, start, e.len), at);
      at += e.len;
    }
    return out;
  }
  const prop = (h, it, type) => it.props.find(b => b.type === type);
  function sizeOf(h, it) {
    const b = prop(h, it, 'ispe');
    return b ? { w: h.dv.getUint32(b.body + 4), h: h.dv.getUint32(b.body + 8) } : null;
  }

  /* HEVC 풀개 설정 글자(예: hvc1.1.6.L93.B0) */
  function codecOf(cfg) {
    const ps = cfg[1] >> 6, tier = (cfg[1] >> 5) & 1, prof = cfg[1] & 31;
    let compat = ((cfg[2] << 24) | (cfg[3] << 16) | (cfg[4] << 8) | cfg[5]) >>> 0, rev = 0;
    for (let i = 0; i < 32; i++) { rev = (rev << 1) | (compat & 1); compat >>>= 1; }
    const cons = Array.from(cfg.slice(6, 12));
    while (cons.length && cons[cons.length - 1] === 0) cons.pop();
    return 'hvc1.' + ['', 'A', 'B', 'C'][ps] + prof + '.' + (rev >>> 0).toString(16).toUpperCase() + '.' + (tier ? 'H' : 'L') + cfg[12] +
      cons.map(c => '.' + c.toString(16).toUpperCase()).join('');
  }

  /* 조각들을 휴대폰의 HEVC 풀개로 풀기 */
  async function decodeTiles(h, tiles) {
    if (typeof VideoDecoder === 'undefined') throw named('이 브라우저에는 HEVC 풀개가 없어요', 'NoHevc');
    const hv = prop(h, tiles[0], 'hvcC');
    if (!hv) throw named('풀개 설정이 없어요', 'HeicFormat');
    const description = new Uint8Array(h.buf.slice(hv.body, hv.end));
    const config = { codec: codecOf(description), description, optimizeForLatency: true };
    let ok = false;
    try { ok = (await VideoDecoder.isConfigSupported(config)).supported; } catch (e) {}
    if (!ok) throw named('이 휴대폰은 HEVC를 풀 수 없어요', 'NoHevc');
    const frames = new Array(tiles.length);
    let fail = null;
    const dec = new VideoDecoder({ output: f => { const i = f.timestamp; if (frames[i]) frames[i].close(); frames[i] = f; }, error: e => { fail = e; } });
    try {
      dec.configure(config);
      tiles.forEach((t, i) => dec.decode(new EncodedVideoChunk({ type: 'key', timestamp: i, data: dataOf(h, t) })));
      await Promise.race([dec.flush(), new Promise((ok2, no) => setTimeout(() => no(named('사진을 푸는 데 너무 오래 걸려요', 'Timeout')), 30000))]);
      if (fail) throw fail;
      if (frames.some(f => !f)) throw named('조각 몇 개를 못 풀었어요', 'HeicDecode');
      return frames;
    } catch (e) {
      frames.forEach(f => f && f.close());
      throw e;
    } finally {
      if (dec.state !== 'closed') dec.close();
    }
  }

  /* 그림 하나(조각 붙이기 포함)를 캔버스로 */
  async function render(h, id, depth) {
    const it = h.items.get(id);
    if (!it) throw named('그림이 없어요', 'HeicFormat');
    let canvas;
    if (it.type === 'hvc1') {
      const [f] = await decodeTiles(h, [it]);
      const s = sizeOf(h, it) || { w: f.displayWidth, h: f.displayHeight };
      canvas = document.createElement('canvas');
      canvas.width = s.w; canvas.height = s.h;
      canvas.getContext('2d').drawImage(f, 0, 0);
      f.close();
    } else if (it.type === 'grid') {
      const d = dataOf(h, it), big = d[1] & 1;
      const rows = d[2] + 1, cols = d[3] + 1;
      const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
      const W = big ? dv.getUint32(4) : dv.getUint16(4), H = big ? dv.getUint32(8) : dv.getUint16(6);
      const tiles = (it.refs.dimg || []).map(t => h.items.get(t));
      if (tiles.length !== rows * cols || tiles.some(t => !t || t.type !== 'hvc1')) throw named('조각 수가 맞지 않아요', 'HeicFormat');
      const frames = await decodeTiles(h, tiles);
      const tw = frames[0].displayWidth, th = frames[0].displayHeight;
      canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const g = canvas.getContext('2d');
      frames.forEach((f, i) => { g.drawImage(f, (i % cols) * tw, Math.floor(i / cols) * th); f.close(); });
    } else if (it.type === 'iden' && depth < 2 && it.refs.dimg && it.refs.dimg.length) {
      canvas = await render(h, it.refs.dimg[0], depth + 1);
    } else {
      throw named('이 HEIC 그림 방식(' + (it.type || '?') + ')은 아직 못 풀어요', 'HeicFormat');
    }
    return transform(h, it, canvas);
  }

  /* 잘라 내기(clap), 돌리기(irot), 뒤집기(imir)를 적힌 차례대로 */
  function transform(h, it, src) {
    let c = src;
    for (const b of it.props) {
      if (b.type === 'clap') {
        const r = k => h.dv.getInt32(b.body + k * 4) / (h.dv.getInt32(b.body + k * 4 + 4) || 1);
        const cw = Math.round(r(0)), ch = Math.round(r(2)), ox = r(4), oy = r(6);
        const x = Math.round((c.width - cw) / 2 + ox), y = Math.round((c.height - ch) / 2 + oy);
        if (cw > 0 && ch > 0 && x >= 0 && y >= 0 && x + cw <= c.width && y + ch <= c.height && (cw !== c.width || ch !== c.height)) {
          const n = document.createElement('canvas'); n.width = cw; n.height = ch;
          n.getContext('2d').drawImage(c, x, y, cw, ch, 0, 0, cw, ch); c = n;
        }
      } else if (b.type === 'irot') {
        const turns = h.dv.getUint8(b.body) & 3;   /* 시계 반대 방향으로 90도씩 */
        if (!turns) continue;
        const n = document.createElement('canvas');
        n.width = turns % 2 ? c.height : c.width; n.height = turns % 2 ? c.width : c.height;
        const g = n.getContext('2d');
        g.translate(n.width / 2, n.height / 2); g.rotate(-turns * Math.PI / 2); g.drawImage(c, -c.width / 2, -c.height / 2);
        c = n;
      } else if (b.type === 'imir') {
        const n = document.createElement('canvas'); n.width = c.width; n.height = c.height;
        const g = n.getContext('2d');
        if (h.dv.getUint8(b.body) & 1) { g.translate(0, n.height); g.scale(1, -1); } else { g.translate(n.width, 0); g.scale(-1, 1); }
        g.drawImage(c, 0, 0); c = n;
      }
    }
    return c;
  }

  /* HEIC 파일 → JPG 파일. 아주 큰 사진은 긴 쪽을 max 픽셀로 줄인다 */
  async function toJpeg(file, max) {
    const buf = file.arrayBuffer ? await file.arrayBuffer() : await new Response(file).arrayBuffer();
    const h = parse(buf);
    let c = await render(h, h.primary, 0);
    max = max || 4096;
    if (Math.max(c.width, c.height) > max) {
      const k = max / Math.max(c.width, c.height), n = document.createElement('canvas');
      n.width = Math.round(c.width * k); n.height = Math.round(c.height * k);
      n.getContext('2d').drawImage(c, 0, 0, n.width, n.height); c = n;
    }
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
    if (!b) throw named('JPG로 만들지 못했어요', 'HeicDecode');
    return new File([b], (file.name || '사진').replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' });
  }

  G.HEIC = { isHeic, toJpeg, parse, codecOf };
})(self);
