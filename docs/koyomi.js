'use strict';
// 阿吽の暦。頭の「カレンダー」から開く。
// 生理の巡りは、記憶の臓器の koyomi/meguri.jsonl（1行に1つの巡り。始まりと終わりの日）から読み、
// 次の生理の予定日と、その幅と、生理前と排卵の目安を、月の升目に色で並べる。
// 予定は、記憶の臓器の kioku/mirai_no_te.tsv（これからの手の台帳）の、期日のある行から読む。
// この頁の中には、身体のことも予定も一文字も持たない。開いた時に、鍵で記憶の臓器から読むだけにする。
// aun.js の $、gh、KIOKU、nakami、ran_wo_tojiru、osaka を使う。

const MEGURI_NO_MICHI = 'koyomi/meguri.jsonl';
const DAICHOU_NO_MICHI = 'kioku/mirai_no_te.tsv';
const HI = 86400000;
const YOUBI = ['日', '月', '火', '水', '木', '金', '土'];

let koyomi_meguri = [];   // [{hajimari: Date, owari: Date|null}]
let koyomi_yotei = new Map(); // 'YYYY-MM-DD' → [{dai, shu}]
let koyomi_tsuki = null;  // 見ている月の1日
let koyomi_erabi = null;  // 押した日の 'YYYY-MM-DD'
let koyomi_mitate = null;
let koyomi_kai = 0;

