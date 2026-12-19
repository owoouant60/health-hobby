/* 건강이 취미입니다. AI 도우미(휴대폰 쪽)
   AI 열쇠는 휴대폰에 없다. 주인이 Cloudflare에 만든 'AI 서버'가 열쇠를 갖고 있고,
   주인이 허락한 기기만 그 서버를 거쳐 AI를 쓴다.
   - 이름표: 적은 글만 보낸다 → 제미나이가 이름표를 붙여 돌려준다.
   - 영상 정리: 유튜브 영상 번호만 보낸다 → 제미나이가 영상을 보고 따라 할 장면을 차례대로 돌려준다.
     같은 영상은 서버가 기억해 둔 정리를 바로 돌려준다(again: true).
     AI가 영상을 못 보면 사람이 붙여 넣은 자막(스크립트) 글을 같이 보낸다 → 그 글로 장면을 정리한다.
     못 했을 때는 쉬운 말(msg)과 구글이 알려 준 말(detail)을 같이 받는다.
   - 사진·영상 파일은 보내지 않는다.
   - 이 기기를 알아보는 표시(무작위 글자)는 이 휴대폰(localStorage)에만 둔다. 묶어서 보내는 파일에도 넣지 않는다.
   실패 종류(kind): later(인터넷·바쁨 → 조금 뒤 다시), limit(오늘 쓸 만큼 다 씀 → 내일), perm(허락 문제),
                   stop(서버 설정 문제 → 주인이 고쳐야 함), skip(이 글·영상만 못 함), off(서버가 아직 없음) */
(function (G) {
  'use strict';
  /* AI 서버 주소: Cloudflare에 올린 뒤 받은 주소를 여기에 적는다. 비어 있으면 AI는 꺼져 있다 */
  const SERVER = 'https://health-hobby-aii.owoouant60.workers.dev';
  const TOKEN = 'health_ai_device_v1', TEST = 'health_ai_server_test';
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);   /* 시험할 때만 다른 서버를 쓸 수 있다 */

  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  function server() {
    let s = SERVER;
    if (local) s = get(TEST) || s;
    return String(s || '').trim().replace(/\/+$/, '');
  }
  /* 이 기기를 알아보는 표시: 처음 한 번 만들어 둔다 */
  function token() {
    let t = get(TOKEN);
    if (t && /^[A-Za-z0-9_-]{43}$/.test(t)) return t;
    const b = crypto.getRandomValues(new Uint8Array(32));
    t = btoa(String.fromCharCode.apply(null, b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    try { localStorage.setItem(TOKEN, t); } catch (e) { return ''; }
    return get(TOKEN) === t ? t : '';
  }
  function fail(kind, msg, more) {
    const e = new Error(msg);
    e.name = 'AiError'; e.kind = kind;
    return Object.assign(e, more || {});
  }
  async function call(path, body, ms) {
    const s = server();
    if (!s) throw fail('off', 'AI 서버가 아직 연결되지 않았어요.');
    const t = token();
    if (!t) throw fail('stop', '이 브라우저는 기기 표시를 저장할 수 없어요. 비밀 창(시크릿 모드)이면 보통 창에서 열어 주세요.');
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), ms || 30000) : 0;
    let r;
    try {
      r = await fetch(s + path, { method: 'POST', headers: { 'Authorization': 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal: ctl ? ctl.signal : undefined, cache: 'no-store' });
    } catch (e) {
      if (e && e.name === 'AbortError') throw fail('later', 'AI가 너무 오래 답하지 않았어요. 조금 뒤에 다시 해요.');
      throw fail('later', navigator.onLine === false ? '인터넷이 안 돼요. 인터넷이 되면 다시 해요.' : 'AI 서버에 닿지 못했어요. 조금 뒤에 다시 해요.', { detail: e && e.message });
    } finally { clearTimeout(timer); }
    let d = null;
    try { d = await r.json(); } catch (e) { d = null; }
    if (r.ok && d) return d;
    const er = d || {}, msg = er.msg || ('AI 서버가 답을 못 했어요. (' + r.status + ')');
    if (er.error === 'ai') throw fail(er.kind === 'stop' || er.kind === 'skip' ? er.kind : 'later', msg, { detail: er.detail || '' });
    if (er.error === 'limit') throw fail('limit', msg, { what: er.what, zero: !!er.zero });
    if (r.status === 403 && /^(none|wait|no)$/.test(er.error || '')) throw fail('perm', msg, { st: er.error });
    if (r.status === 429 || r.status >= 500) throw fail('later', msg, { error: er.error });
    throw fail('stop', msg, { error: er.error, status: r.status });
  }

  G.AI = {
    server, on: () => !!server(), token,
    me: () => call('/me'),
    ask: name => call('/ask', { name }),
    owner: (code, name) => call('/owner', { code, name }),
    list: () => call('/admin/list'),
    set: (id, act) => call('/admin/set', { id, do: act }),
    lim: (id, t, g) => call('/admin/set', { id, do: 'lim', t, g }),   /* 기기마다 하루 한도(null이면 기본값) */
    /* list: 넣을 곳 목록(서버 5판부터 글 읽기도 같이 한다), ex: 이 사람이 넣을 곳을 고친 기록 몇 개 */
    tags: (text, known, list, ex) => call('/tags', list ? { text, known, list, ex: ex || [] } : { text, known }, 60000),
    guide: (vid, script) => script ? call('/guide', { vid, script }, 180000) : call('/guide', { vid }, 300000)   /* 영상은 보는 데 몇 분 걸릴 수 있다 */
  };
})(self);
