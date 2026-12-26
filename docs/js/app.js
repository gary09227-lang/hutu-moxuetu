/* ===== 主程式：房主跑規則，其他人只收畫面 ===== */
const $ = id => document.getElementById(id), show = (id, b = true) => { $(id).hidden = !b; };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = { get(k, s = sessionStorage){ try { return JSON.parse(s.getItem('hutu.' + k)); } catch { return null; } }, set(k, v, s = sessionStorage){ try { v === null ? s.removeItem('hutu.' + k) : s.setItem('hutu.' + k, JSON.stringify(v)); } catch {} } };
const SHARE_URL = document.querySelector('meta[name=share-url]')?.content || location.href.split('#')[0];
const BOTS = ['星塵', '火花', '月影', '霧語'], clean = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 8);
const token = store.get('token') || [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); store.set('token', token);
const TURN_MS = 75000;

let G = null;   // {mode:'solo'|'host'|'guest', code, net, S(房主), lob(房主)}
let V = null, shown = null, queue = [], busy = false, seen = 0, logs = [], micOn = false, mic = null, botT = 0, lastHeard = 0;

let toastT; const toast = t => { $('toast').textContent = t; show('toast'); clearTimeout(toastT); toastT = setTimeout(() => show('toast', false), 3200); };
const err = t => { $('err').textContent = t || ''; };
function screen(s){ for (const k of ['home', 'room', 'game']) show(k, k === s); if (s !== 'game') for (const d of ['over', 'quit', 'log']) if ($(d).open) $(d).close(); }

/* ---------- 房主 ---------- */
const myName = () => clean($('name').value) || '見習生';
const newLobby = () => ({size: +$('size').value, level: +$('level').value, seats: [{name: myName(), token}]});
function saveHost(){ if (G?.mode !== 'guest' && G) store.set('host', {mode: G.mode, code: G.code, S: G.S, lob: G.lob}); }
function seatList(){ return G.S ? G.S.seats : G.lob.seats; }
function push(){ // 把最新狀態送給每個人
  if (!G || G.mode === 'guest') return;
  saveHost();
  seatList().forEach((p, i) => {
    if (!p.token) return;
    const v = G.S ? {...Engine.view(G.S, i), left: G.S.phase === 'play' && G.dead ? Math.max(0, G.dead - Date.now()) : 0}
      : {phase: 'lobby', me: i, size: G.lob.size, seats: G.lob.seats.map(p => ({name: p.name, ad: p.ad, mic: !!p.mic, off: !!p.off}))};
    if (p.token === token) onView(v); else if (p.ad && !p.off) G.net?.send(p.ad, {t: 'st', v});
  });
}
function begin(){
  if (!G?.lob || G.S) return;
  const L = G.lob, seats = L.seats.map(p => ({...p, bot: false}));
  for (let k = 0; seats.length < L.size; k++) seats.push({name: BOTS[k], bot: true});
  G.S = Engine.newGame(seats, L.level); changed(2600);
}
function changed(delay){ // 狀態改變後：設定時限、安排電腦行動
  if (advance()) return;
  clearTimeout(botT); const S = G.S, p = S.seats[S.turn];
  G.dead = G.mode === 'host' && S.phase === 'play' && !p.bot && !p.off ? Date.now() + TURN_MS + delay : 0;
  push(); plan(delay);
}
function plan(delay){
  clearTimeout(botT); const S = G.S; if (S.phase !== 'play') return;
  const p = S.seats[S.turn], auto = p.bot || p.off;
  if (!auto && !G.dead) return;
  botT = setTimeout(() => { if (!G?.S) return;
    const i = S.turn, n = Engine.think(Engine.view(S, i), p.bot ? S.level : 1);
    n ? Engine.cast(S, i, n) : Engine.endTurn(S, i); changed(pace(S));
  }, auto ? delay : Math.max(0, G.dead - Date.now()));
}
const pace = S => { const e = S.evs[S.evs.length - 1]; return e.k === 'cast' ? (e.die ? 3700 : 3000) : 1500; };
function advance(){ // 結算畫面：所有在線玩家都按了才進下一輪（或下一局）
  const S = G.S, on = S.seats.filter(p => !p.bot && !p.off);
  if (S.phase === 'play' || !on.some(p => p.ready) || !on.every(p => p.ready)) return false;
  S.seats.forEach(p => { p.ready = false; });
  if (S.phase === 'roundEnd') Engine.next(S);
  else { const q = S.q; G.S = Engine.newGame(S.seats, S.level); G.S.evs.forEach(e => { e.q += q; }); G.S.q += q; }
  changed(2600); return true;
}
function act(i, m){ // 任何玩家（含房主）的操作都經過這裡檢查
  const S = G.S; if (!S) return; let ok = false;
  if (m.a === 'cast') ok = Engine.cast(S, i, m.n);
  else if (m.a === 'end') ok = Engine.endTurn(S, i);
  else if (m.a === 'next' && S.phase !== 'play' && m.q === S.q && !S.seats[i].ready) { S.seats[i].ready = true; if (!advance()) push(); return; }
  if (ok) changed(pace(S));
}
function hostMsg(ad, m){
  if (!G || !m || typeof m !== 'object') return;
  const seats = seatList(); let i = seats.findIndex(p => p.ad === ad);
  if (m.t === 'hi') {
    const tk = m.token; if (typeof tk !== 'string' || !/^[0-9a-f]{32}$/.test(tk) || tk === token) return;
    if (i < 0) i = seats.findIndex(p => p.token === tk);
    if (i < 0) {
      const name = clean(m.name) || '見習生';
      if (G.S) { i = seats.findIndex(p => p.bot); if (i >= 0) Object.assign(seats[i], {name, bot: false, token: tk}); }
      else if (seats.length < G.lob.size) i = seats.push({name, token: tk}) - 1;
      if (i < 0) return G.net.send(ad, {t: 'full'});
    }
    const p = seats[i], fresh = p.ad !== ad || p.off; p.ad = ad; p.off = false; p.at = Date.now();
    if (fresh) { G.S ? changed(1500) : push(); }
    return;
  }
  if (i < 0) return;
  const p = seats[i]; p.at = Date.now();
  if (m.t === 'act') act(i, m);
  if (m.t === 'mic') { p.mic = !!m.on; push(); }
  if (m.t === 'bye') G.S ? (Object.assign(p, {bot: true, token: null, ad: '', mic: false, name: BOTS.find(b => !seats.some(q => q.name === b)) || '替身'}), changed(1500)) : (seats.splice(i, 1), push());
}
function hostGone(ad){ if (!G) return; const p = seatList().find(p => p.ad === ad); if (!p || p.off) return; p.off = true; p.mic = false; G.S ? changed(1500) : push(); }

