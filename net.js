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

  window.BrodNet = {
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