function hi_ni(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}
function hi_no_kagi(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function tasu(d, n) { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
function sa(a, b) { return Math.round((a - b) / HI); }
function tsukihi(d) { return `${d.getMonth() + 1}月${d.getDate()}日`; }
function kyou_no_hi() { const {hi} = osaka(); return new Date(+hi.slice(0, 4), +hi.slice(4, 6) - 1, +hi.slice(6)); }

// ---------- 巡りの見立て ----------
function mitate_wo_tateru(meguri, kyou) {
  const M = {aru: meguri.length > 0, kikan: [], yosoku: [], hairan: [], mae: []};
  if (!M.aru) return M;
  const hajime = meguri.map(m => m.hajimari);
  const aida = [];
  for (let i = 1; i < hajime.length; i++) {
    const n = sa(hajime[i], hajime[i - 1]);
    if (n >= 15 && n <= 45) aida.push(n);
  }
  const chikai = aida.slice(-6);
  M.heikin = chikai.length ? Math.round(chikai.reduce((a, b) => a + b, 0) / chikai.length) : 28;
  M.mijikai = chikai.length ? Math.min(...chikai) : M.heikin - 3;
  M.nagai = chikai.length ? Math.max(...chikai) : M.heikin + 3;
  const nagasa = meguri.filter(m => m.owari).map(m => sa(m.owari, m.hajimari) + 1).filter(n => n >= 2 && n <= 12);
  M.nagasa = nagasa.length ? Math.round(nagasa.reduce((a, b) => a + b, 0) / nagasa.length) : 7;

  // 記録のある巡り。終わりの無い巡りは、生理の長さの目安で塗る
  for (const m of meguri) {
    const owari = m.owari || tasu(m.hajimari, M.nagasa - 1);
    M.kikan.push({hajimari: m.hajimari, owari, meyasu: !m.owari});
  }
  // 記録のある巡りの前の、生理前と排卵の目安
  for (let i = 1; i < hajime.length; i++) {
    if (sa(hajime[i], hajime[i - 1]) > 45) continue;
    M.hairan.push(tasu(hajime[i], -14));
    M.mae.push({hajimari: tasu(hajime[i], -7), owari: tasu(hajime[i], -1)});
  }
  // 次の巡りからの見立て。まだ来ていない予定日は、平均の巡りで先へ伸ばす
  M.saigo = hajime[hajime.length - 1];
  M.yotei = tasu(M.saigo, M.heikin);
  M.hayai = tasu(M.saigo, M.mijikai);
  M.osoi = tasu(M.saigo, M.nagai);
  M.okure = kyou > M.osoi;
  for (let k = 1; k <= 14; k++) {
    const s = tasu(M.saigo, M.heikin * k);
    M.yosoku.push({hajimari: s, owari: tasu(s, M.nagasa - 1), dai1: k === 1});
    M.hairan.push(tasu(s, -14));
    M.mae.push({hajimari: tasu(s, -7), owari: tasu(s, -1)});
  }
  return M;
}

function naka(d, a, b) { return d >= a && d <= b; }

// その日の巡りの名と、升目の色の名
function hi_no_meguri(M, d) {
  if (!M || !M.aru) return null;
  for (const k of M.kikan) {
    if (naka(d, k.hajimari, k.owari)) {
      const n = sa(d, k.hajimari) + 1;
      return {kata: k.meyasu ? 'k_seiri k_meyasu' : 'k_seiri', na: k.meyasu ? `生理 ${n}日目（長さは目安）` : `生理 ${n}日目`};
    }
  }
  for (const y of M.yosoku) {
    if (naka(d, y.hajimari, y.owari)) {
      const n = sa(d, y.hajimari) + 1;
      return {kata: 'k_yosoku', na: n === 1 ? '次の生理の予定日' : `生理の予定 ${n}日目`};
    }
  }
  if (M.hairan.some(h => sa(d, h) === 0)) return {kata: 'k_hairan', na: '排卵の目安'};
  if (M.mae.some(m => naka(d, m.hajimari, m.owari))) return {kata: 'k_mae', na: '生理前'};
  return null;
}

// ---------- 記憶の臓器から読む ----------
function meguri_wo_wakeru(bun) {
  const g = [];
  for (const gyou of String(bun || '').split('\n')) {
    const s = gyou.trim();
    if (!s) continue;
    try {
      const o = JSON.parse(s);
      const h = hi_ni(o['始まり']);
      if (!h) continue;
      g.push({hajimari: h, owari: hi_ni(o['終わり'])});
    } catch (e) { /* 読めない行は飛ばす */ }
  }
  return g.sort((a, b) => a.hajimari - b.hajimari);
}

function yotei_wo_wakeru(bun) {
  const m = new Map();
  const gyou = String(bun || '').split('\n');
  if (!gyou.length) return m;
  const atama = gyou.find(g => g.startsWith('印\t'));
  const ran = atama ? atama.split('\t') : [];
  const i_shu = ran.indexOf('種'), i_dai = ran.indexOf('題'), i_hi = ran.indexOf('期日'), i_you = ran.indexOf('様子');
  if (i_shu < 0 || i_dai < 0 || i_hi < 0) return m;
  for (const g of gyou) {
    if (!g || g.startsWith('#') || g.startsWith('印\t')) continue;
    const r = g.split('\t');
    const shu = r[i_shu];
    if (!['予定', '期限', '二人'].includes(shu)) continue;
    if (i_you >= 0 && ['済んだ', 'やめた'].includes(r[i_you])) continue;
    const d = hi_ni(r[i_hi]);
    if (!d) continue;
    const toki = (String(r[i_hi]).match(/\d{2}:\d{2}/) || [''])[0];
    const k = hi_no_kagi(d);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push({dai: r[i_dai], shu, toki});
  }
  return m;
}

async function koyomi_wo_yomu() {
  const kai = ++koyomi_kai;
  const shirase = $('#koyomi_no_shirase');
  shirase.className = 'ugoki';
  shirase.textContent = '巡りの記録と予定を読んでいる';
  try {
    const [m, y] = await Promise.all([nakami(MEGURI_NO_MICHI), nakami(DAICHOU_NO_MICHI)]);
    if (kai !== koyomi_kai) return;
    koyomi_meguri = meguri_wo_wakeru(m || '');
    koyomi_yotei = yotei_wo_wakeru(y || '');
    koyomi_mitate = mitate_wo_tateru(koyomi_meguri, kyou_no_hi());
    koyomi_wo_naraberu();
    shirase.className = '';
    shirase.textContent = '';
  } catch (e) {
    if (kai !== koyomi_kai) return;
    shirase.className = 'tomari';
    shirase.textContent = e.message;
  }
}

// ---------- 並べる ----------
function mitate_no_bun(M, kyou) {
  if (!M || !M.aru) return '生理の巡りの記録が、まだ無い。';
  let s = `次の生理の予定日は${tsukihi(M.yotei)}（早ければ${tsukihi(M.hayai)}、遅ければ${tsukihi(M.osoi)}）。平均の巡りは${M.heikin}日、生理の長さは${M.nagasa}日。`;
  if (M.okure) s += `最後の記録の始まりは${tsukihi(M.saigo)}で、予定日の幅を${sa(kyou, M.osoi)}日過ぎている。始まった日を入れると、見立てが替わる。`;
  else if (kyou > M.yotei) s += `予定日を${sa(kyou, M.yotei)}日過ぎていて、始まりの記録はまだ無い。`;
  return s;
}

function koyomi_wo_naraberu() {
  const kyou = kyou_no_hi();
  const M = koyomi_mitate;
  $('#koyomi_mitate').textContent = mitate_no_bun(M, kyou);
  const t = koyomi_tsuki;
  $('#koyomi_no_tsuki').textContent = `${t.getFullYear()}年${t.getMonth() + 1}月`;
  const ba = $('#koyomi_no_masu');
  ba.textContent = '';
  for (let i = 0; i < 7; i++) {
    const y = document.createElement('div');
    y.className = `koyomi_youbi${i === 0 ? ' nichi' : i === 6 ? ' do' : ''}`;
    y.textContent = YOUBI[i];
    ba.appendChild(y);
  }
  const hajime = tasu(t, -t.getDay());
  const sue = new Date(t.getFullYear(), t.getMonth() + 1, 0);
  const owari = tasu(sue, 6 - sue.getDay());
  for (let d = hajime; d <= owari; d = tasu(d, 1)) {
    const k = hi_no_kagi(d);
    const b = document.createElement('button');
    b.type = 'button';
    const kata = ['koyomi_hi'];
    if (d.getMonth() !== t.getMonth()) kata.push('hoka');
    if (sa(d, kyou) === 0) kata.push('kyou');
    if (k === koyomi_erabi) kata.push('erabi');
    const me = hi_no_meguri(M, d);
    if (me) kata.push(...me.kata.split(' '));
    if (M && M.aru && naka(d, M.hayai, M.osoi)) kata.push('k_haba');
    b.className = kata.join(' ');
    const n = document.createElement('span');
    n.className = 'koyomi_kazu';
    n.textContent = String(d.getDate());
    b.appendChild(n);
    const yt = koyomi_yotei.get(k);
    if (yt && yt.length) {
      const ten = document.createElement('span');
      ten.className = 'koyomi_ten';
      ten.textContent = yt.length > 1 ? `●${yt.length}` : '●';
      b.appendChild(ten);
    }
    const label = [`${d.getMonth() + 1}月${d.getDate()}日`];
    if (me) label.push(me.na);
    if (yt && yt.length) label.push(`予定${yt.length}つ`);
    b.setAttribute('aria-label', label.join('、'));
    b.addEventListener('click', () => { koyomi_erabi = k; koyomi_wo_naraberu(); });
    ba.appendChild(b);
  }
  koyomi_no_hi_wo_miseru();
}

function koyomi_no_hi_wo_miseru() {
  const ba = $('#koyomi_no_hi');
  ba.textContent = '';
  const k = koyomi_erabi || hi_no_kagi(kyou_no_hi());
  const d = hi_ni(k);
  const h = document.createElement('h3');
  h.textContent = `${d.getMonth() + 1}月${d.getDate()}日（${YOUBI[d.getDay()]}）`;
  ba.appendChild(h);
  const me = hi_no_meguri(koyomi_mitate, d);
  if (me) {
    const p = document.createElement('p');
    p.className = `koyomi_meguri_na ${me.kata.split(' ')[0]}`;
    p.textContent = me.na;
    ba.appendChild(p);
  }
  const yt = koyomi_yotei.get(k) || [];
  if (!yt.length) {
    const p = document.createElement('p');
    p.className = 'kari_nashi';
    p.textContent = 'この日の予定は無い';
    ba.appendChild(p);
    return;
  }
  const ul = document.createElement('ul');
  ul.className = 'koyomi_yotei';
  for (const y of yt) {
    const li = document.createElement('li');
    li.textContent = (y.toki ? `${y.toki}　` : '') + y.dai;
    ul.appendChild(li);
  }
  ba.appendChild(ul);
}

function koyomi_wo_okuru(n) {
  koyomi_tsuki = new Date(koyomi_tsuki.getFullYear(), koyomi_tsuki.getMonth() + n, 1);
  koyomi_wo_naraberu();
}

function koyomi_wo_hiraku() {
  const ba = $('#koyomi');
  ba.hidden = !ba.hidden;
  $('#koyomi_wo_hiraku').setAttribute('aria-expanded', String(!ba.hidden));
  if (ba.hidden) return;
  ran_wo_tojiru('kari');
  ran_wo_tojiru('modoshi');
  const kyou = kyou_no_hi();
  if (!koyomi_tsuki) koyomi_tsuki = new Date(kyou.getFullYear(), kyou.getMonth(), 1);
  if (!koyomi_erabi) koyomi_erabi = hi_no_kagi(kyou);
  koyomi_wo_yomu();
}

function koyomi_hajime() {
  $('#koyomi_wo_hiraku').addEventListener('click', koyomi_wo_hiraku);
  $('#koyomi_mae').addEventListener('click', () => koyomi_wo_okuru(-1));
  $('#koyomi_tsugi').addEventListener('click', () => koyomi_wo_okuru(1));
  $('#koyomi_kongetsu').addEventListener('click', () => {
    const kyou = kyou_no_hi();
    koyomi_tsuki = new Date(kyou.getFullYear(), kyou.getMonth(), 1);
    koyomi_erabi = hi_no_kagi(kyou);
    koyomi_wo_naraberu();
  });
}

koyomi_hajime();