/* ---------- 連線 ---------- */
async function openHost(code, saved){
  for (let k = 0; ; k++) {
    const c = code || String(10000 + Math.floor(Math.random() * 90000));
    try {
      const net = await openNet({host: true, code: c, onMsg: hostMsg, onClose: hostGone, onDenied: denied});
      G = {mode: 'host', code: c, net, S: saved?.S || null, lob: saved?.lob || newLobby()};
      const me = seatList().find(p => p.token === token); me.ad = net.me; me.mic = false;
      if (saved) { seatList().forEach(p => { if (p !== me && p.token) p.off = true; }); if (G.S) seen = 0; }
      hash(c); G.S ? changed(1500) : push(); return;
    } catch (e) { if (e.type !== 'unavailable-id' || k > (code ? 5 : 8)) throw e; if (code) await wait(3000); }
  }
}
async function openGuest(code){
  const net = await openNet({host: false, code, onMsg: (ad, m) => {
    if (m?.t === 'st') { lastHeard = Date.now(); store.set('guest', {code}); onView(m.v); }
    if (m?.t === 'full') { leave(true); err('這個房間已經滿了'); }
    if (m?.t === 'closed') { leave(true); err('房主已關閉房間'); }
  }, onClose: () => { if (G?.mode === 'guest') { lastHeard = 0; } }, onDenied: denied});
  if (IN_CLAUDE) await net.redial().catch(e => { net.close(); throw e; });
  G = {mode: 'guest', code, net}; lastHeard = Date.now(); hello(); hash(code);
}
const denied = () => toast('你的權限只能觀看，請分享者把你設為可編輯或可參與');
const hello = () => G?.net?.send('host', {t: 'hi', token, name: myName()});
const hash = c => { try { history.replaceState(null, '', c ? '#r' + c : location.pathname + location.search); } catch {} };
let dialing = false;
setInterval(async () => {
  if (!G || G.mode === 'solo') return;
  if (G.mode === 'host') { const now = Date.now(); seatList().forEach(p => { if (p.token && p.token !== token && !p.off && p.at && now - p.at > 25000) hostGone(p.ad); }); push(); return; }
  hello(); const lost = Date.now() - lastHeard > 13000; G.lost = lost; if (shown || V) status();
  if (lost && !dialing && !IN_CLAUDE) { dialing = true; await G.net.redial().then(hello).catch(() => {}); dialing = false; }
}, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) G?.mode === 'guest' ? hello() : push(); });

