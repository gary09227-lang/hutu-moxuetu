/* ===== 連線層：兩種通道、同一組介面 =====
   open({host,code,onMsg(addr,m),onClose(addr)}) → {me, send(addr,m), speak(stream|null), sync(addrs), close()}
   addr 為 'host' 代表房主。
   - PeerNet：正式架站用，瀏覽器點對點（PeerJS），語音走 WebRTC
   - RoomNet：在 claude.ai 試玩頁裡用，語音切成小段 Opus 傳送 */
const PRE = 'hutu-moxuetu-';
const wait = ms => new Promise(r => setTimeout(r, ms));
const Voices = { // 收到的聲音：addr → {level()}
  muted: false, map: new Map(), ctx: null,
  ac(){ this.ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; },
  addStream(addr, stream){
    this.drop(addr);
    const el = new Audio(); el.srcObject = stream; el.autoplay = true; el.muted = this.muted; el.play().catch(() => {});
    const ac = this.ac(), an = ac.createAnalyser(); an.fftSize = 256; ac.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    this.map.set(addr, {el, level(){ an.getByteTimeDomainData(buf); let m = 0; for (const b of buf) m = Math.max(m, Math.abs(b - 128)); return m / 128; }, stop(){ el.pause(); el.srcObject = null; }});
  },
  drop(addr){ this.map.get(addr)?.stop?.(); this.map.delete(addr); },
  mute(b){ this.muted = b; for (const v of this.map.values()) { if (v.el) v.el.muted = b; if (v.gain) v.gain.gain.value = b ? 0 : 1; } },
  clear(){ [...this.map.keys()].forEach(a => this.drop(a)); }
};

