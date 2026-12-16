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

  // Shared "lobby" listing open rooms, built on plain broadcast messages (the same thing
  // battles use). Hosts post their room every few seconds and answer "who's open?" right away;
  // people on the Battle menu ask when they arrive and every few seconds after. A room drops
  // off the list when its host says goodbye or goes quiet for 12 seconds.
  function makeLobby(post, listen, close, onRooms) {
    const rooms = new Map();
    let mine = null, beat = null, ask = null, sweep = null;
    const emit = () => onRooms && onRooms([...rooms.values()].map(r => r.info));
    listen(m => {
      if (!m) return;
      if (m.ask) { if (mine) post({ info: mine }); }
      else if (m.info && m.info.code) { if (onRooms) { rooms.set(m.info.code, { info: m.info, at: Date.now() }); emit(); } }
      else if (m.gone) { if (rooms.delete(m.gone)) emit(); }
    });
    if (onRooms) {
      post({ ask: 1 });
      ask = setInterval(() => post({ ask: 1 }), 5000);
      sweep = setInterval(() => {
        let changed = false;
        for (const [c, r] of rooms) if (Date.now() - r.at > 12000) { rooms.delete(c); changed = true; }
        if (changed) emit();
      }, 1000);
      setTimeout(emit, 0);                 // show "no open rooms" right away if nobody answers
    }
    const bye = () => { if (mine) post({ gone: mine.code }); };
    addEventListener('pagehide', bye);
    return {
      announce(info) {
        if (!info && mine) post({ gone: mine.code });
        mine = info;
        clearInterval(beat);
        if (info) { post({ info }); beat = setInterval(() => post({ info: mine }), 4000); }
      },
      close() {
        bye(); mine = null;
        clearInterval(beat); clearInterval(ask); clearInterval(sweep);
        removeEventListener('pagehide', bye);
        close();
      }
    };
  }

  async function lobbyOnline(onRooms) {
    await loadLib();
    const cfg = window.BRODZLET_SUPABASE;
    client = client || window.supabase.createClient(cfg.url, cfg.key);
    const ch = client.channel('brodzlet-lobby', { config: { broadcast: { self: false, ack: false } } });
    let handler = null;
    ch.on('broadcast', { event: 'l' }, ({ payload }) => handler && handler(payload));
    await new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error('Timed out')), 12000);
      ch.subscribe(status => {
        if (status === 'SUBSCRIBED') { clearTimeout(t); ok(); }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(t); no(new Error(status)); }
      });
    });
    return makeLobby(m => ch.send({ type: 'broadcast', event: 'l', payload: m }), f => { handler = f; },
      () => { try { client.removeChannel(ch); } catch (e) {} }, onRooms);
  }

  function lobbyLocal(onRooms) {
    const bc = new BroadcastChannel('brodzlet-lobby');
    return Promise.resolve(makeLobby(m => bc.postMessage(m), f => { bc.onmessage = e => f(e.data); }, () => bc.close(), onRooms));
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
