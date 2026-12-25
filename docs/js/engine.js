/* ===== 規則引擎：純資料與純函式，不碰畫面 ===== */
const SPELLS = [null,
  {n:1, g:'🐉', name:'古代巨龍',   s:'敵全體 −🎲', d:'擲骰（1～3），其他所有人失去該點數的生命。失敗時改為自己擲骰扣血！', c:'#ff7a3c'},
  {n:2, g:'👻', name:'黑暗幽靈',   s:'敵−1 我+1', d:'其他所有人各失去 1 點生命，自己回復 1 點。', c:'#b58cff'},
  {n:3, g:'🌙', name:'甜蜜的夢',   s:'自己 +🎲',   d:'擲骰（1～3），自己回復該點數的生命。', c:'#ffd76a'},
  {n:4, g:'🦉', name:'貓頭鷹',     s:'拿祕密石',   d:'偷看一顆祕密魔法石並收下。回合結束時若還活著，每顆多得 1 分。', c:'#d9a066'},
  {n:5, g:'⚡', name:'閃電暴風雨', s:'左右 −1',    d:'上家和下家各失去 1 點生命（2 人對戰時對手只扣 1 點）。', c:'#ffe94d'},
  {n:6, g:'❄️', name:'暴風雪',     s:'下家 −1',    d:'下家失去 1 點生命。', c:'#7fe3ff'},
  {n:7, g:'🔥', name:'火球',       s:'上家 −1',    d:'上家失去 1 點生命。', c:'#ff5a36'},
  {n:8, g:'🧪', name:'魔法藥水',   s:'自己 +1',    d:'自己回復 1 點生命。之後只能再唸 8。', c:'#6dffb0'}];
const MAXHP = 6, GOAL = 8, HAND = 5;

