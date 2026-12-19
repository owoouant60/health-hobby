/* 건강이 취미입니다. 모으기 앱: 구경하기 그림(겉모습 그림 8장, 자세·음식 종류 그림 8장씩)
   컴퓨터 사이트(인체 정보/index.html)의 그림을 그대로 옮겨 온 것. 이름은 site.js에 있다.
   그림이 쓰는 모양(#half, #halfline, #bodyclip, #wob)은 index.html 맨 위 <svg><defs>에 있다. */
(function () {
'use strict';
/* ---------- 그림 도구 ---------- */
const mir = s => s + '<g transform="translate(200 0) scale(-1 1)">' + s + '</g>';
const P = (id, s) => '<g class="part" data-part="' + id + '">' + s + '</g>';
const C = s => '<g clip-path="url(#bodyclip)">' + s + '</g>';
const U = '<use href="#half"/><use href="#half" transform="translate(200 0) scale(-1 1)"/>';
const UL = '<use href="#halfline"/><use href="#halfline" transform="translate(200 0) scale(-1 1)"/>';
const sil = c => '<g class="sil ' + c + '"><g class="sil-s">' + UL + '</g><g class="sil-f">' + U + '<rect x="96" y="13" width="8" height="230.5"/></g></g>';
const base = sil('base');
/* 먹선이 있는 색 도형 */
const sh = (v, d) => '<path class="o" d="' + d + '" style="fill:var(--' + v + ')"/>';
const F = v => 'class="o" style="fill:var(--' + v + ')"';
/* 먹선이 있는 굵은 선(여러 개를 한 번에: 먹선을 먼저 다 깔고 색을 올림) */
const tubes = arr =>
  arr.map(a => '<path class="ln ink" d="' + a[1] + '" style="stroke-width:' + (a[2] + 2.8) + 'px"/>').join('') +
  arr.map(a => '<path class="tb" d="' + a[1] + '" style="stroke:var(--' + a[0] + ');stroke-width:' + a[2] + 'px' + (a[3] ? ';stroke-dasharray:' + a[3] + ';stroke-linecap:butt' : '') + '"/>').join('');
const tube = (v, d, w, dash) => tubes([[v, d, w, dash]]);
/* 얼굴: 멀찍이 떨어진 점 눈과 작은 입 */
const face = o => '<g class="face" pointer-events="none">' +
  '<ellipse class="blush" cx="70" cy="79" rx="7.5" ry="4.5"/><ellipse class="blush" cx="130" cy="79" rx="7.5" ry="4.5"/>' +
  '<circle class="eye" cx="79" cy="67" r="3.2"/><circle class="eye" cx="121" cy="67" r="3.2"/>' +
  (o.nose ? '<path class="fl" d="M98.5 74Q100 76.5 101.5 74"/>' : '') +
  (o.mouth ? '<path class="fl" d="M94 83Q100 87 106 83"/>' : '') +
  (o.navel ? '<path class="fl" d="M98 203Q100 206 102 203"/>' : '') + '</g>';

const HAIR = 'M56 58C56 32 74 12 100 12 126 12 144 32 144 58 138 44 128 38 118 40 112 30 96 28 88 38 78 34 62 42 56 58Z';
/* 겉모습 그림의 옷: 흰 티와 청바지. 몸 테두리 안쪽만 보이게 잘라서 그린다(바깥으로 나간 부분은 안 보임) */
const CLOTHES = C(
  sh('jeans', 'M55 214H145V321H55Z') +
  '<path ' + F('cuff') + ' d="M55 313H145V321H55Z"/>' +
  '<path class="fl" d="M100 224V243M73 227Q72 236 61 239M127 227Q128 236 139 239"/>' +
  sh('tee', 'M86 109Q100 124 114 109L150 106 182 130 170 157 138 167.5 144 200 146 222Q100 228 54 222L56 200 62 167.5 30 157 18 130 50 106Z'));
const ribs = tubes([0,1,2,3,4].map(i => { const y = 128 + i * 9; return ['bone', 'M95 ' + y + 'Q83 ' + (y - 5) + ' ' + (71 + i * 0.5) + ' ' + (y + 7), 2.6]; }));
const trunkNerves = tubes([0,1,2,3,4].map(i => ['nerve', 'M100 ' + (140 + i * 17) + 'L76 ' + (147 + i * 17), 1.8]));

/* ---------- 그림 8장 ---------- */
const LAYERS = [
  { id:'skin', tint:'#ffeedd', color:'#ffe0c4', zones:true,
    svg:
      mir('<ellipse ' + F('skin') + ' cx="55" cy="62" rx="7" ry="10"/>') + sil('skin') + CLOTHES + sh('hair', HAIR) +
      P('head', C('<rect class="zone" x="50" y="8" width="100" height="96"/>')) +
      P('neck', C('<rect class="zone" x="88" y="101" width="24" height="13"/>')) +
      P('chest', C('<rect class="zone" x="64" y="116" width="72" height="52" rx="10"/>')) +
      P('belly', C('<rect class="zone" x="61" y="168" width="78" height="58" rx="12"/>')) +
      P('shoulder', C(mir('<ellipse class="zone" cx="62" cy="124" rx="14" ry="11"/>'))) +
      P('arm', C(mir('<path class="zone" d="M52 126L68 146 52 200 22 196 40 130Z"/>'))) +
      P('hand', C(mir('<circle class="zone" cx="38" cy="210" r="15"/>'))) +
      P('leg', C(mir('<rect class="zone" x="54" y="232" width="46" height="92"/>'))) +
      P('knee', C(mir('<ellipse class="zone" cx="77" cy="284" rx="17" ry="11"/>'))) +
      P('foot', C(mir('<rect class="zone" x="50" y="322" width="50" height="24"/>'))) +
      P('hair', '<path class="zone" d="' + HAIR + '"/>') +
      P('ear', mir('<ellipse class="zone" cx="55" cy="62" rx="7" ry="10"/>')) +
      P('eye', mir('<circle class="zone" cx="79" cy="67" r="9"/>')) +
      P('nose', '<circle class="zone" cx="100" cy="75" r="5.5"/>') +
      P('mouth', '<ellipse class="zone" cx="100" cy="85" rx="11" ry="6"/>') +
      P('navel', '<circle class="zone" cx="100" cy="204" r="6"/>') +
      face({ nose:true, mouth:true })
  },
  { id:'muscle', tint:'#ffe6e3', color:'#f6a6a0',
    svg:
      base + face({ nose:true, mouth:true }) +
      P('mneck', mir(sh('muscle', 'M89 101H97C97 106 98 111 99 116H90C89 111 89 106 89 101Z'))) +
      P('mchest', mir(sh('muscle', 'M98 122H74C68 130 66 140 68 148 78 156 92 154 98 148Z'))) +
      P('mshoulder', mir(sh('muscle', 'M68 115C58 117 52 124 49 136 54 142 61 140 66 134Z'))) +
      P('marm', mir(sh('muscle', 'M46 142C42 154 38 166 37 178 42 184 50 182 53 174 57 162 60 152 60 146 56 140 50 139 46 142Z'))) +
      P('mbelly', mir('<rect ' + F('muscle') + ' x="85" y="160" width="13" height="16" rx="5"/><rect ' + F('muscle') + ' x="85" y="180" width="13" height="16" rx="5"/><rect ' + F('muscle') + ' x="85" y="200" width="13" height="16" rx="5"/>')) +
      P('mthigh', mir(sh('muscle', 'M64 236C62 252 62 268 64 280 72 286 86 286 92 280 94 266 96 254 96 246 86 238 74 234 64 236Z'))) +
      P('mcalf', mir(sh('muscle', 'M64 296C63 306 64 314 67 320H87C90 312 91 304 90 296 82 292 72 292 64 296Z')))
  },
  { id:'bone', tint:'#eef1f4', color:'#ffffff',
    svg:
      base +
      P('spine', tube('bone', 'M100 108V232', 8, '6 2.6')) +
      P('ribs', mir(ribs) + '<rect ' + F('bone') + ' x="95.5" y="120" width="9" height="46" rx="4.5"/>') +
      P('hip', mir(sh('bone', 'M98 222C88 216 72 214 68 222 66 232 74 242 86 244 92 245 97 243 98 240Z')) + sh('bone', 'M92 220H108L100 242Z')) +
      P('armb', mir(tubes([['bone','M60 130 47 166',6],['bone','M45 171 36 200',3],['bone','M50 172 43 201',3]]) + '<circle ' + F('bone') + ' cx="61" cy="128" r="6"/>')) +
      P('handb', mir(tubes([['bone','M38 205 30 217',2],['bone','M39 205 36 221',2],['bone','M40 205 42 221',2],['bone','M41 205 45 215',2]]))) +
      P('legb', mir(tubes([['bone','M80 242 78 279',7],['bone','M79 293V326',6],['bone','M70 294 71 324',2.5]]) + '<circle ' + F('bone') + ' cx="80" cy="240" r="6.5"/>')) +
      P('kneeb', mir('<circle ' + F('bone') + ' cx="78" cy="286" r="6.5"/>')) +
      P('footb', mir(tubes([['bone','M78 331 63 340',2.4],['bone','M79 331 71 341',2.4],['bone','M80 331V341',2.4],['bone','M81 331 88 340',2.4]]))) +
      P('skull', sh('bone', 'M100 17C77 17 61 35 61 56 61 71 68 82 80 88V96C86 102 114 102 120 96V88C132 82 139 71 139 56 139 35 123 17 100 17Z') +
        '<ellipse cx="84" cy="60" rx="8" ry="9" style="fill:var(--ink)"/><ellipse cx="116" cy="60" rx="8" ry="9" style="fill:var(--ink)"/><path d="M100 72 96.5 79H103.5Z" style="fill:var(--ink)"/><path class="fl" d="M88 90H112M94 87V93M100 87V93M106 87V93" style="stroke-width:1.8px"/>')
  },
  { id:'circ', tint:'#ffe4e8', color:'#f27b86',
    svg:
      base + face({ nose:true, mouth:true }) +
      P('vessel',
        tubes([['artery','M97 128C96 118 95 110 94 100',3],['vein','M103 124C104 116 105 108 106 100',3]]) +
        mir(tubes([['vein','M103 122C86 114 64 116 54 130 46 150 38 172 34 198',3],['artery','M97 128C84 122 68 124 60 134 52 152 44 174 40 202',3],
                   ['vein','M103 232C96 244 90 250 88 258 87 280 86 300 86 326',3],['artery','M97 232C92 240 84 246 82 258 81 280 81 300 81 326',3]])) +
        tubes([['vein','M103 120V232',4.5],['artery','M97 126V232',4.5]])) +
      P('heart', sh('heart', 'M106 138C100 128 86 132 88 146 90 158 100 164 108 172 116 164 126 156 126 144 126 132 112 128 106 138Z') + '<path d="M95 142C94 138 97 135 100 136" style="fill:none;stroke:#fff;stroke-width:2.5px;stroke-linecap:round;opacity:.85"/>')
  },
  { id:'nerve', tint:'#fff4cf', color:'#f6c84a',
    svg:
      base + face({ nose:true, mouth:true }) +
      P('nerves', mir(trunkNerves + tubes([['nerve','M100 118C86 120 68 122 58 134 50 152 42 174 38 204',2.4],['nerve','M100 226C92 236 84 246 80 260 78 282 78 304 78 330',2.4]])) + tube('nerve','M100 98V226', 4.5)) +
      P('brain', sh('brain', 'M100 18C88 14 74 22 72 33 64 37 64 50 74 53 82 58 94 57 100 53 106 57 118 58 126 53 136 50 136 37 128 33 126 22 112 14 100 18Z') +
        '<path class="fl" d="M100 20V52M84 26C88 30 86 36 81 37M116 26C112 30 114 36 119 37M86 46C90 43 93 46 92 50M114 46C110 43 107 46 108 50" style="stroke-width:1.8px"/>')
  },
  { id:'resp', tint:'#e4f3fd', color:'#b5dcf7',
    svg:
      base + face({}) +
      P('lung', mir(sh('resp', 'M92 130C82 126 70 136 69 152 68 164 68 172 70 176 80 178 90 174 94 166 95 152 95 140 92 130Z'))) +
      P('airway', tubes([['air','M100 82V128',6],['air','M100 127 89 137',4],['air','M100 127 111 137',4]])) +
      P('nosep', sh('resp', 'M100 68C96 72 94 76 96 79H104C106 76 104 72 100 68Z'))
  },
  { id:'digest', tint:'#ffeedb', color:'#e8b88c',
    svg:
      base + face({ nose:true }) +
      P('esoph', tube('eso', 'M100 88V164C100 170 103 172 107 173', 4.5)) +
      P('colon', tube('colon', 'M72 242V221C72 215 76 213 82 213H118C124 213 128 215 128 221V234C128 242 116 240 108 241L102 243', 8)) +
      P('ileum', tube('ileum', 'M86 225H113C118 225 118 231 113 231H89C84 231 84 237 89 237H104', 3.4)) +
      P('liver', sh('liver', 'M69 176C80 168 98 168 110 174 106 184 94 190 84 194 75 196 69 188 69 176Z')) +
      P('stomach', sh('stomach', 'M106 170C118 166 130 174 128 188 126 200 112 206 102 202 106 196 112 194 112 186 112 180 108 176 106 170Z')) +
      P('mouthp', '<ellipse ' + F('mouth') + ' cx="100" cy="85" rx="8" ry="4.5"/>')
  },
  { id:'urinary', tint:'#fff7cf', color:'#f8d96a',
    svg:
      base + face({ nose:true, mouth:true }) +
      P('ureter', mir(tube('pee', 'M89 204C90 212 93 220 96 226', 2.6))) +
      P('kidney', mir(sh('kidney', 'M88 184C78 181 70 190 72 202 74 214 84 216 90 209 87 204 85 201 88 196 91 191 93 188 88 184Z'))) +
      P('bladder', sh('pee', 'M100 220C89 220 86 229 89 235 92 242 108 242 111 235 114 229 111 220 100 220Z'))
  }
];

/* 그림 이름과 부위 이름은 site.js에서 가져온다(기록하기 화면과 같은 이름을 쓰려고) */
LAYERS.forEach(L => { const s = SITE.LAYERS.find(x => x.id === L.id); L.name = s.name; L.parts = s.parts; });

/* ---------- 자세·음식 ----------
   처음 화면의 세 가지 가운데 둘. 겉모습의 그림 8장처럼, 누르면 종류 그림 8장이 나온다.
   종류 이름은 site.js에 있다(기록하기와 같은 이름을 쓰려고). 종류 안에 드는 이름은 기록하기에서 낱말을 넣으면 생긴다 */
/* 굵은 선으로 그리는 팔다리와 몸통: [색, 길, 굵기]. 먹선을 먼저 다 깔고 색을 올려서 한 덩어리로 보이게 한다 */
const colOf = v => v[0] === '#' ? v : 'var(--' + v + ')';
const limbs = arr =>
  arr.map(a => '<path class="ln ink" d="' + a[1] + '" style="stroke-width:' + (a[2] + 6) + 'px"/>').join('') +
  arr.map(a => '<path class="tb" d="' + a[1] + '" style="stroke:' + colOf(a[0]) + ';stroke-width:' + a[2] + 'px"/>').join('');
const dots = (x1, x2, y) => '<circle cx="' + x1 + '" cy="' + y + '" r="3.1" style="fill:var(--ink)"/><circle cx="' + x2 + '" cy="' + y + '" r="3.1" style="fill:var(--ink)"/>';
/* 색 도형, 가는 먹선 */
const shape = (c, d, w) => '<path class="o" d="' + d + '" style="fill:' + colOf(c) + ';stroke-width:' + (w || 3) + 'px"/>';
const line = (d, w, c) => '<path class="fl" d="' + d + '" style="stroke-width:' + (w || 3) + 'px' + (c ? ';stroke:' + colOf(c) : '') + '"/>';
const put = (x, y, s, r, body) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ') scale(' + s + ')">' + body + '</g>';
/* 작은 얼굴(가운데가 0,0). sleep: 감은 눈 */
const tiny = sleep => '<ellipse class="blush" cx="-23" cy="12" rx="7" ry="4.2"/><ellipse class="blush" cx="23" cy="12" rx="7" ry="4.2"/>' +
  (sleep ? line('M-19 3Q-13 8 -7 3M7 3Q13 8 19 3', 2.8) : dots(-13, 13, 2)) + line('M-6 13Q0 18 6 13', 2.8);
/* 아이 머리: 자리, 크기, 기울기 */
const kid = (x, y, s, r, sleep) => put(x, y, s, r || 0,
  '<circle class="o" r="40" style="fill:var(--skin);stroke-width:3.6px"/>' +
  shape('hair', 'M-39 -6C-40 -28 -24 -42 0 -42 24 -42 40 -28 39 -6 32 -18 22 -22 12 -20 6 -28 -8 -28 -14 -20 -24 -22 -34 -16 -39 -6Z', 3) + tiny(sleep));

/* (보이지 않는 네모를 깔아 둔다: 삐뚤빼뚤 효과가 굵은 선의 끝을 잘라 먹지 않게) */
const picOf = s => '<svg class="thumb" viewBox="0 0 200 356" aria-hidden="true"><g filter="url(#wob)"><rect width="200" height="356" fill="none"/>' + s + '</g></svg>';
const APPLE = '<path class="fl" d="M100 68C100 56 104 48 111 43" style="stroke-width:3.4px"/>' +
  '<path class="o" d="M108 52C118 38 136 40 140 48 130 60 116 60 108 52Z" style="fill:#a9d99a"/>' +
  '<path class="o" d="M100 68C84 54 50 62 50 102 50 138 78 162 100 152 122 162 150 138 150 102 150 62 116 54 100 68Z" style="fill:var(--artery);stroke-width:3px"/>' +
  '<ellipse cx="72" cy="118" rx="7" ry="4.2" style="fill:#fff;opacity:.5"/><ellipse cx="128" cy="118" rx="7" ry="4.2" style="fill:#fff;opacity:.5"/>' +
  dots(84, 116, 106) + '<path class="fl" d="M94 119Q100 124 106 119"/>';
const RICE = '<path class="fl" d="M84 208q-6 -8 0 -16M100 204q-6 -8 0 -16M116 208q-6 -8 0 -16"/>' +
  '<path class="o" d="M84 322H116V338H84Z" style="fill:var(--vein)"/>' +
  '<path class="o" d="M54 262C54 222 146 222 146 262Z" style="fill:#fff;stroke-width:3px"/>' +
  '<path class="o" d="M40 258H160C160 302 134 328 100 328 66 328 40 302 40 258Z" style="fill:var(--vein);stroke-width:3px"/>' +
  '<path class="fl" d="M56 280Q100 292 144 280" style="stroke:#fff;stroke-width:3px"/>';
/* 처음 화면 카드의 그림 */
const PIC = {
  /* 자세: 흰 티에 청바지를 입고 두 팔을 번쩍 든 모습 */
  pose: picOf('<g transform="translate(-10 -40) scale(1.1)">' +
    limbs([['skin','M73 341H84',14],['skin','M116 341H127',14]]) +
    limbs([['jeans','M87 250L80 326',28],['jeans','M113 250L120 326',28]]) +
    limbs([['skin','M72 156L26 80',20],['skin','M128 156L174 80',20]]) +
    limbs([['tee','M100 164V234',58],['tee','M74 160L60 136',26],['tee','M126 160L140 136',26]]) +
    '<circle class="o" cx="100" cy="98" r="40" style="fill:var(--skin);stroke-width:3px"/>' +
    sh('hair', 'M61 92C60 70 76 56 100 56 124 56 140 70 139 92 132 80 122 76 112 78 106 70 92 70 86 78 76 76 66 82 61 92Z') +
    '<ellipse class="blush" cx="77" cy="110" rx="7" ry="4.2"/><ellipse class="blush" cx="123" cy="110" rx="7" ry="4.2"/>' +
    dots(87, 113, 100) + '<path class="fl" d="M94 111Q100 116 106 111"/>' +
    mir('<path class="fl" d="M14 58L9 48M27 54V43M40 59L46 49"/>') + '</g>'),
  /* 음식: 사과와 김이 나는 밥 한 그릇 */
  food: picOf(APPLE + RICE)
};

/* 종류 그림(가로 200, 세로 270) */
const WOOD = '#d9ab7c';
const BOX =   /* 그 밖에: 뚜껑이 열린 상자 */
  line('M100 34V58M62 44L72 64M138 44L128 64', 3.4) +
  shape('#f3d9b5', 'M34 116L58 84H142L166 116Z') +
  shape('#e8c195', 'M34 116H166V212Q166 224 154 224H46Q34 224 34 212Z') +
  shape('#f3d9b5', 'M34 116L16 138 22 146 46 128ZM166 116L184 138 178 146 154 128Z') +
  put(100, 166, 1.15, 0, tiny());
const KIND_PICS = {
  pose: [
    { id:'sit', tint:'#e4f3fd', color:'#b5dcf7', svg:   /* 의자에 앉은 모습 */
      limbs([[WOOD,'M48 92V244',9],[WOOD,'M48 196H118',9],[WOOD,'M114 196V244',9]]) +
      limbs([['skin','M142 242H154',14]]) +
      limbs([['jeans','M80 172H138V226',27]]) +
      limbs([['tee','M80 118V164',46]]) +
      limbs([['skin','M84 122L98 150 124 152',15]]) + limbs([['tee','M82 118L88 132',21]]) +
      kid(84, 62, .95) },
    { id:'stand', tint:'#e9f7e4', color:'#bfe5b1', svg:   /* 바르게 선 모습 */
      mir(limbs([['skin','M82 252H88',13]])) +
      limbs([['jeans','M87 178L85 236',25],['jeans','M113 178L115 236',25]]) +
      mir(limbs([['skin','M74 122L60 174',16]])) +
      limbs([['tee','M100 120V164',52],['tee','M78 116L68 138',23],['tee','M122 116L132 138',23]]) +
      kid(100, 60, .95) },
    { id:'lie', tint:'#e7e6fb', color:'#c5c2f2', svg:   /* 이불을 덮고 누운 모습 */
      shape('#ffe58a', 'M150 34C132 40 126 62 138 78 148 90 166 90 176 80 160 80 146 62 150 34Z') +
      line('M84 60H100L84 80H100M60 92H71L60 106H71', 3.2) +
      limbs([[WOOD,'M16 130V242',9],[WOOD,'M184 168V242',9]]) +
      shape('#ffffff', 'M22 190Q20 160 44 162L84 164Q92 190 84 204H24Z') +
      kid(56, 160, .86, -12, true) +
      shape('#9cc8f0', 'M76 206C70 172 92 160 116 164 142 158 176 164 180 190V212H76Z') +
      line('M96 186Q104 176 118 180M134 182Q148 176 162 184', 2.6, '#ffffff') +
      limbs([[WOOD,'M16 216H184',11]]) },
    { id:'walk', tint:'#fff1d6', color:'#ffd08a', svg:   /* 달리는 모습 */
      line('M14 104H42M6 130H34M16 156H40', 3.4) +
      limbs([['skin','M34 222L30 206',13]]) + limbs([['jeans','M92 170L78 208 46 212',24]]) +
      limbs([['skin','M100 124L66 138 52 160',15]]) +
      limbs([['skin','M146 244H158',13]]) + limbs([['jeans','M98 172L138 186 140 228',24]]) +
      limbs([['tee','M106 122L98 162',46]]) +
      limbs([['skin','M112 126L136 152 164 134',15]]) + limbs([['tee','M110 122L120 136',21]]) +
      kid(116, 64, .92, 6) },
    { id:'stretch', tint:'#ffe9ee', color:'#ffb7c5', svg:   /* 다리를 펴고 앉아 발끝을 잡는 모습 */
      limbs([['#f6a9ba','M16 226H184',10]]) +
      line('M150 92Q168 98 172 118M172 118L162 112M172 118L178 108', 3.2) +
      limbs([['skin','M172 196V172',14]]) +
      limbs([['jeans','M52 198H160',27]]) +
      limbs([['tee','M50 182Q52 152 74 140',46]]) +
      limbs([['skin','M80 146L122 170 160 168',15]]) + limbs([['tee','M76 140L94 152',21]]) +
      kid(94, 94, .9, 14) },
    { id:'yoga', tint:'#efe6fb', color:'#d3bdf3', svg:   /* 한 발로 서서 두 손을 모은 모습 */
      limbs([['#cbb2ee','M30 254H170',10]]) +
      limbs([['skin','M98 238H108',13]]) +
      limbs([['jeans','M96 180V224',25]]) + limbs([['skin','M112 214L122 208',13]]) + limbs([['jeans','M106 182L146 192 122 208',22]]) +
      limbs([['skin','M78 134L56 84 94 24',14],['skin','M122 134L144 84 106 24',14]]) +
      limbs([['tee','M100 136V168',48],['tee','M80 132L70 112',21],['tee','M120 132L130 112',21]]) +
      kid(100, 86, .82) },
    { id:'power', tint:'#ffe4dc', color:'#f6a6a0', svg:   /* 역기를 들어 올린 모습 */
      mir(limbs([['skin','M70 252H76',13]])) +
      limbs([['jeans','M86 186L74 236',25],['jeans','M114 186L126 236',25]]) +
      limbs([['#aeb8c2','M22 34H178',6]]) +
      mir(shape('#7d8894', 'M22 10H32Q36 10 36 14V54Q36 58 32 58H22Q18 58 18 54V14Q18 10 22 10Z') + shape('#aeb8c2', 'M10 20H18V48H10Q6 48 6 44V24Q6 20 10 20Z')) +
      limbs([['skin','M76 130L50 92 60 38',15],['skin','M124 130L150 92 140 38',15]]) +
      limbs([['tee','M100 134V174',52],['tee','M78 130L64 110',22],['tee','M122 130L136 110',22]]) +
      kid(100, 88, .84) },
    { id:'etc', tint:'#eef1f4', color:'#ffffff', svg: BOX }
  ],
  food: [
    { id:'fruit', tint:'#ffe6e3', color:'#f27b7b', svg:   /* 사과와 바나나 */
      '<g transform="translate(-34 -26) scale(1.14)">' + APPLE + '</g>' +
      shape('#ffe066', 'M62 190C74 222 112 238 154 214 166 206 176 196 180 182L170 178C154 196 110 204 76 180 68 176 58 180 62 190Z') + line('M176 180L182 168', 5) + line('M80 196Q118 222 158 202', 2.4) },
    { id:'veg', tint:'#e9f7e4', color:'#a9d99a', svg:   /* 당근 */
      shape('#a9d99a', 'M98 92C70 84 54 58 62 36 84 40 98 62 100 88ZM102 92C130 84 146 58 138 36 116 40 102 62 100 88Z') + shape('#8ecb7c', 'M100 92C84 70 86 34 100 18 114 34 116 70 100 92Z') +
      shape('#f9ac63', 'M100 254C82 232 56 158 56 122 56 84 144 84 144 122 144 158 118 232 100 254Z') +
      line('M64 168H80M136 164H122M82 206H94', 2.8) + put(100, 132, 1.1, 0, tiny()) },
    { id:'grain', tint:'#fff4dc', color:'#f3d08c', svg:   /* 식빵과 밥 */
      shape('#e3a866', 'M52 18H148C174 18 178 50 158 58V108Q158 118 148 118H52Q42 118 42 108V58C22 50 26 18 52 18Z') +
      shape('#fff0cf', 'M58 30H142C158 30 160 48 146 52V98Q146 106 138 106H62Q54 106 54 98V52C40 48 42 30 58 30Z', 2.4) + put(100, 68, .95, 0, tiny()) +
      '<g transform="translate(-6 -104) scale(1.06)"><path class="o" d="M84 322H116V338H84Z" style="fill:var(--vein)"/><path class="o" d="M54 262C54 222 146 222 146 262Z" style="fill:#fff;stroke-width:3px"/><path class="o" d="M40 258H160C160 302 134 328 100 328 66 328 40 302 40 258Z" style="fill:var(--vein);stroke-width:3px"/><path class="fl" d="M56 280Q100 292 144 280" style="stroke:#fff;stroke-width:3px"/></g>' },
    { id:'meat', tint:'#e4f3fd', color:'#8fbfe6', svg:   /* 닭다리와 물고기 */
      limbs([['#fffdf4','M132 88L156 112',11],['#fffdf4','M156 112L168 108',9],['#fffdf4','M156 112L154 124',9]]) +
      shape('#d98f5c', 'M44 44C56 16 104 14 124 44 138 66 144 78 138 92 124 100 108 98 86 100 48 102 34 70 44 44Z') + line('M62 46Q72 34 88 34', 3.4, '#ffffff') +
      shape('#8fbfe6', 'M140 190L182 158Q176 190 182 222Z') +
      shape('#b5dcf7', 'M16 192C30 150 112 144 150 190 112 238 30 232 16 192Z') + shape('#8fbfe6', 'M84 158Q98 138 118 146L116 166Z', 2.6) +
      line('M78 168Q94 190 78 214M104 184Q112 190 104 198M120 182Q128 190 120 198', 2.6) +
      '<circle cx="46" cy="184" r="4" style="fill:var(--ink)"/><ellipse class="blush" cx="56" cy="200" rx="7" ry="4.2"/>' + line('M24 200Q30 204 36 200', 2.6) },
    { id:'dairy', tint:'#eef4ff', color:'#ffffff', svg:   /* 우유갑과 달걀 */
      shape('#ffffff', 'M36 92L54 52H118L136 92V236H36Z') + shape('#9cc8f0', 'M54 30H118V52H54Z') + line('M36 92H136', 3) +
      shape('#9cc8f0', 'M36 186C56 172 76 200 96 186 112 176 126 184 136 190V236H36Z', 2.6) + put(86, 132, 1.05, 0, tiny()) +
      shape('#ffe9cf', 'M146 166C168 166 184 196 184 216 184 236 168 246 146 246 124 246 108 236 108 216 108 196 124 166 146 166Z') + put(146, 214, .78, 0, tiny()) },
    { id:'sweet', tint:'#fff3c4', color:'#f8c84a', svg:   /* 사탕과 꿀단지 */
      shape('#ffb7c5', 'M68 50L40 30 36 68ZM132 50L160 30 164 68Z') + shape('#ff9db2', 'M100 20C122 20 134 34 134 50 134 66 122 80 100 80 78 80 66 66 66 50 66 34 78 20 100 20Z') + line('M84 28Q96 48 84 72M108 24Q122 48 110 76', 3.2, '#ffffff') +
      shape('#f8c84a', 'M52 138H148C170 158 172 214 152 242H48C28 214 30 158 52 138Z') + shape(WOOD, 'M46 112H154Q160 112 160 118V132Q160 138 154 138H46Q40 138 40 132V118Q40 112 46 112Z') +
      shape('#ffe89a', 'M58 138C58 160 72 160 74 148 76 170 92 166 92 138Z', 2.4) + put(100, 192, 1.15, 0, tiny()) },
    { id:'drink', tint:'#dff4f7', color:'#9fdbe6', svg:   /* 빨대를 꽂은 물컵 */
      limbs([['#ffb7c5','M112 124L128 34 154 24',9]]) +
      shape('#ffffff', 'M44 78H156L144 238Q143 248 133 248H67Q57 248 56 238Z') +
      shape('#a8dcf0', 'M48 118Q74 106 100 118 126 130 152 116L144 238Q143 248 133 248H67Q57 248 56 238Z', 2.6) + line('M60 92L64 108', 3.4, '#cfe3ee') + put(100, 178, 1.15, 0, tiny()) },
    { id:'etc', tint:'#eef1f4', color:'#ffffff', svg: BOX }
  ]
};
/* 처음 화면의 세 가지와, 그 안에 든 그림들 */
const AREA = {
  body:{ name:LAYERS[0].name, pics:LAYERS },
  pose:{ name:SITE.AREAS.pose, pics:KIND_PICS.pose },
  food:{ name:SITE.AREAS.food, pics:KIND_PICS.food }
};
['pose', 'food'].forEach(a => AREA[a].pics.forEach(K => { K.name = SITE.KINDS[a].find(x => x.id === K.id).name; K.area = a; }));

const svgOf = (L, cls) => '<svg class="' + cls + (L.zones ? ' zones' : '') + (L.area ? ' wide' : '') + '" viewBox="0 0 200 ' + (L.area ? 270 : 356) + '" ' +
  (cls === 'thumb' ? 'aria-hidden="true"' : 'role="img" aria-label="' + L.name + ' 그림"') + '><g filter="url(#wob)">' + (L.area ? '<rect width="200" height="270" fill="none"/>' : '') + L.svg + '</g></svg>';

window.LOOK = { LAYERS, KIND_PICS, PIC, AREA, svgOf };
})();
