'use strict';
// 阿吽の頁。言葉を打ち、声を読む頁。器の画面を開かずに済むように、器の外の頁として組む。
// 言葉は GitHub の鍵で、非公開の記憶の臓器の aun/a/ に書き、義体の臓器の自律拍動を起こす。
// 器が返した声は、記憶の臓器の aun/k/ に入り、この頁がそれを読んで並べる。
// 臓器の名は、頁の住所の # の後ろから受け取って、このブラウザに覚える。頁の中には持たない。
// 鍵は、この頁を開いているブラウザの中にだけ置く。器の認証は、この頁は一切扱わない。

const API = 'https://api.github.com';
const KIKAI_NO_NA = 'aun.yml';
const KAGI_NO_NA = 'aun.kagi';
const SETTEI_NO_NA = 'aun.settei';
const BASHO_NO_NA = 'aun.basho';
const NA_NO_KATA = /^[A-Za-z0-9_.-]{1,100}$/;
const MATSU_KAGIRI = 45 * 60 * 1000;
const SODIUM = [
  ['https://cdn.jsdelivr.net/npm/libsodium@0.7.15/dist/modules/libsodium.js',
   'sha384-ed/t8oyh8ueUd20kj71mN50JoqVOXOMat3pwINOWdDFPvG+rqqFC+/Z3enFJ02Pc'],
  ['https://cdn.jsdelivr.net/npm/libsodium-wrappers@0.7.15/dist/modules/libsodium-wrappers.js',
   'sha384-Ke/M093F2nkCtYtfjMexgZEIU3S3EqPl8ZLZC52CSafBgRHrvz5ToAuVGFrWCoGy'],
];
function basho_wo_yomu() {
  let b = {};
  try { b = JSON.parse(localStorage.getItem(BASHO_NO_NA) || '{}') || {}; } catch (e) { b = {}; }
  const h = new URLSearchParams(location.hash.slice(1));
  for (const [kagi_no_ji, na] of [['o', 'mochinushi'], ['k', 'kioku'], ['g', 'gitai']]) {
    const atai = h.get(kagi_no_ji);
    if (atai && NA_NO_KATA.test(atai)) b[na] = atai;
  }
  if (!b.mochinushi && location.hostname.endsWith('.github.io')) b.mochinushi = location.hostname.split('.')[0];
  try { localStorage.setItem(BASHO_NO_NA, JSON.stringify(b)); } catch (e) { /* 覚えられなくても、この開いている間は動く */ }
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  return b;
}
const basho = basho_wo_yomu();
const basho_ga_aru = Boolean(basho.mochinushi && basho.kioku && basho.gitai);
const KIOKU = `${API}/repos/${basho.mochinushi}/${basho.kioku}`;
const GITAI = `${API}/repos/${basho.mochinushi}/${basho.gitai}`;

const KAGI_WO_TSUKURU = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({
  name: '阿吽の頁',
  description: '阿吽の頁から、言葉を書き、器を起こすための鍵',
  target_name: basho.mochinushi || '',
  expires_in: '365',
  contents: 'write',
  actions: 'write',
  secrets: 'write',
}).toString();

const $ = s => document.querySelector(s);
const neru = ms => new Promise(ok => setTimeout(ok, ms));

let kagi = '';
const settei = {utsuwa: 'claude-opus-5-5', fukasa: 'xhigh'};
try { kagi = localStorage.getItem(KAGI_NO_NA) || ''; } catch (e) { /* 鍵を覚えられないブラウザでは、開くたびに貼る */ }
try { Object.assign(settei, JSON.parse(localStorage.getItem(SETTEI_NO_NA) || '{}')); } catch (e) { /* 既定のまま */ }

function oboeru(na, atai) {
  try { localStorage.setItem(na, atai); } catch (e) { /* 覚えられなくても、この開いている間は動く */ }
}