function leave(silent){
  if (!G) return;
  if (!silent) { if (G.mode === 'guest') G.net.send('host', {t: 'bye'}); else if (G.net) seatList().forEach(p => p.ad && p.token !== token && G.net.send(p.ad, {t: 'closed'})); }
  clearTimeout(botT); const net = G.net; setTimeout(() => net?.close(), 300); stopMic(); Voices.clear();
  G = V = shown = null; queue = []; seen = 0; logs = []; store.set('host', null); store.set('guest', null); hash(''); err(''); screen('home');
}
const send = m => { if (!G) return; G.mode === 'guest' ? G.net.send('host', {t: 'act', ...m}) : act(V.me, m); };

/* ---------- 語音聊天 ---------- */
async function toggleMic(){
  if (micOn) { stopMic(); return tellMic(); }
  store.set('mic', 1);
  try {
    mic = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}});
    await G.net.speak(mic); micOn = true;
  } catch (e) {
    mic?.getTracks().forEach(t => t.stop()); mic = null;
    toast(e.name === 'NotFoundError' ? '找不到麥克風' : e.name === 'NotAllowedError' || !navigator.mediaDevices ? '無法使用麥克風，請用 Chrome 開啟並允許麥克風權限' : e.message);
  }
  store.set('mic', null); tellMic();
}
function stopMic(){ micOn = false; mic?.getTracks().forEach(t => t.stop()); mic = null; G?.net?.speak(null); }
function tellMic(){
  for (const id of ['mic', 'roomMic']) { $(id).textContent = micOn ? (id === 'mic' ? '🎙️ 通話中' : '🎙️ 麥克風開啟中，點一下關閉') : (id === 'mic' ? '🎤 開麥' : '🎤 開麥克風'); $(id).classList.toggle('live', micOn); $(id).setAttribute('aria-pressed', micOn); }
  $('roomMic').style.background = micOn ? '#1c7a4b' : '';
  if (!G) return; if (G.mode === 'guest') G.net.send('host', {t: 'mic', on: micOn}); else { const p = seatList().find(p => p.token === token); if (p) { p.mic = micOn; push(); } }
}
$('mic').onclick = $('roomMic').onclick = toggleMic;
$('ear').onclick = () => { Voices.mute(!Voices.muted); $('ear').textContent = Voices.muted ? '🔇 靜音' : '🎧 聽'; };
setInterval(() => { for (const el of document.querySelectorAll('[data-ad]')) { const v = el.dataset.ad && Voices.map.get(el.dataset.ad); el.classList.toggle('talk', !!v && v.level() > 0.05); } }, 150);

