/* 건강이 취미입니다. : 화면들(구경하기, 기록하기)이 같이 쓰는 것
   1) 몸 그림 8장의 이름과 부위 이름 (구경하기 화면도 여기 것을 쓴다. 이름은 여기서만 고친다)
   2) 낱말이 몸 그림의 어느 자리인지
   3) 자세·음식의 종류 이름과, 낱말이 어느 종류인지
   4) 낱말로 기록 찾기 (찾아보기 화면을 다시 만들 때 쓴다) */
(function () {
  'use strict';

  const LAYERS = [
    { id:'skin', name:'겉모습', parts:[['head','머리'],['hair','머리카락'],['eye','눈'],['nose','코'],['mouth','입'],['ear','귀'],['neck','목'],['shoulder','어깨'],['chest','가슴'],['belly','배'],['navel','배꼽'],['arm','팔'],['hand','손'],['leg','다리'],['knee','무릎'],['foot','발']] },
    { id:'muscle', name:'근육', parts:[['mneck','목 근육'],['mshoulder','어깨 근육'],['mchest','가슴 근육'],['marm','팔 근육'],['mbelly','배 근육'],['mthigh','허벅지 근육'],['mcalf','종아리 근육']] },
    { id:'bone', name:'뼈', parts:[['skull','머리뼈'],['spine','등뼈'],['ribs','갈비뼈'],['hip','엉덩이뼈'],['armb','팔뼈'],['handb','손뼈'],['legb','다리뼈'],['kneeb','무릎뼈'],['footb','발뼈']] },
    { id:'circ', name:'심장과 핏줄', parts:[['heart','심장'],['vessel','핏줄']] },
    { id:'nerve', name:'뇌와 신경', parts:[['brain','뇌'],['nerves','신경']] },
    { id:'resp', name:'숨쉬기', parts:[['nosep','코'],['airway','숨길'],['lung','폐']] },
    { id:'digest', name:'소화', parts:[['mouthp','입'],['esoph','식도'],['stomach','위'],['liver','간'],['ileum','작은창자'],['colon','큰창자']] },
    { id:'urinary', name:'오줌', parts:[['kidney','콩팥'],['ureter','오줌관'],['bladder','방광']] }
  ];

  /* 그림에 따로 자리가 없는 말: [그림, 자리]. 자리가 null이면 그 그림 전체를 보여 준다.
     (임시로 정한 것: 얼굴은 머리 자리, 피부와 온몸은 겉모습 그림, 속은 소화 그림, 장은 큰창자 …) */
  const EXTRA = {
    '얼굴':['skin','head'], '두통':['skin','head'], '피부':['skin',null], '피부결':['skin',null], '온몸':['skin',null], '몸 전체':['skin',null],
    '손가락':['skin','hand'], '손목':['skin','hand'], '발바닥':['skin','foot'], '발가락':['skin','foot'], '발목':['skin','foot'],
    '허벅지':['muscle','mthigh'], '종아리':['muscle','mcalf'], '허리':['bone','spine'], '등':['bone','spine'],
    '속':['digest',null], '장':['digest','colon'], '장운동':['digest','colon'], '대장':['digest','colon'], '소장':['digest','ileum'], '변비':['digest','colon'], '설사':['digest','colon'],
    '숨':['resp',null], '기침':['resp','airway'], '소변':['urinary',null]
  };

  const places = new Map();
  LAYERS.forEach(L => places.set(L.name, [L.id, null]));
  LAYERS.forEach(L => L.parts.forEach(p => { if (!places.has(p[1])) places.set(p[1], [L.id, p[0]]); }));   /* 같은 이름이면 앞 그림이 먼저 */
  Object.keys(EXTRA).forEach(k => places.set(k, EXTRA[k]));

  /* 낱말(또는 '얼굴 붉어짐'처럼 부위로 시작하는 말)이 몸 그림의 어디인지. 없으면 null */
  function placeOf(name) {
    const s = String(name || '').trim().replace(/\s+/g, ' ');
    const word = places.has(s) ? s : s.split(' ')[0];
    const hit = places.get(word);
    if (!hit) return null;
    return { word, layer: hit[0], part: hit[1], layerName: LAYERS.find(L => L.id === hit[0]).name };
  }

  /* 글에서 몸의 자리를 짐작한다(기록하기에서 넣을 곳을 미리 골라 두는 데 쓴다). 못 찾으면 null.
     낱말이 자리 이름과 같거나, 두 글자 넘는 자리 이름으로 시작하면 그 자리로 본다(예: 얼굴붉어짐 → 얼굴) */
  const longFirst = Array.from(places.keys()).filter(k => k.length >= 2).sort((a, b) => b.length - a.length);
  function guessPlace(text) {
    const s = String(text || '').trim().replace(/\s+/g, ' ');
    if (!s) return null;
    if (places.has(s)) return placeOf(s);
    const words = s.split(' ');
    for (const w of words) if (places.has(w)) return placeOf(w);
    for (const w of words) { const k = longFirst.find(x => w.startsWith(x)); if (k) return placeOf(k); }
    return null;
  }

  /* ---------- 자세·음식의 종류 ----------
     이름을 고치려면 여기서 고친다. 이미 저장한 기록에는 예전 이름이 적혀 있으니 기록의 글도 같이 고쳐야 한다 */
  const AREAS = { pose:'자세', food:'음식' };
  const KINDS = {
    pose: [{ id:'sit', name:'앉기' }, { id:'stand', name:'서기' }, { id:'lie', name:'눕기' }, { id:'walk', name:'걷기·달리기' }, { id:'stretch', name:'스트레칭' }, { id:'yoga', name:'요가' }, { id:'power', name:'근력 운동' }, { id:'etc', name:'그 밖에' }],
    food: [{ id:'fruit', name:'과일' }, { id:'veg', name:'채소' }, { id:'grain', name:'밥·빵·면' }, { id:'meat', name:'고기·생선' }, { id:'dairy', name:'우유·달걀' }, { id:'sweet', name:'간식·단것' }, { id:'drink', name:'마실 것' }, { id:'etc', name:'그 밖에' }]
  };
  /* 이름을 보고 종류를 짐작하는 표(임시로 정한 것). 위에서부터 보고 먼저 맞는 것으로 한다 */
  const KIND_HINTS = {
    pose: [
      ['yoga', /요가|아사나/], ['stretch', /스트레칭|늘리기|늘려|당기기|젖히기|풀어 ?주기/],
      ['power', /근력|스쿼트|플랭크|팔굽혀|윗몸|런지|푸시업|턱걸이|아령|역기/],
      ['walk', /걷|걸음|달리|뛰|조깅|산책|러닝|등산|계단|자전거|수영|줄넘기/],
      ['sit', /앉|양반다리|의자/], ['lie', /눕|누워|누운|엎드|베개|잠|자는/], ['stand', /서기|서 ?있|선 자세|까치발/]
    ],
    food: [
      ['drink', /주스|음료|커피|소주|맥주|와인|막걸리|콜라|사이다|두유|[가-힣]차( |$)|(^|[^나해])물( |$)|술( |$)/],
      ['dairy', /우유|치즈|요거트|요구르트|버터|달걀|계란/],
      ['sweet', /꿀|설탕|사탕|초콜릿|초코|과자|쿠키|케이크|아이스크림|젤리|엿|간식|견과|호두|아몬드|땅콩|잣|잼/],
      ['grain', /밥|빵|국수|라면|우동|파스타|스파게티|떡|시리얼|오트밀|현미|잡곡|밀가루|만두|피자|쌀|죽( |$)|면( |$)/],
      ['meat', /고기|닭|돼지|오리|치킨|생선|연어|고등어|참치|오징어|문어|새우|조개|멸치|장어|전복|해물|삼겹|갈비|햄|소시지/],
      ['veg', /채소|야채|양파|대파|마늘|생강|당근|오이|배추|상추|시금치|브로콜리|호박|가지|감자|고구마|버섯|고추|나물|김치|콩|두부|미역|다시마|샐러드|부추|깻잎|쑥|(^| )(무|파|김)( |$)/],
      ['fruit', /과일|사과|바나나|포도|딸기|수박|참외|복숭아|자두|오렌지|레몬|망고|키위|베리|체리|토마토|파인애플|멜론|매실|아보카도|석류|대추|(^| )(귤|감|배)( |$)/]
    ]
  };
  /* 문장에 이 말이 있으면 자세의 종류로 본다(예: "요가의 트리코나아사나 자세를 …") */
  const TEXT_HINTS = [['yoga', /요가/], ['stretch', /스트레칭/], ['power', /근력/]];
  const hint = (rules, s) => { const h = rules.find(r => r[1].test(s)); return h ? h[0] : null; };
  /* 자세·음식 이름이 어느 종류인지: 기록에 적혀 있으면 그것(새 기록이 먼저), 없으면 이름과 문장을 보고 짐작, 그래도 모르면 '그 밖에'.
     text: 지금 적고 있는 문장(기록하기에서만 준다) */
  function kindOf(D, area, name, text) {
    const s = String(name || '').trim().replace(/\s+/g, ' ');
    const at = r => (r.places || []).find(p => p.to === AREAS[area] && p.name === s);
    const recs = ((D && D.records) || []).filter(at)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.title.localeCompare(a.title));
    for (const r of recs) { const k = KINDS[area].find(x => x.name === at(r).layer); if (k) return k.id; }
    const k = hint(KIND_HINTS[area], s);
    if (k) return k;
    if (area === 'pose') for (const x of [text].concat(recs.map(r => r.summary))) { const h = x && hint(TEXT_HINTS, x); if (h) return h; }
    return 'etc';
  }

  /* 그림 전체를 가리키는 말들 (예: 겉모습 그림 → 겉모습, 피부, 온몸, 몸 전체) */
  const layerWords = id => Array.from(places).filter(e => e[1][0] === id && e[1][1] === null).map(e => e[0]);

  /* ---------- 낱말로 기록 찾기 ---------- */
  const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
  const toks = s => String(s || '').toLowerCase().split(/[\s,.!?]+/).filter(Boolean);
  const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const EDGE = '(^|[\\s,.!?~()\\[\\]\'"])', TAIL = '(?=[이가은는을를도에의만과와랑]|[\\s,.!?~()\\[\\]\'"]|$)';
  /* 글 안에 그 낱말이 '낱말로' 들어 있는지. '손'이 '손님'에 걸리지 않게 한다 */
  const hasWord = (text, w) => new RegExp(EDGE + rx(String(w).toLowerCase()) + TAIL).test(String(text || '').toLowerCase());

  /* 물은 말에 맞는 이름표 찾기: 이름이나 별명이 서로 들어 있으면 맞는 것으로 본다.
     한 글자(배, 손, 위 …)는 다른 말에 잘못 걸리기 쉬워서 낱말이 똑같을 때만 맞는 것으로 본다 */
  function matchEntities(D, q) {
    const n = norm(q);
    if (!n) return [];
    return D.entities.filter(e => [e.name].concat(e.aliases || []).some(a => {
      const x = norm(a);
      if (!x) return false;
      if (n.length < 2) return toks(a).includes(n);
      if (x.length < 2) return hasWord(q, x);
      if (x.includes(n) || n.includes(x)) return true;
      /* "얼굴이 붉어요"처럼 물어도 "얼굴 붉어짐"을, "손이 저려요"처럼 물어도 "손 저림"을 찾게 */
      return toks(a).some(w => w.length >= 2 ? n.includes(w) : hasWord(q, w));
    }));
  }

  function search(D, q) {
    const n = norm(q);
    const hitEnts = matchEntities(D, q);
    const names = new Set(hitEnts.map(e => e.name));
    const inText = r => n.length < 2 ? (hasWord(r.title, n) || hasWord(r.summary, n)) : (norm(r.title).includes(n) || norm(r.summary).includes(n));
    const score = r => (r.symptoms.some(x => names.has(x)) ? 3 : 0) + (r.links.some(x => names.has(x)) ? 2 : 0) + (n && inText(r) ? 1 : 0);
    const recs = D.records.map(r => [score(r), r]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    return { hitEnts, recs };
  }

  /* 받침이 있으면 앞의 것, 없으면 뒤의 것 (은/는, 이/가, 을/를) */
  const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28) ? a : b; };

  window.SITE = { LAYERS, AREAS, KINDS, kindOf, placeOf, guessPlace, layerWords, matchEntities, search, norm, josa };
})();