const loadPeer = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = 'peerjs.min.js'; s.onload = ok; s.onerror = () => no(new Error('連線元件載入失敗')); document.head.append(s);
});
async function PeerNet(o){
  await loadPeer();
  const opt = window.PEER_OPTIONS || {}, hostId = PRE + o.code, conns = new Map(), calls = new Map();
  let stream = null, targets = [], dead = false;
  const peer = o.host ? new Peer(hostId, opt) : new Peer(opt);
  await new Promise((ok, no) => {
    const t = setTimeout(() => { peer.destroy(); no(new Error('連不上配對伺服器，請檢查網路')); }, 15000);
    peer.once('open', () => { clearTimeout(t); ok(); });
    peer.once('error', e => { clearTimeout(t); peer.destroy(); no(Object.assign(new Error('連線失敗：' + e.type), {type: e.type})); });
  });
  peer.on('error', () => {});
  peer.on('disconnected', () => { if (!dead) setTimeout(() => { if (!dead && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 1500); });
  const wire = c => {
    c.on('data', m => o.onMsg(c.peer, m));
    c.on('close', () => { if (conns.get(c.peer) === c) { conns.delete(c.peer); o.onClose(c.peer); } });
    conns.set(c.peer, c);
  };
  if (o.host) peer.on('connection', c => conns.size >= 12 ? c.close() : wire(c));   // 擋掉大量亂連
  const dial = () => new Promise((ok, no) => {
    const c = peer.connect(hostId, {reliable: true, serialization: 'json'});
    const bad = e => { if (e.type === 'peer-unavailable') { clearTimeout(t); no(new Error('找不到這個房間，請確認房號')); } };
    const t = setTimeout(() => { peer.off('error', bad); no(new Error('連不到房主，可能是網路環境擋住了連線')); }, 15000);
    peer.on('error', bad);
    c.once('open', () => { clearTimeout(t); peer.off('error', bad); ok(); }); wire(c);
  });
  if (!o.host) try { await dial(); } catch (e) { dead = true; peer.destroy(); throw e; }
  peer.on('call', async call => {          // 只接同房玩家的語音，陌生人一律掛斷
    for (let k = 0; k < 10 && !targets.includes(call.peer); k++) await wait(500);
    if (dead || !targets.includes(call.peer)) return call.close();
    call.answer();
    call.on('stream', s => Voices.addStream(call.peer, s));
    call.on('close', () => Voices.drop(call.peer));
  });
  const recall = () => {
    for (const [a, c] of calls) if (!stream || !targets.includes(a)) { c.close(); calls.delete(a); }
    if (stream) for (const a of targets) if (!calls.has(a)) {
      const c = peer.call(a, stream); if (!c) continue;
      calls.set(a, c); c.on('close', () => { if (calls.get(a) === c) calls.delete(a); }); c.on('error', () => calls.delete(a));
    }
  };
  return {me: peer.id, redial: dial,
    send(a, m){ const c = conns.get(a === 'host' ? hostId : a); if (c?.open) c.send(m); },
    async speak(s){ stream = s; recall(); },
    sync(list){ targets = list.filter(a => a && a !== peer.id); recall(); for (const a of [...Voices.map.keys()]) if (!targets.includes(a)) Voices.drop(a); },
    close(){ dead = true; stream = null; recall(); setTimeout(() => peer.destroy(), 200); }};
}

async function RoomNet(o){
  const lobby = await Promise.race([window.claude.use('room'), wait(20000)]);
  if (!lobby) throw new Error('這個試玩頁目前無法連線，請先登入 Claude 再開啟');
  const room = await lobby.join('g' + o.code);
  let mates = [], mine = '', hostAddr = null, off = [], stop = null, dead = false;
  const me = () => mine ||= room.peers().find(p => p.sameTab)?.peer || '';
  for (let k = 0; k < 40 && !me(); k++) await wait(150);
  if (o.host) { // 房號被別人用了就換一個
    await wait(900);
    if (room.peers().some(p => !p.sameTab && p.presence.host)) { room.leave(); throw Object.assign(new Error('房號重複'), {type: 'unavailable-id'}); }
    room.presence({host: 1});
  }
  off.push(room.on('g', x => {
    if (x.sameTab || !x.data) return;
    const {to, m} = x.data;
    if (o.host ? to !== 'host' : to !== me()) return;
    if (!o.host) { if (!room.peers().some(p => p.peer === x.peer && p.presence.host)) return; hostAddr = x.peer; }
    o.onMsg(x.peer, m);
  }));
  off.push(room.onPeers(c => c.left.forEach(p => { Voices.drop(p.peer); decs.get(p.peer)?.close(); decs.delete(p.peer); if (o.host || p.peer === hostAddr) o.onClose(p.peer); })));
  const decs = new Map();
  off.push(room.on('v', x => {
    if (x.sameTab || !mates.includes(x.peer) || !Array.isArray(x.data?.k) || !window.AudioDecoder) return;
    let d = decs.get(x.peer);
    if (!d || d.dec.state === 'closed') {
      const ac = Voices.ac(), gain = ac.createGain(); gain.gain.value = Voices.muted ? 0 : 1; gain.connect(ac.destination);
      d = {at: 0, ts: 0, lv: 0, t: 0, close(){ try { this.dec.close(); } catch {} }};
      d.dec = new AudioDecoder({error(){}, output(a){
        const b = ac.createBuffer(1, a.numberOfFrames, a.sampleRate), f = new Float32Array(a.numberOfFrames);
        a.copyTo(f, {planeIndex: 0, format: 'f32-planar'}); a.close(); b.copyToChannel(f, 0);
        let m = 0; for (let i = 0; i < f.length; i += 8) m = Math.max(m, Math.abs(f[i])); d.lv = m; d.t = performance.now();
        if (d.at < ac.currentTime + 0.02) d.at = ac.currentTime + 0.22;      // 重新緩衝
        if (d.at > ac.currentTime + 1.2) return;                              // 落後太多就丟掉
        const s = ac.createBufferSource(); s.buffer = b; s.connect(gain); s.start(d.at); d.at += b.duration;
      }});
      d.dec.configure({codec: 'opus', sampleRate: 48000, numberOfChannels: 1});
      decs.set(x.peer, d);
      Voices.map.set(x.peer, {gain, level: () => performance.now() - d.t < 400 ? d.lv : 0, stop(){ gain.disconnect(); }});
    }
    for (const s of x.data.k.slice(0, 8)) try {
      d.dec.decode(new EncodedAudioChunk({type: 'key', timestamp: d.ts, data: Uint8Array.from(atob(s), c => c.charCodeAt(0))})); d.ts += 60000;
    } catch {}
  }));
  return {me: me(), redial: async () => { for (let k = 0; k < 25 && !room.peers().some(p => p.presence.host); k++) await wait(200); if (!room.peers().some(p => p.presence.host)) throw new Error('找不到這個房間，請確認房號'); },
    send(a, m){ room.emit('g', {to: a, m}).catch(e => { if (e.code === 'not_permitted') o.onDenied?.(); }); },
    async speak(stream){
      stop?.(); stop = null; if (!stream) return;
      if (!window.AudioEncoder) throw new Error('這個瀏覽器不支援試玩版語音，請改用 Chrome');
      const ac = Voices.ac(), src = ac.createMediaStreamSource(stream), sp = ac.createScriptProcessor(2048, 1, 1), z = ac.createGain(); z.gain.value = 0;
      let ts = 0, pack = [], hot = 0;
      const enc = new AudioEncoder({error(){}, output(c){
        const u = new Uint8Array(c.byteLength); c.copyTo(u); pack.push(btoa(String.fromCharCode(...u)));
        if (pack.length >= 3) { room.emit('v', {k: pack}).catch(() => {}); pack = []; }
      }});
      enc.configure({codec: 'opus', sampleRate: ac.sampleRate, numberOfChannels: 1, bitrate: 20000, opus: {frameDuration: 60000}});
      sp.onaudioprocess = e => {
        const f = new Float32Array(e.inputBuffer.getChannelData(0)); let m = 0; for (const s of f) m = Math.max(m, Math.abs(s));
        if (m > 0.02) hot = performance.now(); if (performance.now() - hot > 600) return;   // 沒講話就不傳
        enc.encode(new AudioData({format: 'f32-planar', sampleRate: ac.sampleRate, numberOfFrames: f.length, numberOfChannels: 1, timestamp: ts, data: f}));
        ts += Math.round(f.length / ac.sampleRate * 1e6);
      };
      src.connect(sp); sp.connect(z); z.connect(ac.destination);
      stop = () => { src.disconnect(); sp.disconnect(); z.disconnect(); try { enc.close(); } catch {} };
    },
    sync(list){ mates = list; }, close(){ if (dead) return; dead = true; stop?.(); off.forEach(f => f()); room.presence({host: null}).catch(() => {}); setTimeout(() => room.leave(), 200); }};
}
const IN_CLAUDE = !!window.claude?.use;
const openNet = o => IN_CLAUDE ? RoomNet(o) : PeerNet(o);