/* ---------- 收到新狀態 → 播動畫 → 更新畫面 ---------- */
/* 房主送來的資料也不能盡信：逐欄轉成預期的型別與範圍，壞掉的整包丟棄 */
function tidy(v){
  const int = (x, lo, hi) => Math.min(hi, Math.max(lo, Math.trunc(Number(x)) || 0)), arr = (x, max) => Array.isArray(x) ? x.slice(0, max) : [];
  if (!v || !['lobby', 'play', 'roundEnd', 'gameEnd'].includes(v.phase)) return null;
  const seats = arr(v.seats, 5).map(p => ({name: clean(p?.name) || '？', ad: String(p?.ad ?? '').slice(0, 80), bot: !!p?.bot, off: !!p?.off, mic: !!p?.mic, ready: !!p?.ready, hp: int(p?.hp, 0, 6), score: int(p?.score, 0, 99),
    hand: arr(p?.hand, 5).map(s => ({n: int(s?.n, 0, 8), not: arr(s?.not, 8).map(n => int(n, 1, 8))})), sec: arr(p?.sec, 4).map(n => int(n, 0, 8))}));
  const top = seats.length - 1, me = int(v.me, 0, top); if (top < 0) return null;
  if (v.phase === 'lobby') return {phase: 'lobby', me, size: int(v.size, 2, 5), seats};
  if (top < 1) return null;
  const evs = arr(v.evs, 4).filter(e => e && ['start', 'cast', 'end'].includes(e.k)).map(e => ({q: int(e.q, 0, 1e9), k: e.k, i: int(e.i, 0, top), r: int(e.r, 0, 999), n: int(e.n, 1, 8), ok: !!e.ok, x: int(e.x, -1, 4), die: int(e.die, 0, 3), heal: int(e.heal, 0, 6), hit: arr(e.hit, 5).map(h => [int(h?.[0], 0, top), int(h?.[1], 0, 6)])}));
  const r = v.res && {why: String(v.res.why), w: int(v.res.w, -1, top), gain: seats.map((_, i) => int(v.res.gain?.[i], 0, 9)), champs: arr(v.res.champs, 5).map(i => int(i, 0, top))};
  if (v.phase !== 'play' && !r) return null;
  return {phase: v.phase, me, seats, evs, res: r || null, round: int(v.round, 0, 999), turn: int(v.turn, 0, top), last: int(v.last, 0, 8), casts: int(v.casts, 0, 9), used: Array.from({length: 9}, (_, i) => int(v.used?.[i], 0, 8)), pile: int(v.pile, 0, 36), secret: int(v.secret, 0, 4), q: int(v.q, 0, 1e9), left: int(v.left, 0, 1e6)};
}
function onView(raw){
  const v = tidy(raw); if (!v || !G) return;
  const first = !V || V.phase === 'lobby'; V = v;
  G?.net?.sync(v.seats.filter(p => !p.off).map(p => p.ad));
  if (v.phase === 'lobby') { drawRoom(v); return; }
  if (first) { screen('game'); seen = v.q - (v.evs.at(-1)?.k === 'start' ? 1 : 0); queue = []; logs = []; $('spells').innerHTML = ''; }
  const news = v.evs.filter(e => e.q > seen); seen = v.q;
  for (const e of news) logs.unshift(say(e, v)); logs.length = Math.min(logs.length, 150);
  if (news.length) { news.length = Math.min(news.length, 4); news.forEach((e, k) => queue.push({e, v: k === news.length - 1 ? v : null})); run(); }
  else if (!busy) { draw(v); verdict(); }
}
async function run(){
  if (busy) return; busy = true;
  while (queue.length && G) { const {e, v} = queue.shift(); try { await play(e, v, queue.length > 2); } catch (x) { console.error(x); if (v) draw(v); } }
  busy = false; if (V && V.phase !== 'lobby' && G) { draw(V); verdict(); if (myTurn() && shown.casts === 0) FX.snd('turn'); }
}
const who = (v, i) => i === v.me ? '你' : v.seats[i].name;
function say(e, v){
  if (e.k === 'start') return `🌟 第 ${e.r} 輪開始，由${who(v, e.i)}先施法`;
  if (e.k === 'end') return `${who(v, e.i)}結束回合`;
  const s = SPELLS[e.n], list = e.hit.map(([j, d]) => `${who(v, j)} −${d}`).join('、');
  return `${who(v, e.i)}唸「${e.n} ${s.name}」` + (e.ok ? `成功${e.die ? `，擲出 ${e.die}` : ''}${list ? `：${list}` : ''}${e.heal ? `，自己 +${e.heal}` : ''}${e.n === 4 ? '，拿走一顆祕密石' : ''}` : `失敗${e.die ? `，擲出 ${e.die}` : ''}，失去 ${e.hit[0]?.[1] ?? 0} 點生命`);
}
const tile = i => document.querySelector(`[data-i="${i}"]`);
const mid = el => { const r = el.getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2}; };
const again = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); setTimeout(() => el.classList.remove(c), 1500); };
function big(t, c, sub){ const b = $('cast'); b.className = ''; b.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); } void b.offsetWidth; b.className = c; }
function pop(i, d, h){ const el = tile(i); if (!el) return; const p = document.createElement('span'); p.className = 'pop ' + (h ? 'h' : 'd'); p.textContent = (h ? '+' : '−') + d + '♥'; el.append(p); setTimeout(() => p.remove(), 1300); }
async function play(e, v, fast){
  const now = v || V, after = () => { if (v) draw(v); };
  if (e.k !== 'cast' || fast || !tile(e.i)) { if (e.k === 'start' && $('over').open) $('over').close(); after(); if (e.k === 'start') { big(`第 ${e.r} 輪`, 'call', `${who(now, e.i)}先攻`); await wait(700); } return; }
  const s = SPELLS[e.n], t = tile(e.i); document.querySelectorAll('.p.on').forEach(x => x.classList.remove('on')); t.classList.add('on');
  $('msg').className = ''; $('msg').textContent = `${who(now, e.i)}唸出「${e.n} ${s.name}」！`; document.querySelectorAll('.sp').forEach(b => { b.disabled = true; b.classList.remove('live'); }); $('endBtn').disabled = true;
  big(`${s.g} ${s.name}！`, 'call', `${who(now, e.i)}施法`); FX.snd('call'); await wait(680);
  if (e.die) { FX.snd('dice'); for (let k = 0; k < 7; k++) { big('🎲 ' + (1 + k % 3), ''); await wait(75); } big('🎲 ' + e.die, ''); await wait(380); }
  const stone = t.querySelectorAll('.s')[e.x], box = t.getBoundingClientRect();
  if (e.ok) {
    if (stone) { stone.textContent = e.n; stone.classList.remove('q'); again(stone, 'flip'); }
    big('施法成功！', 'ok'); FX.snd('ok', e.n); FX.success(e.n, mid(stone || t), e.hit.map(([j]) => tile(j)).filter(Boolean).map(mid)); await wait(e.hit.length ? 880 : 500);
  } else {
    big('施法失敗！', 'no', e.die ? '巨龍反噬' : '挨一刀'); FX.snd('slash'); FX.slash(box, e.hit[0]?.[1] || 1, e.i === now.me); await wait(150);
    if (e.i === now.me) { again($('red'), 'on'); navigator.vibrate?.([60, 40, 140]); } if (!FX.calm) again($('game'), 'shake');
  }
  after();
  for (const [j, d] of e.hit) { pop(j, d); if (tile(j)) again(tile(j), 'hurt'); if (e.ok && j === now.me) { again($('red'), 'on'); navigator.vibrate?.(80); } }
  if (e.heal) pop(e.i, e.heal, true);
  await wait(e.ok ? 700 : 1050);
}

