/* ===== 特效與音效 ===== */
const FX = (() => {
  const cv = document.getElementById('fx'), g = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W, H, parts = [], acts = [], run = false, prev = 0;
  const size = () => { const d = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); };
  addEventListener('resize', size); size();
  const R = (a, b) => a + Math.random() * (b - a);
  const go = () => { if (!run) { run = true; prev = performance.now(); requestAnimationFrame(loop); } };
  function loop(t){
    const dt = Math.min(0.05, (t - prev) / 1000); prev = t; g.clearRect(0, 0, W, H);
    acts = acts.filter(a => { a.t += dt; if (a.t < 0) return true; const p = a.t / a.d; if (p >= 1) { a.end?.(); return false; } g.save(); a.draw(p, a.t); g.restore(); return true; });
    parts = parts.filter(p => {
      p.t += dt; if (p.t < 0) return true; if (p.t > p.life) return false;
      p.vy += p.gr * dt; p.vx *= 1 - p.fr * dt; p.vy *= 1 - p.fr * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = 1 - p.t / p.life; g.globalAlpha = Math.min(1, k * 1.8); g.fillStyle = p.c;
      g.globalCompositeOperation = p.blood ? 'source-over' : 'lighter';
      if (p.blood) { const a = Math.atan2(p.vy, p.vx), l = Math.min(3.2, 1 + Math.hypot(p.vx, p.vy) / 260); g.beginPath(); g.ellipse(p.x, p.y, p.r * l, p.r, a, 0, 7); g.fill(); }
      else if (p.e) { g.globalCompositeOperation = 'source-over'; g.font = p.r * 2 + 'px serif'; g.textAlign = 'center'; g.fillText(p.e, p.x, p.y); }
      else { const r = p.r * (0.4 + k * 0.6); g.globalAlpha *= 0.25; g.beginPath(); g.arc(p.x, p.y, r * 2.6, 0, 7); g.fill(); g.globalAlpha *= 4; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill(); }
      return true;
    });
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    if (parts.length || acts.length) requestAnimationFrame(loop); else { run = false; g.clearRect(0, 0, W, H); }
  }
  const part = o => parts.push({t: 0, life: 1, vx: 0, vy: 0, gr: 0, fr: 0, r: 3, c: '#fff', ...o});
  const burst = (x, y, n, c, sp = 260, o = {}) => { if (calm) n = n / 5; for (let i = 0; i < n; i++) { const a = R(0, 6.283), v = R(0.15, 1) * sp; part({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, fr: 2.2, r: R(1.2, 4), life: R(0.5, 1.2), c: Math.random() < 0.3 ? '#fff6d8' : c, ...o}); } };
  const act = (d, draw, delay = 0, end) => acts.push({t: -delay, d, draw, end});

  // 魔法陣：雙圈、六芒星、符文
  function circle(x, y, r, c, glyph){
    act(1.25, p => {
      const s = p < 0.18 ? 1 - Math.pow(1 - p / 0.18, 3) : 1 + (p - 0.18) * 0.12, a = p > 0.7 ? (1 - p) / 0.3 : 1;
      g.translate(x, y); g.scale(s, s); g.globalAlpha = a;
      const gl = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.7); gl.addColorStop(0, c); gl.addColorStop(0.5, c + '55'); gl.addColorStop(1, c + '00');
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * 0.55; g.fillStyle = gl; g.beginPath(); g.arc(0, 0, r * 1.7, 0, 7); g.fill();
      g.globalAlpha = a; g.strokeStyle = '#fff3c9'; g.lineWidth = 2.5;
      for (const k of [1, 0.84, 0.48]) { g.beginPath(); g.arc(0, 0, r * k, 0, 7); g.stroke(); }
      g.save(); g.rotate(p * 2.4); g.strokeStyle = c; g.lineWidth = 3;
      for (let t = 0; t < 2; t++) { g.beginPath(); for (let i = 0; i < 3; i++) { const q = i * 2.0944 + t * 1.0472; g[i ? 'lineTo' : 'moveTo'](Math.cos(q) * r * 0.84, Math.sin(q) * r * 0.84); } g.closePath(); g.stroke(); }
      g.restore(); g.save(); g.rotate(-p * 1.6); g.fillStyle = '#fff3c9'; g.font = `${r * 0.13}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * 0.5236); g.fillText('ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ'[i], 0, -r * 0.92); g.restore(); } g.restore();
      g.globalCompositeOperation = 'source-over'; g.font = `${r * 0.72}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(glyph, 0, r * 0.05);
    });
  }
  function bolt(a, b, c, t0){
    act(0.45, p => { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - p; g.lineJoin = 'round';
      const pts = [a]; for (let i = 1; i < 9; i++) pts.push({x: a.x + (b.x - a.x) * i / 9 + R(-14, 14), y: a.y + (b.y - a.y) * i / 9 + R(-14, 14)}); pts.push(b);
      for (const [w, k] of [[10, c + '66'], [3, '#fff']]) { g.lineWidth = w; g.strokeStyle = k; g.beginPath(); pts.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q.x, q.y)); g.stroke(); } }, t0);
  }
  function shot(a, b, s, t0){
    const m = {x: (a.x + b.x) / 2 + R(-40, 40), y: Math.min(a.y, b.y) - 50};
    act(0.42, p => { const q = 1 - p, x = q * q * a.x + 2 * q * p * m.x + p * p * b.x, y = q * q * a.y + 2 * q * p * m.y + p * p * b.y;
      g.font = '34px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.g, x, y);
      for (let i = 0; i < 3; i++) part({x: x + R(-6, 6), y: y + R(-6, 6), vx: R(-30, 30), vy: R(-30, 30), r: R(2, 5), life: R(0.2, 0.5), c: s.c}); }, t0, () => burst(b.x, b.y, 34, s.c, 240));
  }
  // 施法成功
  function success(n, from, targets){
    const s = SPELLS[n], c = {x: W / 2, y: H * 0.42}, r = Math.min(W, H) * 0.3;
    circle(c.x, c.y, r, s.c, s.g); burst(c.x, c.y, 90, s.c, 480);
    for (let i = 0; i < (calm ? 4 : 26); i++) part({x: from.x, y: from.y, vx: (c.x - from.x) * R(1.5, 3) + R(-60, 60), vy: (c.y - from.y) * R(1.5, 3) + R(-60, 60), fr: 2, r: R(1.5, 4), life: R(0.4, 0.8), c: s.c});
    for (const t of targets) n === 5 ? bolt(c, t, s.c, 0.5) : shot(c, t, s, 0.5);
    if (n === 6 && !calm) for (let i = 0; i < 60; i++) part({x: R(-40, W), y: R(-80, H * 0.4), vx: R(60, 220), vy: R(160, 380), r: R(1.5, 4), life: R(0.8, 1.5), c: '#dff6ff'});
    if (n === 1 && !calm) for (let i = 0; i < 110; i++) part({t: -i * 0.006, x: R(0, W), y: H + 10, vx: R(-40, 40), vy: R(-760, -260), fr: 0.8, r: R(4, 11), life: R(0.6, 1.2), c: ['#ff7a3c', '#ffb02e', '#ff3b1f'][i % 3]});
    if ([2, 3, 4, 8].includes(n)) for (let i = 0; i < (calm ? 4 : 16); i++) part({t: -R(0.2, 0.6), x: from.x + R(-80, 80), y: from.y + R(0, 30), vy: R(-130, -50), r: R(7, 13), life: R(0.9, 1.5), e: {2: '👻', 3: '✨', 4: '🪶', 8: '💚'}[n]});
  }
  // 施法失敗：一把劍斜砍過去，留下刀痕、噴血、滴血
  function slash(box, dmg, mine){
    const x = box.x + box.width / 2, y = box.y + box.height / 2, L = mine ? Math.min(W * 0.46, 420) : Math.max(box.width, 240) * 0.6, ang = -0.42 + Math.PI, dx = Math.cos(ang), dy = Math.sin(ang) * -1;
    const A = {x: x - dx * L, y: y - dy * L}, B = {x: x + dx * L, y: y + dy * L}, th = Math.atan2(B.y - A.y, B.x - A.x), T = 0.24;
    const blade = (len, w, c) => { g.save(); g.translate(x, y); g.rotate(th); g.fillStyle = c; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(-L + len * L, -w, -L + 2 * L * len, 0); g.quadraticCurveTo(-L + len * L, w * 0.55, -L, 0); g.fill(); g.restore(); };
    act(1.5, (p, t) => { const k = Math.min(1, t / T), a = t < 0.5 ? 1 : Math.max(0, 1 - (t - 0.5)); g.globalAlpha = a; blade(k, 17 + dmg * 5, '#6d0014'); blade(k, 11 + dmg * 4, '#d3102f'); g.globalAlpha = Math.max(0, 1 - t * 2.6); blade(k, 13 + dmg * 4, '#fff'); });
    act(0.42, p => { const k = Math.min(1, p * 0.42 / T), q = {x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k}; g.globalAlpha = p > 0.6 ? (1 - p) / 0.4 : 1;
      g.translate(q.x, q.y); g.rotate(th - 1.15 + k * 0.5); const z = mine ? 1.5 : 1.05; g.scale(z, z);
      g.fillStyle = '#eef3ff'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-8, -18); g.lineTo(-7, -92); g.lineTo(7, -92); g.lineTo(8, -18); g.fill(); g.fillStyle = '#a9b6d8'; g.fillRect(0, -92, 7, 76);
      g.fillStyle = '#e8a93c'; g.fillRect(-20, -100, 40, 9); g.fillStyle = '#5a3420'; g.fillRect(-4, -126, 8, 27); g.fillStyle = '#ffd76a'; g.beginPath(); g.arc(0, -129, 6, 0, 7); g.fill(); });
    const reds = ['#e3122f', '#b40a22', '#ff3b50', '#8c0418'], N = calm ? 12 : (mine ? 90 : 55) + dmg * 22;
    for (let i = 0; i < N; i++) { const u = Math.random(), a = th - 1.57 + R(-0.75, 0.75), v = R(60, 520); part({blood: 1, t: -u * T, x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u, vx: Math.cos(a) * v * (Math.random() < 0.3 ? -0.6 : 1), vy: Math.sin(a) * v, gr: 900, fr: 0.6, r: R(1.5, 6), life: R(0.7, 1.5), c: reds[i % 4]}); }
    for (let i = 0; i < (calm ? 2 : 9); i++) { const u = R(0.15, 0.85), px = A.x + (B.x - A.x) * u, py = A.y + (B.y - A.y) * u, len = R(30, mine ? 130 : 70), w = R(2, 4.5);
      act(1.35, p => { const l = len * Math.min(1, p * 1.6); g.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1; g.fillStyle = '#b40a22'; g.beginPath(); g.roundRect(px - w / 2, py, w, l, w); g.arc(px, py + l, w * 0.95, 0, 7); g.fill(); }, T); }
  }
  function confetti(){ for (let i = 0; i < (calm ? 10 : 130); i++) part({t: -R(0, 1.2), x: R(0, W), y: -10, vx: R(-50, 50), vy: R(80, 260), gr: 60, r: R(2, 6), life: R(1.8, 3.2), c: ['#ffcf5c', '#ff7a9c', '#b58cff', '#6dffb0', '#7fe3ff'][i % 5]}); go(); }

  // 音效全部即時合成
  let on = true;
  const tone = (f, t, d, type = 'sine', v = 0.15, f2) => { const a = Voices.ac(), o = a.createOscillator(), k = a.createGain(), s = a.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + d); k.gain.setValueAtTime(0.0001, s); k.gain.exponentialRampToValueAtTime(v, s + 0.015); k.gain.exponentialRampToValueAtTime(0.0001, s + d); o.connect(k).connect(a.destination); o.start(s); o.stop(s + d); };
  const noise = (t, d, f, f2, v, q = 1) => { const a = Voices.ac(), s = a.currentTime + t, b = a.createBuffer(1, a.sampleRate * d, a.sampleRate), c = b.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; const n = a.createBufferSource(), w = a.createBiquadFilter(), k = a.createGain(); n.buffer = b; w.type = 'bandpass'; w.Q.value = q; w.frequency.setValueAtTime(f, s); w.frequency.exponentialRampToValueAtTime(f2, s + d); k.gain.setValueAtTime(v, s); k.gain.exponentialRampToValueAtTime(0.0001, s + d); n.connect(w).connect(k).connect(a.destination); n.start(s); };
  const SND = {
    call(){ tone(420, 0, 0.18, 'triangle', 0.08, 640); }, dice(){ for (let i = 0; i < 6; i++) noise(i * 0.08, 0.05, 1800, 900, 0.3, 4); },
    ok(n){ [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f * (1 + n * 0.015), i * 0.06, 0.5, 'triangle', 0.1)); if (n === 1 || n === 7) noise(0.4, 0.8, 900, 90, 0.7); if (n === 5) noise(0.45, 0.6, 5000, 120, 0.8, 0.6); if (n === 6) noise(0.1, 1, 700, 2600, 0.25, 3); if (n === 2) tone(300, 0.2, 0.9, 'sine', 0.12, 110); },
    slash(){ noise(0, 0.22, 7000, 900, 0.9, 1.2); tone(2600, 0.02, 0.25, 'sawtooth', 0.04, 1500); noise(0.14, 0.35, 420, 90, 1, 0.8); tone(150, 0.15, 0.35, 'sine', 0.3, 45); },
    win(){ [523, 523, 523, 698, 880, 1047].forEach((f, i) => tone(f, [0, .12, .24, .36, .54, .72][i], 0.4, 'square', 0.05)); }, turn(){ tone(880, 0, 0.15, 'sine', 0.1); tone(1175, 0.1, 0.25, 'sine', 0.1); }
  };
  return {calm, success(...a){ success(...a); go(); }, slash(...a){ slash(...a); go(); }, confetti,
    snd(k, x){ if (on) try { SND[k](x); } catch {} }, get sound(){ return on; }, set sound(b){ on = b; }};
})();
