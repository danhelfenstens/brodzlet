{
  // Battle networking. Online: a Supabase Realtime broadcast channel per room code
  // (no tables, no accounts). Add ?local to the address to test with two tabs on one
  // computer instead: the tabs talk through the browser's BroadcastChannel.
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  let client = null;
  const loadLib = () => window.supabase ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = LIB;
    s.onload = ok;
    s.onerror = () => no(new Error('Could not load the connection library. Check your internet.'));
    document.head.append(s);
  });

  // Shared "lobby" listing open rooms. Hosts announce their room; everyone on the Battle
  // menu watches. Online it uses Supabase presence, so a room vanishes when its host leaves.
  async function lobbyOnline(onRooms) {
    await loadLib();
    const cfg = window.BRODZLET_SUPABASE;
    client = client || window.supabase.createClient(cfg.url, cfg.key);
    const key = Math.random().toString(36).slice(2, 10);
    const ch = client.channel('brodzlet-lobby', { config: { presence: { key } } });
    const emit = () => {
      if (!onRooms) return;
      const st = ch.presenceState(), out = [];
      for (const k in st) for (const meta of st[k]) if (meta && meta.code) out.push(meta);
      onRooms(out);
    };
    ch.on('presence', { event: 'sync' }, emit);
    await new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error('Timed out')), 12000);
      ch.subscribe(status => {
        if (status === 'SUBSCRIBED') { clearTimeout(t); ok(); }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(t); no(new Error(status)); }
      });
    });
    emit();                                // show the list right away, even when it's empty
    setTimeout(emit, 1500);                // and again once presence has settled
    return {
      announce: info => info ? ch.track(info) : ch.untrack(),
      close() { try { ch.untrack(); client.removeChannel(ch); } catch (e) {} }
    };
  }
  function lobbyLocal(onRooms) {
    const bc = new BroadcastChannel('brodzlet-lobby');
    const rooms = new Map();
    let mine = null, beat = null, sweep = null;
    const emit = () => onRooms && onRooms([...rooms.values()].map(r => r.info));
    bc.onmessage = e => {
      const m = e.data || {};
      if (m.ask && mine) bc.postMessage({ info: mine });
      else if (m.info) { rooms.set(m.info.code, { info: m.info, at: Date.now() }); emit(); }
      else if (m.gone) { rooms.delete(m.gone); emit(); }
    };
    if (onRooms) {
      bc.postMessage({ ask: 1 });
      sweep = setInterval(() => {
        let changed = false;
        for (const [c, r] of rooms) if (Date.now() - r.at > 5000) { rooms.delete(c); changed = true; }
        if (changed) emit();
      }, 1000);
      setTimeout(emit, 0);
    }
    return Promise.resolve({
      announce(info) {
        if (!info && mine) bc.postMessage({ gone: mine.code });
        mine = info;
        clearInterval(beat);
        if (info) { bc.postMessage({ info }); beat = setInterval(() => bc.postMessage({ info: mine }), 2000); }
      },
      close() { if (mine) bc.postMessage({ gone: mine.code }); clearInterval(beat); clearInterval(sweep); bc.close(); }
    });
  }

  window.BrodNet = {
    lobby(onRooms) { return this.isLocal() ? lobbyLocal(onRooms) : lobbyOnline(onRooms); },

    isLocal: () => /[?&]local\b/.test(location.search) || !window.BRODZLET_SUPABASE,

    async open(code, me, { onMsg, onLeave }) {
      const name = 'brodzlet-' + code;
      if (this.isLocal()) {
        const bc = new BroadcastChannel(name);
        bc.onmessage = e => {
          const m = e.data;
          if (m && m.__leave) onLeave(m.__leave);
          else if (m && (m.to == null || m.to === me)) onMsg(m);
        };
        const bye = () => { try { bc.postMessage({ __leave: me }); } catch (e) {} };
        addEventListener('pagehide', bye);
        return {
          send: m => bc.postMessage(m),
          close() { bye(); removeEventListener('pagehide', bye); bc.close(); }
        };
      }

      await loadLib();
      const cfg = window.BRODZLET_SUPABASE;
      client = client || window.supabase.createClient(cfg.url, cfg.key);
      const ch = client.channel(name, { config: { broadcast: { self: false, ack: false }, presence: { key: me } } });
      ch.on('broadcast', { event: 'm' }, ({ payload }) => {
        if (payload && (payload.to == null || payload.to === me)) onMsg(payload);
      });
      ch.on('presence', { event: 'leave' }, ({ key }) => onLeave(key));
      await new Promise((ok, no) => {
        const t = setTimeout(() => no(new Error('Timed out connecting. School Wi-Fi may be blocking it.')), 12000);
        ch.subscribe((status, err) => {
          if (status === 'SUBSCRIBED') { clearTimeout(t); ok(); }
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(t); no(err || new Error('Could not connect (' + status + ').')); }
        });
      });
      await ch.track({ at: Date.now() });
      return {
        send: m => ch.send({ type: 'broadcast', event: 'm', payload: m }),
        close() { try { ch.untrack(); client.removeChannel(ch); } catch (e) {} }
      };
    }
  };
}