/* ---------- 畫面 ---------- */
function fit(){ // 螢幕太窄或太矮時整個牌桌等比縮小，確保所有卡牌都在畫面內
  const w = innerWidth, h = innerHeight, wide = w >= 800 || (w >= 560 && w > h);
  $('game').style.setProperty('--k', Math.min(1, wide ? w / 640 : w / 360, wide ? h / 470 : h / 610).toFixed(3));
}
addEventListener('resize', fit); fit();
function drawRoom(v){
  shown = null; screen('room'); $('roomCode').textContent = G.code; const host = G.mode === 'host';
  $('seats').innerHTML = Array.from({length: v.size}, (_, i) => { const p = v.seats[i]; return p ? `<div class="seat" data-ad="${esc(p.ad || '')}"><span class="av">${i ? '🧙' : '👑'}</span><b>${esc(p.name)}</b>${i === v.me ? '<span class="tag">你</span>' : ''}${p.mic ? '🎙️' : ''}${p.off ? '<span class="tag">斷線</span>' : ''}</div>` : '<div class="seat bot">🤖 空位，會由電腦補上</div>'; }).join('');
  show('begin', host); show('waitHost', !host);
}
$('spells').onclick = e => { const b = e.target.closest('.sp'); if (b && !b.disabled && !locked && !busy && myTurn()) { lock(); send({a: 'cast', n: +b.dataset.n}); } };
let locked = false; const lock = () => { locked = true; setTimeout(() => { locked = false; if (!busy && shown) draw(V); }, 2500); };
const myTurn = () => shown && shown.phase === 'play' && shown.turn === shown.me && !G?.lost;
const hearts = p => Array.from({length: 6}, (_, i) => `<i class="${i < p.hp ? '' : 'no'}">♥</i>`).join('');
function draw(v){
  if (!G) return;
  shown = v; locked = false; const N = v.seats.length, L = (v.me + 1) % N, R = (v.me + N - 1) % N, online = G.mode !== 'solo', me = v.seats[v.me], O = $('opps');
  const cls = (p, i) => (v.phase === 'play' && v.turn === i ? ' on' : '') + (p.hp <= 0 ? ' dead' : '');
  O.className = 'n' + (N - 1); O.style.setProperty('--n', N - 1);
  O.innerHTML = Array.from({length: N - 1}, (_, k) => { const i = (v.me + 1 + k) % N, p = v.seats[i];
    return `<div class="p${cls(p, i)}" data-i="${i}" data-ad="${esc(p.ad)}"><div class="nm"><span class="av">${p.off ? '📡' : p.bot ? '🤖' : '🧙'}</span><b>${esc(p.name)}</b>${N > 2 && i === L ? '<span class="tag">下家</span>' : ''}${N > 2 && i === R ? '<span class="tag">上家</span>' : ''}${p.mic ? '🎙️' : ''}<span class="sc">⭐${p.score}</span></div>
    <div class="hp" aria-label="生命 ${p.hp}">${hearts(p)}${p.sec.length ? `<span class="sec">🔮${p.sec.length}</span>` : ''}</div><div class="hand">${p.hand.map(s => `<span class="s">${+s.n || '?'}</span>`).join('')}</div></div>`; }).join('');
  const m = $('mine'); m.className = 'p me' + cls(me, v.me); m.dataset.i = v.me;
  m.innerHTML = `<div class="l"><div class="nm"><span class="av">🧙‍♀️</span><b>${esc(me.name)}</b>${me.sec.length ? `<span class="tag">🔮 ${me.sec.map(Number).join('、')}</span>` : ''}</div><div class="hp" aria-label="生命 ${me.hp}">${hearts(me)}</div><div class="nm"><span style="color:var(--gold)">⭐${me.score}/8</span><span class="pile">牌堆 ${+v.pile}</span></div></div>
    <div class="hand">${me.hand.map(s => `<div class="w"><span class="s${s.n ? '' : ' q'}">${+s.n || '?'}</span><small>${s.not?.length ? '非' + s.not.map(Number).sort().join('') : ''}</small></div>`).join('')}</div>`;
  if (!$('spells').children.length) $('spells').innerHTML = SPELLS.slice(1).map(s => `<button class="sp" data-n="${s.n}" id="sp${s.n}"><div class="n"><strong>${s.n} ${s.g}</strong><b class="left"></b></div><span>${s.name}</span><em>${s.s}</em><div class="pips"></div></button>`).join('');
  const mine = myTurn();
  for (const b of $('spells').children) { const n = +b.dataset.n; b.disabled = !mine || n < v.last; b.classList.toggle('low', mine && n < v.last); b.classList.toggle('live', mine && n >= v.last);
    const left = n - v.used[n], tag = b.querySelector('.left'); tag.textContent = '剩' + left; tag.classList.toggle('zero', !left);
    b.querySelector('.pips').innerHTML = Array.from({length: n}, (_, i) => `<i class="${i < v.used[n] ? 'u' : ''}"></i>`).join(''); b.setAttribute('aria-label', `${n} ${SPELLS[n].name}，還剩 ${left} 顆，共 ${n} 顆`); }
  $('endBtn').disabled = !mine || !v.casts; show('mic', online); show('ear', online);
  $('info').innerHTML = `第 ${+v.round} 輪<br>${online ? esc(G.code) : '單機'}`;
  $('logList').innerHTML = logs.map(t => `<div>${esc(t)}</div>`).join('') || '還沒有紀錄'; status();
}
let leftAt = 0, leftQ = -1;
function status(){
  if (!shown) return; const v = shown, m = $('msg'); if (busy) return;
  let t; if (G?.lost) t = '📡 和房主斷線了，正在重新連線…';
  else if (v.phase !== 'play') t = '這一輪結束了';
  else if (v.turn !== v.me) t = v.seats[v.turn].off ? `${who(v, v.turn)}斷線，由電腦代打…` : `${who(v, v.turn)}思考中…`;
  else t = v.casts ? `可以繼續唸 ${v.last} 以上，或結束回合` : '輪到你了！猜猜自己有哪顆石頭';
  if (V.left && v.phase === 'play') { if (leftQ !== V.q || Math.abs(leftAt - Date.now() - V.left) > 5000) { leftQ = V.q; leftAt = Date.now() + V.left; } const s = Math.ceil((leftAt - Date.now()) / 1000); if (s <= 20 && s > 0) t += `（${s}）`; }
  if (m.textContent !== t) m.textContent = t; m.className = myTurn() ? 'go' : '';
}
setInterval(status, 1000);
let overQ = -1, overAt = 0;
function verdict(){ // 每輪結算與整局勝利畫面；留在畫面上直到新的一輪真的開始
  const v = shown, r = v?.res, d = $('over'); if (!G || !v) return;
  if (!r || v.phase === 'play') { if (d.open) d.close(); return; }
  const end = v.phase === 'gameEnd', first = overQ !== v.q, champ = r.champs.map(i => who(v, i)).join('、'), top = Math.max(...v.seats.map(p => p.score));
  if (first) { overQ = v.q; overAt = Date.now() + 1800; setTimeout(verdict, 1850); }
  $('overT').textContent = end ? `🏆 ${champ}獲勝！` : `第 ${v.round} 輪結算`;
  const why = r.why === 'stones' ? `${who(v, r.w)}用完所有咒語石，其他人不得分。` : r.why === 'kill' ? `${who(v, r.w)}打倒了對手，得 3 分。` : '有人施法失敗倒下，活著的人各得 1 分。';
  $('overS').textContent = why + (end ? '' : ` 先到 ${GOAL} 分獲勝，目前最高 ${top} 分。`);
  const order = v.seats.map((p, i) => ({p, i})).sort((a, b) => r.champs.includes(b.i) - r.champs.includes(a.i) || b.p.score - a.p.score);
  $('overB').innerHTML = order.map(({p, i}) => { const rank = 1 + v.seats.filter(q => q.score > p.score).length, old = p.score - r.gain[i];
    return `<div class="rs${i === v.me ? ' my' : ''}"><span>${end && r.champs.includes(i) ? '🏆' : ['', '🥇', '🥈', '🥉'][rank] || '▫️'} <b>${esc(who(v, i))}</b>${p.hp > 0 ? '' : ' 💀'}${p.hp > 0 && p.sec.length ? ` <span class="tag">🔮+${p.sec.length}</span>` : ''}</span><b class="up">本輪 +${r.gain[i]}</b><b class="tot">${p.score} 分</b>
    <div class="bar" aria-hidden="true">${Array.from({length: GOAL}, (_, k) => `<i class="${k < old ? 'a' : k < p.score ? 'b' : ''}"></i>`).join('')}</div><div class="hand">${p.hand.map(s => `<span class="s">${s.n}</span>`).join('') || '<small>石頭全部用完</small>'}</div></div>`; }).join('');
  const people = v.seats.filter(p => !p.bot && !p.off), done = people.filter(p => p.ready).length, b = $('overN');
  b.disabled = v.seats[v.me].ready || Date.now() < overAt;   // 剛出現時先鎖住，避免連點誤觸跳過
  b.textContent = v.seats[v.me].ready ? `等其他玩家（${done}/${people.length}）` : end ? '再玩一局' : '下一輪';
  if (!d.open) d.showModal();
  if (first) { $('overB').scrollTop = 0; if (end ? r.champs.includes(v.me) : r.w === v.me) FX.snd('win'); if (end || r.w === v.me) FX.confetti(); }
}
$('over').oncancel = e => e.preventDefault();
$('over').onclose = () => setTimeout(verdict);   // 手機返回鍵強制關閉時再打開
$('overN').onclick = () => { if (shown && shown.phase !== 'play') send({a: 'next', q: shown.q}); };
$('endBtn').onclick = () => { if (myTurn() && shown.casts && !locked) { lock(); $('endBtn').disabled = true; send({a: 'end'}); } };

