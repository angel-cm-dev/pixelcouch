// Playing with a friend: the game runs on one PC, which sends picture and sound straight to the other PC.
// The friend only sends the pressed buttons and plays as player 2, so they do not need the game.
// There is no server of ours: both PCs find each other with two codes that the players send by chat.
window.netplay = (() => {
  'use strict';
  const SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const MARK = 'PC1-';
  let now = null; // { role, pc, channel, media, on, last }

  // ---------- Codes ----------
  async function through(stream, bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
  async function pack(d) {
    const z = await through(new CompressionStream('deflate-raw'), new TextEncoder().encode(JSON.stringify({ t: d.type, s: d.sdp })));
    let s = '';
    for (const b of z) s += String.fromCharCode(b);
    return MARK + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  async function unpack(code, type) {
    const text = String(code).replace(/\s+/g, '');
    const at = text.indexOf(MARK);
    if (at < 0 || text.length > 20000) throw new Error('code');
    try {
      const raw = atob(text.slice(at + MARK.length).replace(/-/g, '+').replace(/_/g, '/'));
      const d = JSON.parse(new TextDecoder().decode(await through(new DecompressionStream('deflate-raw'), Uint8Array.from(raw, (c) => c.charCodeAt(0)))));
      if (d.t !== type || typeof d.s !== 'string') throw new Error('type');
      return { type, sdp: d.s };
    } catch { throw new Error('code'); }
  }
  /** Waits until this PC knows its own addresses, four seconds at most. */
  const settled = (pc) => new Promise((done) => {
    if (pc.iceGatheringState === 'complete') { done(); return; }
    const t = setTimeout(done, 4000);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
  });

  function begin(role, on) {
    stop();
    const pc = new RTCPeerConnection({ iceServers: SERVERS });
    const me = { role, pc, channel: null, media: null, on, live: false };
    now = me;
    pc.addEventListener('connectionstatechange', () => {
      if (now !== me) return;
      if (pc.connectionState === 'connected') { me.live = true; on('joined'); }
      if (pc.connectionState === 'failed') { const was = me.live; stop(); on(was ? 'left' : 'failed'); }
    });
    return me;
  }
  function useChannel(me, channel) {
    me.channel = channel;
    channel.addEventListener('close', () => { if (now === me) { stop(); me.on('left'); } });
    channel.addEventListener('message', (e) => {
      if (me.role !== 'host' || typeof e.data !== 'string' || e.data.length > 200) return;
      let ids;
      try { ids = JSON.parse(e.data); } catch { return; }
      if (Array.isArray(ids)) me.on('buttons', ids.filter((n) => Number.isInteger(n) && n >= 0 && n < 16));
    });
  }

  /** media: picture and sound of the game. Returns the code for the friend. */
  async function host(media, on) {
    const me = begin('host', on);
    me.media = media;
    useChannel(me, me.pc.createDataChannel('buttons'));
    for (const track of media.getTracks()) {
      if (track.kind === 'video') track.contentHint = 'motion';
      const sender = me.pc.addTrack(track, media);
      const p = sender.getParameters();
      if (track.kind === 'video' && p.encodings?.[0]) { p.encodings[0].maxBitrate = 5e6; p.degradationPreference = 'maintain-framerate'; sender.setParameters(p).catch(() => {}); }
    }
    await me.pc.setLocalDescription(await me.pc.createOffer());
    await settled(me.pc);
    return pack(me.pc.localDescription);
  }
  async function accept(code) {
    if (now?.role !== 'host') throw new Error('code');
    await now.pc.setRemoteDescription(await unpack(code, 'answer'));
  }
  /** Returns the answer that the friend sends back. */
  async function join(code, on) {
    const offer = await unpack(code, 'offer');
    const me = begin('guest', on);
    me.pc.addEventListener('datachannel', (e) => useChannel(me, e.channel));
    me.pc.addEventListener('track', (e) => { try { e.receiver.jitterBufferTarget = 0; } catch {} on('media', e.streams[0]); });
    await me.pc.setRemoteDescription(offer);
    await me.pc.setLocalDescription(await me.pc.createAnswer());
    await settled(me.pc);
    return pack(me.pc.localDescription);
  }
  function press(ids) { if (now?.role === 'guest' && now.channel?.readyState === 'open') now.channel.send(JSON.stringify(ids)); }
  function stop() {
    const me = now;
    if (!me) return;
    now = null;
    me.media?.getTracks().forEach((t) => t.stop());
    try { me.channel?.close(); } catch {}
    me.pc.close();
  }
  return { host, accept, join, press, stop, pack, unpack, get role() { return now?.role || ''; }, get live() { return !!now?.live; } };
})();