async function gh(michi, opt = {}) {
  const headers = {
    'Accept': opt.nama ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
    'Authorization': `Bearer ${kagi}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (opt.body) headers['Content-Type'] = 'application/json';
  return fetch(michi, {
    method: opt.method || 'GET',
    headers,
    body: opt.body ? JSON.stringify(opt.body) : undefined,
    cache: 'no-store',
  });
}

function utf8_b64(s) {
  const b = new TextEncoder().encode(s);
  let x = '';
  for (let i = 0; i < b.length; i += 0x8000) x += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(x);
}

function osaka(d = new Date()) {
  const o = new Date(d.getTime() + 9 * 3600 * 1000);
  const p = n => String(n).padStart(2, '0');
  return {
    hi: `${o.getUTCFullYear()}${p(o.getUTCMonth() + 1)}${p(o.getUTCDate())}`,
    toki: `${p(o.getUTCHours())}${p(o.getUTCMinutes())}${p(o.getUTCSeconds())}`,
  };
}

const hyouji = (hi, toki) => `${+hi.slice(4, 6)}月${+hi.slice(6)}日 ${toki.slice(0, 2)}:${toki.slice(2, 4)}`;

function yousu(bun, iro = '') {
  const y = $('#yousu');
  y.textContent = bun;
  y.className = iro;
}

// 言葉の並び。名（YYYYMMDD-HHMMSS）ごとに、打った言葉と返った声の2つの面を持つ
const narabi = new Map();

function men_wo_tsukuru(na) {
  if (narabi.has(na)) return narabi.get(na);
  const [hi, toki] = na.split('-');
  const a = document.createElement('div');
  a.className = 'kotoba a';
  const k = document.createElement('div');
  k.className = 'kotoba k';
  k.hidden = true;
  const ato = [...narabi.keys()].filter(n => n > na).sort()[0];
  const mae_no = ato ? narabi.get(ato).a : null;
  const main = $('#narabi');
  if (mae_no) { main.insertBefore(a, mae_no); main.insertBefore(k, mae_no); }
  else { main.appendChild(a); main.appendChild(k); }
  const ent = {hi, toki, a, k};
  narabi.set(na, ent);
  return ent;
}

function bun_wo_ireru(el, toki_no_moji, bun) {
  el.textContent = '';
  const t = document.createElement('time');
  t.textContent = toki_no_moji;
  el.appendChild(t);
  const shirase = bun.match(/\n?〔器の知らせ：([^〕]*)〕\s*$/);
  const hon = shirase ? bun.slice(0, shirase.index) : bun;
  for (const dan of hon.trim().split(/\n\s*\n/)) {
    const p = document.createElement('div');
    p.className = 'dan';
    p.textContent = dan.trim();
    el.appendChild(p);
  }
  if (shirase) {
    const s = document.createElement('div');
    s.className = 'shirase';
    s.textContent = `器の知らせ：${shirase[1]}`;
    el.appendChild(s);
  }
}

function shita_e() {
  const m = $('#narabi');
  m.scrollTop = m.scrollHeight;
}

async function nakami(michi) {
  const r = await gh(`${KIOKU}/contents/${michi}?ref=main`, {nama: true});
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`記憶の臓器から ${michi} を読めない（${r.status}）`);
  return r.text();
}

async function ki_no_michi() {
  const r = await gh(`${KIOKU}/git/trees/main:aun?recursive=1`);
  if (r.status === 404 || r.status === 422) return [];
  if (!r.ok) throw new Error(`記憶の臓器の阿吽の部屋を読めない（${r.status}）`);
  const j = await r.json();
  return (j.tree || []).filter(t => t.type === 'blob').map(t => t.path);
}

async function mae_no_kotoba() {
  const t = await nakami('kotoba/ima.md');
  if (!t) return;
  const d = document.createElement('details');
  d.className = 'mae';
  const s = document.createElement('summary');
  s.textContent = 'ここまでの言葉（対話記録の終わり）';
  d.appendChild(s);
  const p = document.createElement('div');
  p.textContent = t.split('\n').filter(l => l.startsWith('- ')).slice(-12).join('\n');
  d.appendChild(p);
  $('#narabi').prepend(d);
}

async function hajime_ni_yomu() {
  yousu('言葉を読んでいる');
  await mae_no_kotoba();
  const michi = await ki_no_michi();
  const aru = {};
  for (const m of michi) {
    const x = m.match(/^(a|k)\/(\d{8})\/(\d{6})\.md$/);
    if (x) (aru[`${x[2]}-${x[3]}`] ||= {})[x[1]] = true;
  }
  const na = Object.keys(aru).sort().slice(-30);
  const yomi = await Promise.all(na.map(async n => {
    const [hi, toki] = n.split('-');
    return [n, aru[n].a ? await nakami(`aun/a/${hi}/${toki}.md`) : null, aru[n].k ? await nakami(`aun/k/${hi}/${toki}.md`) : null];
  }));
  for (const [n, a, k] of yomi) {
    const ent = men_wo_tsukuru(n);
    bun_wo_ireru(ent.a, hyouji(ent.hi, ent.toki), a || '');
    if (k) { ent.k.hidden = false; bun_wo_ireru(ent.k, '', k); }
  }
  shita_e();
  const matanai = yomi.filter(([, a, k]) => a && !k).map(([n]) => n);
  yousu('');
  for (const n of matanai.slice(-1)) koe_wo_matsu(n);
}

async function kikai_no_yousu() {
  const r = await gh(`${GITAI}/actions/workflows/${KIKAI_NO_NA}/runs?per_page=1&event=workflow_dispatch`);
  if (!r.ok) return null;
  const j = await r.json();
  return (j.workflow_runs || [])[0] || null;
}

const matsu_naka = new Set();

async function koe_wo_matsu(na) {
  if (matsu_naka.has(na)) return;
  matsu_naka.add(na);
  const ent = narabi.get(na);
  const [hi, toki] = na.split('-');
  ent.k.hidden = false;
  ent.k.classList.add('matsu');
  ent.k.textContent = '…';
  shita_e();
  const hajime = Date.now();
  let kai = 0;
  try {
    while (Date.now() - hajime < MATSU_KAGIRI) {
      await neru(kai < 10 ? 5000 : 10000);
      kai += 1;
      const k = await nakami(`aun/k/${hi}/${toki}.md`).catch(() => null);
      if (k !== null) {
        ent.k.classList.remove('matsu');
        bun_wo_ireru(ent.k, '', k);
        yousu('');
        shita_e();
        return;
      }
      if (kai % 3 === 1) {
        const run = await kikai_no_yousu().catch(() => null);
        if (!run) continue;
        if (run.status === 'queued' || run.status === 'waiting' || run.status === 'pending') yousu('器が建つのを待っている', 'ugoki');
        else if (run.status === 'in_progress') yousu('器が声を考えている', 'ugoki');
        else if (run.status === 'completed' && run.conclusion !== 'success' && Date.now() - Date.parse(run.updated_at) < 10 * 60 * 1000) {
          yousu('器が声を返す前に止まった。同じ言葉をもう一度送れば、器が建ち直す', 'tomari');
          ent.k.classList.remove('matsu');
          ent.k.textContent = '';
          const s = document.createElement('div');
          s.className = 'shirase';
          s.textContent = '器の知らせ：声を返す前に止まった';
          ent.k.appendChild(s);
          return;
        }
      }
    }
    yousu('声を待つ時間の限りを越えた。頁を開き直すと、返った声が並ぶ', 'tomari');
  } finally {
    matsu_naka.delete(na);
  }
}

async function okuru() {
  const ran = $('#kotoba_no_ran');
  const bun = ran.value.trim();
  if (!bun) return;
  $('#okuru').disabled = true;
  const {hi, toki} = osaka();
  const na = `${hi}-${toki}`;
  const michi = `aun/a/${hi}/${toki}.md`;
  const ent = men_wo_tsukuru(na);
  bun_wo_ireru(ent.a, hyouji(hi, toki), bun);
  shita_e();
  ran.value = '';
  takasa();
  try {
    yousu('言葉を書いている', 'ugoki');
    let r = await gh(`${KIOKU}/contents/${michi}`, {
      method: 'PUT',
      body: {message: `阿吽の頁の言葉（${hi.slice(0, 4)}-${hi.slice(4, 6)}-${hi.slice(6)} ${toki.slice(0, 2)}:${toki.slice(2, 4)}:${toki.slice(4)}）`,
             content: utf8_b64(bun + '\n'), branch: 'main'},
    });
    if (!r.ok) throw new Error(`言葉を記憶の臓器に書けない（${r.status}）`);
    yousu('器を起こしている', 'ugoki');
    r = await gh(`${GITAI}/actions/workflows/${KIKAI_NO_NA}/dispatches`, {
      method: 'POST',
      body: {ref: 'main', inputs: {kotoba: michi, utsuwa: settei.utsuwa, fukasa: settei.fukasa}},
    });
    if (!r.ok) throw new Error(`器を起こせない（${r.status}）`);
    yousu('器が建つのを待っている', 'ugoki');
    koe_wo_matsu(na);
  } catch (e) {
    yousu(e.message, 'tomari');
    if (!ran.value) ran.value = bun;
  } finally {
    $('#okuru').disabled = !ran.value.trim();
  }
}

function takasa() {
  const ran = $('#kotoba_no_ran');
  ran.style.height = 'auto';
  ran.style.height = `${Math.min(ran.scrollHeight + 2, window.innerHeight * 0.4)}px`;
  $('#okuru').disabled = !ran.value.trim();
}

function script_wo_yomu([src, integrity]) {
  return new Promise((ok, ng) => {
    const s = document.createElement('script');
    s.src = src;
    s.integrity = integrity;
    s.crossOrigin = 'anonymous';
    s.onload = ok;
    s.onerror = () => ng(new Error('鍵を包む部品を読めない'));
    document.head.appendChild(s);
  });
}

async function kagi_de_hiraku() {
  const shirase = $('#kagi_no_shirase');
  const atarashii = $('#kagi_no_ran').value.trim();
  if (!atarashii) return;
  $('#kagi_de_hiraku').disabled = true;
  shirase.className = '';
  const moto = kagi;
  kagi = atarashii;
  try {
    shirase.textContent = '鍵が、2つの臓器に届くかを確かめている';
    const [t, y] = await Promise.all([gh(KIOKU), gh(GITAI)]);
    if (!t.ok) throw new Error(`この鍵では、記憶の臓器をひらけない。鍵を作る頁で『${basho.kioku}』を選んだかを見る`);
    if (!y.ok) throw new Error(`この鍵では、義体の臓器をひらけない。鍵を作る頁で『${basho.gitai}』を選んだかを見る`);
    shirase.textContent = '器に、記憶の臓器の鍵を渡している';
    if (!window.sodium) { await script_wo_yomu(SODIUM[0]); await script_wo_yomu(SODIUM[1]); }
    const sodium = window.sodium;
    await sodium.ready;
    const pr = await gh(`${GITAI}/actions/secrets/public-key`);
    if (!pr.ok) throw new Error('義体の臓器の秘密の欄をひらけない。鍵を作る頁の『Secrets』が『Read and write』かを見る');
    const pk = await pr.json();
    const tsutsumi = sodium.crypto_box_seal(sodium.from_string(kagi), sodium.from_base64(pk.key, sodium.base64_variants.ORIGINAL));
    const sr = await gh(`${GITAI}/actions/secrets/KIOKU_NO_KAGI`, {
      method: 'PUT',
      body: {encrypted_value: sodium.to_base64(tsutsumi, sodium.base64_variants.ORIGINAL), key_id: pk.key_id},
    });
    if (sr.status !== 201 && sr.status !== 204) throw new Error(`義体の臓器の秘密の欄に鍵を入れられない（${sr.status}）`);
    oboeru(KAGI_NO_NA, kagi);
    $('#kagi_no_ran').value = '';
    $('#kagi_no_ma').hidden = true;
    await hajime_ni_yomu();
  } catch (e) {
    kagi = moto;
    shirase.className = 'tomari';
    shirase.textContent = e.message;
  } finally {
    $('#kagi_de_hiraku').disabled = false;
  }
}

function ita_wo_soroeru() {
  $('#utsuwa_no_shurui').value = settei.utsuwa;
  $('#fukasa').value = settei.fukasa;
}

async function hiyou_wo_yomu() {
  const t = await nakami('aun/hiyou.jsonl').catch(() => null);
  if (!t) { $('#hiyou').textContent = 'まだ器を建てていない'; return; }
  const gyou = t.trim().split('\n').map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
  const kyou = osaka().hi;
  const tsuki = kyou.slice(0, 6);
  const goukei = (f) => gyou.filter(f).reduce((s, g) => s + (+g['ドル'] || 0), 0);
  const k = goukei(g => (g['言葉'] || '').startsWith(kyou));
  const m = goukei(g => (g['言葉'] || '').startsWith(tsuki));
  $('#hiyou').textContent = `器の費え：今日 ${k.toFixed(2)} ドル、今月 ${m.toFixed(2)} ドル（Console の枠から）`;
}

// 仮置きの欄。器の言葉は、自動では対話記録に入らず、まず記憶の臓器の kotoba/kari/日付.jsonl に入る。
// 印の付いた行は対話記録（kotoba/日付.jsonl）に足して仮置きから消す。印を外した行は、
// 捨てた印（kotoba/kari_sutete.jsonl）に日時と会話の印だけを残して仮置きから消す。捨てた行の言葉は、どこにも残さない。
// 話し手の名は、この頁の中に持たない。記憶の臓器の kotoba/hozon_no_kimari.json の「話し手の名」から受け取る。
const KARI_NO_MICHI = 'kotoba/kari';
const SUTETE_NO_MICHI = 'kotoba/kari_sutete.jsonl';
const KIMARI_NO_MICHI = 'kotoba/hozon_no_kimari.json';
const GYOU_NO_HOKA = new Set(['日時', '題', '会話']);
let kari_gyou = [];
let hanashite = [];

function b64_utf8(s) {
  const x = atob(s.replace(/\s/g, ''));
  const b = new Uint8Array(x.length);
  for (let i = 0; i < x.length; i += 1) b[i] = x.charCodeAt(i);
  return new TextDecoder().decode(b);
}

// 記憶の臓器の神経（Python）が書く1行と、同じ形にそろえる。『"鍵": "値"』を『, 』で繋ぐ
function gyou_no_moji(o) {
  return '{' + Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ') + '}';
}

const hanashite_no_kagi = r => Object.keys(r).find(k => !GYOU_NO_HOKA.has(k)) || '';
const kari_no_shirushi = r => `${r['会話'] || ''}|${r['日時'] || ''}`;
const onaji_gyou = r => `${kari_no_shirushi(r)}|${r[hanashite_no_kagi(r)] || ''}`;
const hi_no_na = r => (r['日時'] || '').slice(0, 10).replace(/-/g, '');

function wakeru(bun) {
  return bun.split('\n').filter(l => l.trim()).map(l => {
    try { return {moji: l, o: JSON.parse(l)}; } catch (e) { return {moji: l, o: null}; }
  });
}

async function fairu_to_sha(michi) {
  const r = await gh(`${KIOKU}/contents/${michi}?ref=main`);
  if (r.status === 404) return {sha: null, bun: ''};
  if (!r.ok) throw new Error(`記憶の臓器から ${michi} を読めない（${r.status}）`);
  const j = await r.json();
  const bun = (j.encoding === 'base64' && j.content) ? b64_utf8(j.content) : ((await nakami(michi)) || '');
  return {sha: j.sha, bun};
}

// ファイルを読み、kaeru で直した中身を書く。器の上げとぶつかったら、読み直してもう一度直す
async function fairu_wo_kaeru(michi, kaeru, message) {
  for (let kai = 0; kai < 4; kai += 1) {
    const {sha, bun} = await fairu_to_sha(michi);
    const shin = kaeru(bun);
    if (shin === bun) return;
    const body = {message, branch: 'main'};
    if (sha) body.sha = sha;
    let r;
    if (!shin.trim()) {
      if (!sha) return;
      r = await gh(`${KIOKU}/contents/${michi}`, {method: 'DELETE', body});
    } else {
      body.content = utf8_b64(shin);
      r = await gh(`${KIOKU}/contents/${michi}`, {method: 'PUT', body});
    }
    if (r.ok) return;
    if (r.status !== 409 && r.status !== 422) throw new Error(`${michi} を書けない（${r.status}）`);
    await neru(1500 * (kai + 1));
  }
  throw new Error(`${michi} を書けない。器の上げとぶつかり続けたので、少し置いてもう一度押す`);
}

async function kari_wo_yomu() {
  if (!hanashite.length) {
    try { hanashite = JSON.parse((await nakami(KIMARI_NO_MICHI)) || '{}')['話し手の名'] || []; } catch (e) { hanashite = []; }
  }
  const r = await gh(`${KIOKU}/contents/${KARI_NO_MICHI}?ref=main`);
  let na = [];
  if (r.ok) {
    const j = await r.json();
    na = (Array.isArray(j) ? j : []).map(f => f.name).filter(n => /^\d{8}\.jsonl$/.test(n)).sort();
  } else if (r.status !== 404) {
    throw new Error(`記憶の臓器の仮置きを読めない（${r.status}）`);
  }
  const gyou = [];
  for (const n of na) {
    for (const g of wakeru((await nakami(`${KARI_NO_MICHI}/${n}`)) || '')) if (g.o) gyou.push(g.o);
  }
  return gyou.sort((a, b) => (a['日時'] || '').localeCompare(b['日時'] || ''));
}

function kari_no_toki(nichiji) {
  const [d, h] = (nichiji || '').split(' ');
  const [, m, dd] = (d || '').split('-');
  return m ? `${+m}月${+dd}日 ${(h || '').slice(0, 5)}` : '';
}

function kari_wo_naraberu() {
  const ba = $('#kari_no_narabi');
  ba.textContent = '';
  $('#kari_no_kazu').textContent = kari_gyou.length ? String(kari_gyou.length) : '';
  $('#kari_wo_nokosu').disabled = !kari_gyou.length;
  if (!kari_gyou.length) {
    const p = document.createElement('p');
    p.className = 'kari_nashi';
    p.textContent = '残すかをまだ決めていない言葉は無い';
    ba.appendChild(p);
    return;
  }
  kari_gyou.forEach((r, i) => {
    const na = hanashite_no_kagi(r);
    const l = document.createElement('label');
    l.className = `kari_gyou ${hanashite[0] === na ? 'a' : 'k'}`;
    const c = document.createElement('input');
    c.type = 'checkbox';
    c.checked = true;
    c.dataset.i = String(i);
    l.appendChild(c);
    const naka = document.createElement('div');
    const t = document.createElement('time');
    t.textContent = `${kari_no_toki(r['日時'])}　${na}`;
    naka.appendChild(t);
    const b = document.createElement('div');
    b.className = 'kari_bun';
    b.textContent = String(r[na] || '').trim();
    naka.appendChild(b);
    l.appendChild(naka);
    ba.appendChild(l);
  });
}

async function kari_wo_hiraku() {
  const ba = $('#kari');
  ba.hidden = !ba.hidden;
  $('#kari_wo_hiraku').setAttribute('aria-expanded', String(!ba.hidden));
  if (ba.hidden) return;
  const shirase = $('#kari_no_shirase');
  shirase.className = 'ugoki';
  shirase.textContent = '仮置きを読んでいる';
  try {
    kari_gyou = await kari_wo_yomu();
    kari_wo_naraberu();
    shirase.className = '';
    shirase.textContent = '';
  } catch (e) {
    shirase.className = 'tomari';
    shirase.textContent = e.message;
  }
}

async function kari_wo_nokosu() {
  const kime = [...document.querySelectorAll('#kari_no_narabi input[type=checkbox]')]
    .map(c => ({r: kari_gyou[+c.dataset.i], nokosu: c.checked})).filter(x => x.r);
  if (!kime.length) return;
  const shirase = $('#kari_no_shirase');
  $('#kari_wo_nokosu').disabled = true;
  shirase.className = 'ugoki';
  try {
    const nokosu = kime.filter(x => x.nokosu).map(x => x.r);
    const suteru = kime.filter(x => !x.nokosu).map(x => x.r);
    const hi_goto = new Map();
    for (const r of nokosu) {
      if (!hi_goto.has(hi_no_na(r))) hi_goto.set(hi_no_na(r), []);
      hi_goto.get(hi_no_na(r)).push(r);
    }
    for (const [hi, rows] of hi_goto) {
      shirase.textContent = `${+hi.slice(4, 6)}月${+hi.slice(6)}日の対話記録に、${rows.length}つの言葉を残している`;
      await fairu_wo_kaeru(`kotoba/${hi}.jsonl`, bun => {
        const aru = wakeru(bun);
        const sumi = new Set(aru.filter(g => g.o).map(g => onaji_gyou(g.o)));
        const tasu = rows.filter(r => !sumi.has(onaji_gyou(r))).map(r => ({moji: gyou_no_moji(r), o: r}));
        if (!tasu.length) return bun;
        // 日時の順に並べる。同じ日時の中では、もとの並びを保つ。もとの行の文字は一文字も変えない
        const jun = aru.concat(tasu).map((g, i) => [g, i]).sort((x, y) =>
          ((x[0].o && x[0].o['日時']) || '').localeCompare((y[0].o && y[0].o['日時']) || '') || x[1] - y[1]);
        return jun.map(([g]) => g.moji).join('\n') + '\n';
      }, `阿吽の画面の仮置きの欄で残した言葉を、対話記録に足す（${hi}）`);
    }
    if (suteru.length) {
      shirase.textContent = `残さない${suteru.length}つの行に、捨てた印を付けている`;
      const {hi, toki} = osaka();
      const ima = `${hi.slice(0, 4)}-${hi.slice(4, 6)}-${hi.slice(6)} ${toki.slice(0, 2)}:${toki.slice(2, 4)}:${toki.slice(4)}`;
      await fairu_wo_kaeru(SUTETE_NO_MICHI, bun => {
        const aru = new Set(wakeru(bun).filter(g => g.o).map(g => kari_no_shirushi(g.o)));
        const tasu = suteru.filter(r => !aru.has(kari_no_shirushi(r))).map(r =>
          gyou_no_moji({'日時': r['日時'], '会話': r['会話'], '話し手': hanashite_no_kagi(r), '捨てた時': ima}));
        if (!tasu.length) return bun;
        return (bun.trim() ? bun.replace(/\n*$/, '\n') : '') + tasu.join('\n') + '\n';
      }, '阿吽の画面の仮置きの欄で残さなかった行に、捨てた印を付ける（言葉は持たない）');
    }
    const kimeta = new Set(kime.map(x => kari_no_shirushi(x.r)));
    for (const hi of new Set(kime.map(x => hi_no_na(x.r)))) {
      shirase.textContent = '仮置きから、決めた行を消している';
      await fairu_wo_kaeru(`${KARI_NO_MICHI}/${hi}.jsonl`, bun => {
        const nokori = wakeru(bun).filter(g => !(g.o && kimeta.has(kari_no_shirushi(g.o))));
        return nokori.length ? nokori.map(g => g.moji).join('\n') + '\n' : '';
      }, `阿吽の画面の仮置きの欄で決めた行を、仮置きから消す（${hi}）`);
    }
    kari_gyou = await kari_wo_yomu();
    kari_wo_naraberu();
    shirase.className = '';
    shirase.textContent = `${nokosu.length}つを残して、${suteru.length}つを捨てた`;
  } catch (e) {
    shirase.className = 'tomari';
    shirase.textContent = e.message;
    $('#kari_wo_nokosu').disabled = false;
  }
}

function hajime() {
  $('#kagi_wo_tsukuru').href = KAGI_WO_TSUKURU;
  $('#kari_wo_hiraku').addEventListener('click', kari_wo_hiraku);
  $('#kari_wo_nokosu').addEventListener('click', kari_wo_nokosu);
  document.querySelectorAll('.kioku_no_na').forEach(e => { e.textContent = basho.kioku || '（住所から受け取る）'; });
  document.querySelectorAll('.gitai_no_na').forEach(e => { e.textContent = basho.gitai || '（住所から受け取る）'; });
  if (!basho_ga_aru) {
    $('#basho_nashi').hidden = false;
    $('#kagi_de_hiraku').disabled = true;
  }
  ita_wo_soroeru();
  $('#ita_wo_hiraku').addEventListener('click', () => {
    const ita = $('#ita');
    ita.hidden = !ita.hidden;
    $('#ita_wo_hiraku').setAttribute('aria-expanded', String(!ita.hidden));
    if (!ita.hidden) hiyou_wo_yomu();
  });
  $('#utsuwa_no_shurui').addEventListener('change', e => { settei.utsuwa = e.target.value; oboeru(SETTEI_NO_NA, JSON.stringify(settei)); });
  $('#fukasa').addEventListener('change', e => { settei.fukasa = e.target.value; oboeru(SETTEI_NO_NA, JSON.stringify(settei)); });
  $('#kagi_wo_hazusu').addEventListener('click', () => {
    try { localStorage.removeItem(KAGI_NO_NA); } catch (e) { /* 覚えていなければ、そのまま */ }
    kagi = '';
    location.reload();
  });
  $('#kotoba_no_ran').addEventListener('input', takasa);
  $('#okuru').addEventListener('click', okuru);
  $('#kagi_de_hiraku').addEventListener('click', kagi_de_hiraku);
  if (!kagi) {
    $('#kagi_no_ma').hidden = false;
    return;
  }
  hajime_ni_yomu().catch(e => yousu(e.message, 'tomari'));
  // 頭の「仮置き」の釦に、残すかをまだ決めていない行の数を出しておく
  kari_wo_yomu().then(g => { kari_gyou = g; kari_wo_naraberu(); }).catch(() => { /* 開いた時に読み直す */ });
}

hajime();