/* ---------- 按鈕 ---------- */
document.addEventListener('click', e => { const o = e.target.closest('[data-open]'), c = e.target.closest('[data-close]'); if (o) $(o.dataset.open).showModal(); if (c) c.closest('dialog').close(); if (e.target.tagName === 'DIALOG' && e.target.id !== 'over') e.target.close(); });
$('book').innerHTML = SPELLS.slice(1).map(s => `<div class="bk"><i>${s.g}</i><b>${s.n} ${s.name}</b><span>${s.d}</span></div>`).join('');
$('stars').innerHTML = Array.from({length: 90}, (_, i) => `<circle cx="${(i * 137.5) % 900 - 250}" cy="${(i * 71.3) % 430}" r="${i % 7 ? 0.9 : 1.8}" opacity="${0.35 + i % 5 * 0.14}"/>`).join('');
$('exit').onclick = () => { $('quitT').textContent = G?.mode === 'host' ? '你是房主，離開後房間會關閉。' : G?.mode === 'guest' ? '離開後會由電腦接手你的位置。' : '這一局的進度不會保留。'; $('quit').showModal(); };
$('quitY').onclick = $('leaveRoom').onclick = $('overX').onclick = () => { $('quit').close(); leave(); };
$('snd').onclick = () => { FX.sound = !FX.sound; $('snd').textContent = FX.sound ? '🔊' : '🔇'; $('snd').classList.toggle('off', !FX.sound); };
$('share').onclick = async () => { const url = SHARE_URL + '#r' + G.code; try { await navigator.clipboard.writeText(url); toast('已複製，貼給朋友吧'); } catch { toast(`請把房號 ${G.code} 告訴朋友`); } };
$('begin').onclick = begin;
const prefs = store.get('prefs', localStorage); if (prefs) for (const k of ['name', 'size', 'level']) if (prefs[k]) $(k).value = prefs[k];
const savePrefs = () => store.set('prefs', {name: $('name').value, size: $('size').value, level: $('level').value}, localStorage);
async function connect(btn, fn){ savePrefs(); err(''); const t = btn.textContent, all = document.querySelectorAll('#home .btn'); all.forEach(b => b.disabled = true); btn.textContent = '連線中…'; try { await fn(); } catch (e) { err(e.message); } all.forEach(b => b.disabled = false); btn.textContent = t; }
$('solo').onclick = () => { savePrefs(); G = {mode: 'solo', code: '', lob: newLobby()}; begin(); };
$('host').onclick = () => connect($('host'), () => openHost());
$('joinForm').onsubmit = e => { e.preventDefault(); const c = $('code').value.trim(); if (!/^\d{5}$/.test(c)) return err('房號是 5 位數字'); connect(e.target.querySelector('button'), () => openGuest(c)); };

/* ---------- 重新整理後接回原本的局 ---------- */
{
  const h = store.get('host'), g = store.get('guest'), link = /^#r(\d{5})$/.exec(location.hash)?.[1];
  const back = () => { if (store.get('mic') && G?.net) { store.set('mic', null); toast('麥克風已允許，請再按一次開麥'); } };
  if (h?.mode === 'solo' && h.S && !link) { G = {mode: 'solo', code: '', S: h.S, lob: h.lob}; changed(1500); }
  else if (h?.mode === 'host' && (!link || link === h.code)) connect($('host'), () => openHost(h.code, h)).then(back);
  else if (g && (!link || link === g.code)) { $('code').value = g.code; connect($('joinForm').querySelector('button'), () => openGuest(g.code)).then(back); }
  else if (link) { $('code').value = link; err(''); toast('輸入名字後按「加入」就能進房間'); }
}