const Engine = {
  rnd: Math.random,
  int(k){ return Math.floor(this.rnd() * k); },
  shuffle(a){ for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; },

  // players: [{name, bot, ...其他欄位原樣保留}]
  newGame(players, level){
    const S = {level: level ?? 1, seats: players.map(p => ({...p, score: 0})), round: 0, turn: this.int(players.length), evs: [], q: 0};
    this.newRound(S); return S;
  },
  newRound(S){
    const N = S.seats.length, bag = [];
    for (let n = 1; n <= 8; n++) for (let k = 0; k < n; k++) bag.push(n);
    this.shuffle(bag);
    S.used = Array(9).fill(0);
    for (const p of S.seats) { p.hp = MAXHP; p.secrets = []; p.hand = bag.splice(0, HAND).map(n => ({n, not: []})); }
    for (const n of bag.splice(0, N === 2 ? 12 : N === 3 ? 6 : 0)) S.used[n]++;
    S.secret = bag.splice(0, 4);
    S.pile = bag;
    S.round++; S.last = 0; S.casts = 0; S.phase = 'play'; S.res = null;
    this.ev(S, {k: 'start', i: S.turn, r: S.round});
  },
  ev(S, e){ e.q = ++S.q; S.evs.push(e); if (S.evs.length > 4) S.evs.shift(); },
  die(){ return 1 + this.int(3); },

  cast(S, i, n){
    if (S.phase !== 'play' || S.turn !== i || !Number.isInteger(n) || n < 1 || n > 8 || n < S.last) return false;
    const me = S.seats[i], N = S.seats.length, x = me.hand.findIndex(s => s.n === n);
    const e = {k: 'cast', i, n, ok: x >= 0, x, die: 0, hit: [], heal: 0};
    const hurt = (j, d) => { d = Math.min(d, S.seats[j].hp); if (d > 0) { S.seats[j].hp -= d; e.hit.push([j, d]); } };
    if (n === 1 || (n === 3 && x >= 0)) e.die = this.die();
    if (x < 0) {
      hurt(i, n === 1 ? e.die : 1);
      for (const s of me.hand) if (!s.not.includes(n)) s.not.push(n);
      this.ev(S, e);
      if (me.hp <= 0) this.endRound(S, 'self', -1); else this.pass(S);
      return true;
    }
    me.hand.splice(x, 1); S.used[n]++; S.casts++; S.last = n;
    const heal = d => { d = Math.min(d, MAXHP - me.hp); me.hp += d; e.heal = d; };
    const others = S.seats.map((_, j) => j).filter(j => j !== i), L = (i + 1) % N, R = (i + N - 1) % N;
    if (n === 1) others.forEach(j => hurt(j, e.die));
    if (n === 2) { others.forEach(j => hurt(j, 1)); heal(1); }
    if (n === 3) heal(e.die);
    if (n === 4 && S.secret.length) me.secrets.push(S.secret.pop());
    if (n === 5) { hurt(L, 1); if (R !== L) hurt(R, 1); }
    if (n === 6) hurt(L, 1);
    if (n === 7) hurt(R, 1);
    if (n === 8) heal(1);
    this.ev(S, e);
    if (!me.hand.length) this.endRound(S, 'stones', i);
    else if (S.seats.some(p => p.hp <= 0)) this.endRound(S, 'kill', i);
    return true;
  },
  endTurn(S, i){
    if (S.phase !== 'play' || S.turn !== i || !S.casts) return false;
    this.pass(S); this.ev(S, {k: 'end', i}); return true;
  },
  pass(S){
    const p = S.seats[S.turn];
    while (p.hand.length < HAND && S.pile.length) p.hand.push({n: S.pile.pop(), not: []});
    S.turn = (S.turn + 1) % S.seats.length; S.last = 0; S.casts = 0;
  },
  endRound(S, why, w){
    if (why === 'stones') S.seats.forEach((p, j) => { if (j !== w) p.hp = 0; });
    const gain = S.seats.map((p, j) => {
      if (p.hp <= 0) return 0;
      return (j === w ? 3 : 1) + p.secrets.length;
    });
    S.seats.forEach((p, j) => p.score += gain[j]);
    S.res = {why, w, gain, champs: []};
    let c = S.seats.map((_, j) => j).filter(j => S.seats[j].score >= GOAL);
    if (c.length) {
      const best = f => { const m = Math.max(...c.map(f)); c = c.filter(j => f(j) === m); };
      best(j => gain[j]); best(j => S.seats[j].hp);
      S.res.champs = c;
    }
    S.phase = c.length ? 'gameEnd' : 'roundEnd';
    S.turn = (S.turn + 1) % S.seats.length;
  },
  next(S){ if (S.phase !== 'roundEnd') return false; this.newRound(S); return true; },

  /* 座位 i 看得到的資訊；自己的石頭不給數字 */
  view(S, i){
    const open = S.phase !== 'play';
    return {phase: S.phase, me: i, round: S.round, turn: S.turn, last: S.last, casts: S.casts, used: S.used,
      pile: S.pile.length, secret: S.secret.length, evs: S.evs, q: S.q, res: S.res,
      seats: S.seats.map((p, j) => ({name: p.name, bot: !!p.bot, off: !!p.off, mic: !!p.mic, ad: p.ad || '', hp: p.hp, score: p.score,
        hand: p.hand.map(s => j === i && !open ? {n: 0, not: s.not} : {n: s.n}),
        sec: j === i || open ? p.secrets : p.secrets.map(() => 0)}))};
  },

  /* 電腦只用自己座位的 view 推理，不偷看 */
  odds(v){
    const u = [0,1,2,3,4,5,6,7,8].map(n => n - v.used[n]);
    v.seats.forEach((p, j) => { if (j !== v.me) p.hand.forEach(s => u[s.n]--); });
    v.seats[v.me].sec.forEach(n => u[n]--);
    const out = [0];
    for (let n = 1; n <= 8; n++) {
      let miss = 1;
      for (const s of v.seats[v.me].hand) {
        if (s.not.includes(n)) continue;
        let t = 0; for (let m = 1; m <= 8; m++) if (!s.not.includes(m)) t += u[m];
        miss *= 1 - (t > 0 ? u[n] / t : 0);
      }
      out[n] = u[n] <= 0 ? 0 : 1 - miss;
    }
    return out;
  },
  think(v, level){ // 回傳要唸的數字，0 = 結束回合
    const P = this.odds(v), me = v.seats[v.me], N = v.seats.length, L = (v.me + 1) % N, R = (v.me + N - 1) % N;
    const harm = (j, d) => { const h = v.seats[j].hp; return 0.55 * Math.min(d, h) + (d >= h ? 3 : 0); };
    const avg = f => (f(1) + f(2) + f(3)) / 3, heal = d => 0.6 * Math.min(d, MAXHP - me.hp);
    const all = d => v.seats.reduce((a, _, j) => j === v.me ? a : a + harm(j, d), 0);
    const val = [0, avg(all), all(1) + heal(1), avg(heal), v.secret ? 1 : 0, harm(L, 1) + (R !== L ? harm(R, 1) : 0), harm(L, 1), harm(R, 1), heal(1)];
    const lose = d => 0.8 * d + (d >= me.hp ? 3 : 0);
    let best = 0, top = -1e9;
    for (let n = Math.max(1, v.last); n <= 8; n++) {
      const cost = n === 1 ? avg(lose) : lose(1);
      let e = P[n] * (val[n] + 0.4 + (me.hand.length === 1 ? 5 : 0) + (8 - n) * 0.12) - (1 - P[n]) * (cost + (v.casts ? 0.2 : 0));
      e += (this.rnd() - 0.5) * [2.6, 0.7, 0.05][level];
      if (P[n] === 0 && level) e -= 50;
      if (e > top) { top = e; best = n; }
    }
    return v.casts && top < 0.05 ? 0 : best;
  }
};
