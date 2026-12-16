{
  // Battle mode: Duel (2 players, one set) and Battle Royale (10 sets).
  // The host's browser runs the room: it picks the questions, collects scores
  // and sends out leaderboards. Everyone, host included, plays on their own screen.
  //
  // Scoring per set of 5: 200 for a first-try answer, 100 on the second try, 0 after
  // two misses, times a speed bonus from x1.0 (instant) down to x0.5 (all 40 seconds).
  // Every wrong answer locks you out for 3 seconds while the clock keeps running.

  const SET = (window.BRODZLET_SETS || [])[0];
  const SET_SECONDS = 40, LOCK_SECONDS = 3, COUNTDOWN = 3, BOARD_MIN = 5, ROYALE_SETS = 10, PER_SET = 5;
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const me = Math.random().toString(36).slice(2, 10);
  const NAME_KEY = 'brodzlet:name';

  const sfx = n => { if (window.sfx) window.sfx.play(n); };
  const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (text, cls, fn) => { const b = h('button', cls || 'bbtn', text); b.addEventListener('click', fn); return b; };
  const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 16);

  // ---------- DOM shell ----------
  const box = document.getElementById('battle');
  box.innerHTML = '';
  const top = h('div', 'btop');
  const title = h('p', 'btitle', 'Battle');
  const codeTag = h('p', 'bcode');
  const closeBtn = btn('✕', 'bclose', () => leave(true));
  closeBtn.setAttribute('aria-label', 'Leave battle');
  top.append(title, codeTag, closeBtn);
  const main = h('div', 'bmain');
  const lock = h('div', 'block');
  lock.hidden = true;
  // chat
  const chatBtn = h('button', 'bchatbtn', '💬');
  chatBtn.setAttribute('aria-label', 'Open chat');
  const badge = h('span', 'bbadge'); badge.hidden = true;
  chatBtn.append(badge); chatBtn.hidden = true;
  const chatBox = h('div', 'bchat'); chatBox.hidden = true;
  const chatHead = h('div', 'bchathead');
  chatHead.append(h('p', null, 'Room chat'), btn('✕', 'bchatx', () => toggleChat(false)));
  const chatList = h('ul', 'bchatlist');
  const chatForm = h('form', 'bchatform');
  const chatIn = h('input', 'bchatin'); chatIn.maxLength = 200; chatIn.placeholder = 'Say something…'; chatIn.autocomplete = 'off';
  chatForm.append(chatIn, h('button', 'bbtn small primary', 'Send'));
  chatBox.append(chatHead, chatList, chatForm);
  const toast = h('p', 'btoast'); toast.hidden = true;
  box.append(top, main, lock, chatBtn, chatBox, toast);

  const screen = (...kids) => { main.textContent = ''; main.append(...kids); };
  const setCode = code => { codeTag.textContent = code ? 'Room ' + code : ''; };

  // ---------- state ----------
  let net = null, isHost = false, hostId = null, code = '', myName = '';
  let roomView = null;        // last room info from the host
  let joinWaiter = null;      // resolves when the host answers our hello
  let play = null;            // my current set
  let progress = {};          // id -> questions finished this set (for duel bars and wait screen)
  let finished = new Set();   // ids done with the current set
  let lastBoard = null;
  let room = null;            // host only

  let announcer = null;       // host: lists this room in the open-room list
  let watcher = null;         // menu: watches the open-room list
  let privateRoom = false;
  const chat = { open: false, unread: 0, last: 0, toastT: null };

  try { myName = localStorage.getItem(NAME_KEY) || ''; privateRoom = localStorage.getItem('brodzlet:private') === '1'; } catch (e) {}

  // ---------- messaging ----------
  // emit: host -> everyone (and the host's own screen). toHost: player -> host.
  function emit(m) { m.from = me; if (net) net.send(m); if (m.to == null || m.to === me) onClient(m); }
  function toHost(m) { m.from = me; if (isHost) onHost(m); else if (net) net.send(m); }
  function shout(m) { m.from = me; if (net) net.send(m); onClient(m); }   // player -> everyone

  function onNet(m) {
    if (isHost && ['hello', 'res', 'bye'].includes(m.t)) onHost(m);
    else onClient(m);
  }
  function onLeave(id) {
    if (isHost) playerLeft(id);
    else if (id === hostId) fail('The host left the room.');
  }

  // ---------- open / close ----------
  function open() {
    document.body.classList.add('battling');
    box.hidden = false;
    menu();
  }

  function cleanup() {
    stopWatch();
    if (announcer) { try { announcer.close(); } catch (e) {} announcer = null; }
    chatList.textContent = ''; chat.unread = 0; toggleChat(false); chatBtn.hidden = true; toast.hidden = true;
  }

  async function leave(closeAll) {
    cleanup();
    if (net) {
      try { if (isHost) emit({ t: 'closed' }); else toHost({ t: 'bye' }); } catch (e) {}
      try { net.close(); } catch (e) {}
    }
    stopPlay();
    net = null; isHost = false; hostId = null; room = null; roomView = null; code = '';
    setCode('');
    if (closeAll) {
      box.hidden = true;
      document.body.classList.remove('battling');
      if (location.hash.startsWith('#battle')) history.replaceState(null, '', location.pathname + location.search);
    } else menu();
  }

  function fail(text) {
    cleanup();
    if (net) { try { net.close(); } catch (e) {} }
    stopPlay();
    net = null; isHost = false; room = null;
    setCode('');
    const back = btn('Back', 'bbtn', () => menu());
    screen(h('h2', 'bh', 'Uh oh.'), h('p', 'bp', text), back);
  }

  // ---------- menu ----------
  function menu(prefill) {
    title.textContent = 'Battle';
    const name = h('input', 'binput');
    name.maxLength = 16; name.placeholder = 'Your name'; name.value = myName; name.autocomplete = 'off';
    const codeIn = h('input', 'binput bcodein');
    codeIn.maxLength = 4; codeIn.placeholder = 'CODE'; codeIn.value = prefill || ''; codeIn.autocomplete = 'off';
    codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.toUpperCase().replace(/[^A-Z]/g, ''); });
    const err = h('p', 'berr');
    const needName = () => {
      const n = cleanName(name.value);
      if (!n) { err.textContent = 'Type your name first.'; name.focus(); return null; }
      myName = n; try { localStorage.setItem(NAME_KEY, n); } catch (e) {}
      return n;
    };
    const host = mode => () => { if (needName()) startHosting(mode); };
    const join = () => {
      if (!needName()) return;
      const c = codeIn.value;
      if (c.length !== 4) { err.textContent = 'Room codes are 4 letters.'; codeIn.focus(); return; }
      joinRoom(c);
    };
    codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') join(); });

    const hostRow = h('div', 'brow');
    hostRow.append(
      btn('Host a Duel', 'bbig', host('duel')),
      btn('Host a Battle Royale', 'bbig', host('royale')));
    const priv = h('label', 'bcheck');
    const box2 = h('input'); box2.type = 'checkbox'; box2.checked = privateRoom;
    box2.addEventListener('change', () => { privateRoom = box2.checked; try { localStorage.setItem('brodzlet:private', privateRoom ? '1' : '0'); } catch (e) {} });
    priv.append(box2, h('span', null, 'Private room (hidden from the list, join by code only)'));
    const roomsList = h('ul', 'brooms');
    roomsList.append(h('li', 'bempty', 'Looking for open rooms…'));
    const joinCode = c => { if (needName()) joinRoom(c); };
    watchRooms(roomsList, joinCode);
    const joinRow = h('div', 'brow');
    joinRow.append(codeIn, btn('Join', 'bbtn primary', join));
    const rules = h('details', 'brules');
    rules.append(h('summary', null, 'How scoring works'),
      h('p', null, 'Each set is 5 questions in 40 seconds. 200 points for a first-try answer, 100 on the second try, 0 after two misses. Then a speed bonus: finish instantly for ×1.0, take all 40 seconds for ×0.5. Max 1,000 per set.'),
      h('p', null, 'Every wrong answer locks you out for 3 seconds while the clock keeps running.'),
      h('p', null, 'Duel: two players, one random set. Battle Royale: 10 sets, each from a different random category.'));
    const local = window.BrodNet.isLocal() ? h('p', 'bnote', 'Local test mode: rooms only work between tabs on this computer.') : null;
    screen(h('h2', 'bh', 'Battle'), h('label', 'blabel', 'Your name'), name,
      h('label', 'blabel', 'Open rooms'), roomsList,
      h('label', 'blabel', 'Or join with a room code'), joinRow, err,
      h('label', 'blabel', 'Host a game'), hostRow, priv, rules, ...(local ? [local] : []));
    (myName ? (prefill ? null : codeIn) : name)?.focus();
  }

  // ---------- open-room list ----------
  function stopWatch() { if (watcher) { const w = watcher; watcher = null; Promise.resolve(w).then(x => x && x.close()).catch(() => {}); } }
  function watchRooms(list, joinCode) {
    stopWatch();
    const render = rooms => {
      if (!list.isConnected) return;
      list.textContent = '';
      const shown = rooms.filter(r => r && r.code).sort((a, b) => (a.phase === 'lobby' ? 0 : 1) - (b.phase === 'lobby' ? 0 : 1) || b.players - a.players);
      if (!shown.length) { list.append(h('li', 'bempty', 'No open rooms right now. Host one!')); return; }
      for (const r of shown) {
        const li = h('li', 'broom');
        const duel = r.mode === 'duel';
        const where = r.phase === 'lobby' ? 'In lobby' : r.phase === 'play' ? (duel ? 'Playing' : `Set ${r.idx + 1} of ${r.n}`) : r.phase === 'final' ? 'Game over' : (duel ? 'Playing' : `Between sets (${r.idx + 1} of ${r.n})`);
        const info = h('div', 'broominfo');
        info.append(h('p', 'broomname', `${r.host}'s ${duel ? 'Duel' : 'Battle Royale'}`),
          h('p', 'broommeta', `${r.players} ${r.players === 1 ? 'player' : 'players'}${duel ? ' of 2' : ''} · ${where} · ${r.code}`));
        const full = duel && (r.players >= 2 || r.phase !== 'lobby');
        const b = btn(full ? 'Full' : 'Join', 'bbtn small' + (full ? '' : ' primary'), () => joinCode(r.code));
        b.disabled = full;
        li.append(info, b);
        list.append(li);
      }
    };
    watcher = window.BrodNet.lobby(render).catch(() => {
      if (list.isConnected) { list.textContent = ''; list.append(h('li', 'bempty', "Couldn't load open rooms. You can still join with a code.")); }
      return null;
    });
  }

  // ---------- chat ----------
  function toggleChat(open) {
    chat.open = open;
    chatBox.hidden = !open;
    if (open) { chat.unread = 0; badge.hidden = true; toast.hidden = true; chatList.scrollTop = chatList.scrollHeight; chatIn.focus(); }
  }
  chatBtn.addEventListener('click', () => toggleChat(!chat.open));
  chatForm.addEventListener('submit', e => {
    e.preventDefault();
    const text = chatIn.value.replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!text || !net) return;
    if (Date.now() - chat.last < 1200) return;   // slow down spam
    chat.last = Date.now();
    chatIn.value = '';
    shout({ t: 'chat', name: myName, text });
  });
  function addChat(m) {
    if (roomView && roomView.chat === false && !m.sys) return;
    const li = h('li', m.sys ? 'sys' : (m.from === me ? 'me' : null));
    if (m.sys) li.textContent = m.text;
    else li.append(h('b', null, (m.from === me ? 'You' : cleanName(m.name) || 'Player') + ': '), document.createTextNode(String(m.text).slice(0, 200)));
    chatList.append(li);
    while (chatList.children.length > 100) chatList.firstChild.remove();
    chatList.scrollTop = chatList.scrollHeight;
    if (!chat.open && !m.sys && m.from !== me) {
      chat.unread++;
      badge.textContent = String(chat.unread); badge.hidden = false;
      if (!(play && !play.over)) {          // no pop-ups mid-question
        toast.textContent = (cleanName(m.name) || 'Player') + ': ' + String(m.text).slice(0, 80);
        toast.hidden = false;
        clearTimeout(chat.toastT); chat.toastT = setTimeout(() => { toast.hidden = true; }, 3500);
      }
    }
  }

  // ---------- connecting ----------
  async function connect(c) {
    code = c;
    hostId = isHost ? me : null;
    roomView = null; lastBoard = null;
    stopWatch();
    chatList.textContent = '';
    screen(h('p', 'bp', 'Connecting…'));
    net = await window.BrodNet.open(c, me, { onMsg: onNet, onLeave });
    setCode(c);
  }

  async function startHosting(mode) {
    isHost = true; hostId = me;
    const c = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    room = { mode, phase: 'lobby', players: new Map(), sets: [], idx: -1, part: [], results: new Map(), timer: null, ranks: {}, chat: true, private: privateRoom };
    try { await connect(c); } catch (e) { return fail(e.message); }
    if (!room.private) {
      window.BrodNet.lobby(null).then(a => { if (room && net) { announcer = a; announce(); } else a.close(); }).catch(() => {});
    }
    room.players.set(me, { id: me, name: myName, total: 0, left: false });
    broadcastRoom();
  }

  async function joinRoom(c) {
    isHost = false;
    try { await connect(c); } catch (e) { return fail(e.message); }
    const answered = new Promise(ok => { joinWaiter = ok; });
    const hello = () => toHost({ t: 'hello', name: myName });
    hello();
    const retry = setTimeout(hello, 1200);
    const ok = await Promise.race([answered.then(() => true), new Promise(r => setTimeout(() => r(false), 3500))]);
    clearTimeout(retry);
    joinWaiter = null;
    if (!ok && net && !hostId) fail('No game found with code ' + c + '. Check the code, and make sure the host still has the game open.');
  }

  // ---------- host logic ----------
  const active = () => [...room.players.values()].filter(p => !p.left);

  function broadcastRoom() {
    emit({
      t: 'room', code, mode: room.mode, phase: room.phase, idx: room.idx,
      n: room.sets.length || (room.mode === 'duel' ? 1 : ROYALE_SETS),
      chat: room.chat, private: room.private,
      players: active().map(p => ({ id: p.id, name: p.name, total: p.total }))
    });
    announce();
  }
  function announce() {
    if (!announcer || !room) return;
    try {
      announcer.announce({ code, mode: room.mode, host: myName, players: active().length, phase: room.phase, idx: room.idx,
        n: room.sets.length || (room.mode === 'duel' ? 1 : ROYALE_SETS) });
    } catch (e) {}
  }

  function onHost(m) {
    if (!room) return;
    if (m.t === 'hello') {
      const p = room.players.get(m.from);
      if (p && !p.left) { p.name = cleanName(m.name) || p.name; broadcastRoom(); return; }
      if (room.mode === 'duel' && active().length >= 2) { emit({ t: 'full', to: m.from }); return; }
      const nm = cleanName(m.name) || 'Player';
      room.players.set(m.from, { id: m.from, name: nm, total: 0, left: false });
      broadcastRoom();
      emit({ t: 'chat', sys: true, text: nm + ' joined' });
    } else if (m.t === 'res') {
      if (room.phase !== 'play' || m.i !== room.idx || !room.part.includes(m.from)) return;
      room.results.set(m.from, { score: Math.max(0, Math.min(1000, m.score | 0)), correct: m.correct | 0, time: +m.time || SET_SECONDS });
      checkSetDone();
    } else if (m.t === 'bye') playerLeft(m.from);
  }

  function playerLeft(id) {
    if (!room) return;
    const p = room.players.get(id);
    if (!p || id === me) return;
    if (room.phase === 'lobby') room.players.delete(id); else p.left = true;
    broadcastRoom();
    emit({ t: 'chat', sys: true, text: p.name + ' left' });
    checkSetDone();
  }

  function buildSets(count) {
    const cats = [];
    for (const c of SET.cards) if (c.mc && !cats.includes(c.cat)) cats.push(c.cat);
    return shuffle(cats).slice(0, count).map(cat => ({
      cat,
      qs: shuffle(SET.cards.filter(c => c.cat === cat && c.mc)).slice(0, PER_SET).map(c => {
        const opts = shuffle([c.mc.r, ...c.mc.w]);
        return { q: c.q, opts, ans: opts.indexOf(c.mc.r), full: c.a, n: c.n };
      })
    }));
  }

  function hostStart() {
    const n = active().length;
    if (room.mode === 'duel' && n !== 2) return;
    if (n < 1) return;
    for (const p of room.players.values()) p.total = 0;
    room.ranks = {};
    room.sets = buildSets(room.mode === 'duel' ? 1 : ROYALE_SETS);
    room.idx = -1;
    nextSet();
  }

  function nextSet() {
    clearTimeout(room.timer);
    room.idx++;
    room.phase = 'play';
    room.part = active().map(p => p.id);
    room.results = new Map();
    broadcastRoom();
    const s = room.sets[room.idx];
    emit({ t: 'set', i: room.idx, n: room.sets.length, cat: s.cat, qs: s.qs, part: room.part, mode: room.mode });
    // Safety net: end the set even if someone's result never arrives.
    room.timer = setTimeout(endSet, (COUNTDOWN + SET_SECONDS + 6) * 1000);
  }

  function checkSetDone() {
    if (!room || room.phase !== 'play') return;
    const waiting = room.part.filter(id => !room.results.has(id) && room.players.get(id) && !room.players.get(id).left);
    if (!waiting.length) endSet();
  }

  function endSet() {
    if (!room || room.phase !== 'play') return;
    clearTimeout(room.timer);
    room.phase = 'board';
    for (const id of room.part) {
      const p = room.players.get(id), r = room.results.get(id);
      if (p) { p.last = r ? r.score : 0; p.total += p.last; p.lastCorrect = r ? r.correct : 0; }
    }
    const list = active().sort((a, b) => b.total - a.total);
    const rows = list.map((p, i) => {
      const was = room.ranks[p.id];
      return { id: p.id, name: p.name, total: p.total, last: room.part.includes(p.id) ? p.last : null, correct: p.lastCorrect, move: was == null ? 0 : was - i };
    });
    list.forEach((p, i) => { room.ranks[p.id] = i; });
    const final = room.idx >= room.sets.length - 1;
    if (final) room.phase = 'final';
    broadcastRoom();
    emit({ t: 'board', i: room.idx, n: room.sets.length, rows, final, mode: room.mode, cat: room.sets[room.idx].cat });
  }

  function backToLobby() {
    clearTimeout(room.timer);
    room.phase = 'lobby'; room.idx = -1; room.sets = [];
    for (const [id, p] of room.players) { p.total = 0; if (p.left) room.players.delete(id); }
    broadcastRoom();
  }

  // ---------- client logic (everyone, host included) ----------
  function onClient(m) {
    if (m.t === 'chat') { addChat(m); return; }
    if (m.t === 'room') {
      hostId = m.from; roomView = m;
      chatBtn.hidden = m.chat === false;
      if (m.chat === false) toggleChat(false);
      if (joinWaiter) joinWaiter();
      title.textContent = m.mode === 'duel' ? 'Duel' : 'Battle Royale';
      if (m.phase === 'lobby') lobby();
      else if (!play && !lastBoardShowing()) waiting(m.phase === 'play' ? 'A set is in progress. You\'ll jump in at the next set, starting at 0 points.' : 'Joined! The next set starts when the host continues.');
      else if (lastBoardShowing()) renderBoard(lastBoard);
    } else if (m.t === 'full') {
      if (joinWaiter) joinWaiter();
      fail('That duel already has two players.');
    } else if (m.t === 'set') {
      progress = {}; finished = new Set();
      if (m.part.includes(me)) startPlay(m);
      else waiting('A set is in progress. You\'ll jump in at the next set, starting at 0 points.');
    } else if (m.t === 'prog') {
      progress[m.from] = m.k;
      if (m.done) finished.add(m.from);
      if (play && !play.over) updateDuelBar();
      else if (play && play.over) updateWaitCount();
    } else if (m.t === 'board') {
      stopPlay();
      lastBoard = { ...m, shownAt: Date.now() };
      renderBoard(lastBoard);
      sfx(m.final ? 'streak' : 'slam');
    } else if (m.t === 'closed') {
      if (!isHost) fail('The host ended the game.');
    }
  }
  const lastBoardShowing = () => main.querySelector('.bboard') != null && lastBoard && roomView && roomView.phase !== 'lobby';

  function lobby() {
    lastBoard = null;
    const v = roomView;
    const head = h('div', 'blobbyhead');
    head.append(h('p', 'blabel', 'Room code'), h('p', 'bbigcode', v.code));
    const link = location.origin + location.pathname + location.search + '#battle-' + v.code;
    const share = h('div', 'bshare');
    const copy = btn('Copy invite link', 'bbtn small', () => {
      navigator.clipboard.writeText(link).then(() => { copy.textContent = 'Copied!'; }).catch(() => { copy.textContent = 'Copy failed'; });
    });
    share.append(h('p', 'bp small', 'Friends: open Brodzlet → ⚔ Battle → type the code.'), copy);
    const list = h('ul', 'bplayers');
    for (const p of v.players) {
      const li = h('li', p.id === me ? 'me' : null);
      li.textContent = (p.id === v.from ? '👑 ' : '') + p.name + (p.id === me ? ' (you)' : '');
      list.append(li);
    }
    const count = h('p', 'bp', v.players.length + (v.players.length === 1 ? ' player' : ' players') + (v.mode === 'duel' ? ' of 2' : ''));
    const kids = [head, share, h('p', 'blabel', v.mode === 'duel' ? 'Duel: one random set of 5' : 'Battle Royale: 10 sets of 5'), count, list];
    if (v.private) kids.push(h('p', 'bp small', '🔒 Private room: not in the open-room list.'));
    if (isHost) {
      const lab = h('label', 'bcheck');
      const cb = h('input'); cb.type = 'checkbox'; cb.checked = room.chat;
      cb.addEventListener('change', () => { room.chat = cb.checked; broadcastRoom(); });
      lab.append(cb, h('span', null, 'Room chat on'));
      kids.push(lab);
    }
    if (isHost) {
      const n = v.players.length;
      const ready = v.mode === 'duel' ? n === 2 : n >= 1;
      const go = btn(v.mode === 'duel' ? (ready ? 'Start duel' : 'Waiting for an opponent…') : 'Start Battle Royale', 'bbig primary', () => { sfx('start'); hostStart(); });
      go.disabled = !ready;
      kids.push(go);
    } else kids.push(h('p', 'bp', 'Waiting for the host to start…'));
    screen(...kids);
  }

  function waiting(text) {
    screen(h('h2', 'bh', 'Hang tight'), h('p', 'bp', text));
  }

  // ---------- playing a set ----------
  function stopPlay() {
    if (play) { clearInterval(play.tick); clearTimeout(play.lockT); clearTimeout(play.nextT); }
    play = null;
    lock.hidden = true;
  }

  function startPlay(m) {
    stopPlay();
    play = { i: m.i, n: m.n, cat: m.cat, qs: m.qs, mode: m.mode, part: m.part, k: 0, tries: 0, base: 0, marks: [], start: 0, locked: false, over: false, correct: 0 };
    let c = COUNTDOWN;
    const num = h('p', 'bcount', String(c));
    screen(h('p', 'blabel', (m.mode === 'duel' ? 'Duel' : `Set ${m.i + 1} of ${m.n}`) + ' · ' + m.cat), num, h('p', 'bp', 'Get ready…'));
    sfx('click');
    const step = () => {
      if (!play || play.i !== m.i) return;
      c--;
      if (c > 0) { num.textContent = String(c); num.classList.remove('pop'); void num.offsetWidth; num.classList.add('pop'); sfx('click'); play.nextT = setTimeout(step, 1000); }
      else { sfx('start'); begin(); }
    };
    play.nextT = setTimeout(step, 1000);
  }

  function begin() {
    play.start = performance.now();
    renderQ();
    play.tick = setInterval(() => {
      if (!play || play.over) return;
      const t = elapsed();
      const bar = main.querySelector('.btimefill'), sec = main.querySelector('.btimesec');
      if (bar) bar.style.width = Math.max(0, 100 - t / SET_SECONDS * 100) + '%';
      if (sec) { sec.textContent = Math.max(0, Math.ceil(SET_SECONDS - t)) + 's'; sec.classList.toggle('low', SET_SECONDS - t <= 10); }
      if (t >= SET_SECONDS) finish(true);
    }, 100);
  }
  const elapsed = () => (performance.now() - play.start) / 1000;

  function renderQ() {
    const q = play.qs[play.k];
    const head = h('div', 'bplayhead');
    head.append(h('p', 'blabel', (play.mode === 'duel' ? 'Duel' : `Set ${play.i + 1} of ${play.n}`) + ' · ' + play.cat));
    const time = h('div', 'btime');
    const fill = h('div', 'btimefill');
    fill.style.width = Math.max(0, 100 - elapsed() / SET_SECONDS * 100) + '%';
    time.append(fill);
    const sec = h('p', 'btimesec', Math.ceil(SET_SECONDS - elapsed()) + 's');
    const dots = h('div', 'bdots');
    play.qs.forEach((_, i) => dots.append(h('span', 'bdot ' + (play.marks[i] || (i === play.k ? 'now' : '')))));
    head.append(time, sec, dots);
    const card = h('div', 'bcard');
    card.append(h('p', 'bq', q.q));
    const opts = h('div', 'bopts');
    q.opts.forEach((o, i) => {
      const b = h('button', 'bopt');
      b.dataset.sfx = 'own';
      b.append(h('span', 'k', 'ABCD'[i]), h('span', null, o));
      b.addEventListener('click', () => answer(i, b));
      opts.append(b);
    });
    card.append(opts);
    const kids = [head, card];
    if (play.mode === 'duel') kids.push(duelBars());
    screen(...kids);
  }

  function duelBars() {
    const wrap = h('div', 'bduel');
    for (const id of play.part) {
      const p = roomView && roomView.players.find(x => x.id === id);
      const row = h('div', 'bduelrow' + (id === me ? ' me' : ''));
      row.dataset.id = id;
      const bar = h('div', 'bduelbar'), fill = h('div', 'bduelfill');
      bar.append(fill);
      row.append(h('span', 'bduelname', id === me ? 'You' : (p ? p.name : 'Opponent')), bar);
      wrap.append(row);
    }
    setTimeout(updateDuelBar, 0);
    return wrap;
  }
  function updateDuelBar() {
    if (!play) return;
    main.querySelectorAll('.bduelrow').forEach(r => {
      const id = r.dataset.id;
      const k = id === me ? play.k : (progress[id] || 0);
      r.querySelector('.bduelfill').style.width = Math.min(100, k / play.qs.length * 100) + '%';
      r.classList.toggle('done', id === me ? play.over : finished.has(id));
    });
  }

  function answer(i, b) {
    if (!play || play.locked || play.over) return;
    const q = play.qs[play.k];
    if (i === q.ans) {
      play.locked = true;
      b.classList.add('right');
      sfx('right');
      play.base += play.tries === 0 ? 200 : 100;
      play.correct++;
      play.marks[play.k] = play.tries === 0 ? 'right' : 'half';
      play.nextT = setTimeout(nextQ, 380);
    } else {
      b.classList.add('wrong');
      b.disabled = true;
      sfx('wrong');
      play.tries++;
      const out = play.tries >= 2;
      if (out) play.marks[play.k] = 'miss';
      lockout(out ? q.opts[q.ans] : null, out ? nextQ : null);
    }
  }

  function lockout(answerText, then) {
    play.locked = true;
    lock.textContent = '';
    const img = h('img', 'blockbrod');
    img.src = 'assets/brod.webp'; img.alt = '';
    const n = h('p', 'blocknum', String(LOCK_SECONDS));
    lock.append(img, h('p', 'blockword', "BRODRECHT'D!"));
    if (answerText) lock.append(h('p', 'blockans', 'Answer: ' + answerText));
    lock.append(n);
    lock.hidden = false;
    let left = LOCK_SECONDS;
    const tick = () => {
      if (!play || play.over) { lock.hidden = true; return; }
      left--;
      if (left > 0) { n.textContent = String(left); play.lockT = setTimeout(tick, 1000); }
      else {
        lock.hidden = true;
        play.locked = false;
        if (then) then();
      }
    };
    play.lockT = setTimeout(tick, 1000);
  }

  function nextQ() {
    if (!play || play.over) return;
    play.k++;
    play.tries = 0;
    play.locked = false;
    shout({ t: 'prog', i: play.i, k: play.k, done: play.k >= play.qs.length });
    if (play.k >= play.qs.length) finish(false);
    else renderQ();
  }

  function finish(timedOut) {
    if (!play || play.over) return;
    play.over = true;
    clearInterval(play.tick); clearTimeout(play.lockT); clearTimeout(play.nextT);
    lock.hidden = true;
    const t = Math.min(SET_SECONDS, elapsed());
    const mult = 1 - 0.5 * t / SET_SECONDS;
    const score = Math.round(play.base * mult);
    if (timedOut) { sfx('wrong'); shout({ t: 'prog', i: play.i, k: play.k, done: true }); }
    const res = { t: 'res', i: play.i, score, correct: play.correct, time: Math.round(t * 10) / 10 };
    const big = h('p', 'bscore', String(score));
    const detail = h('p', 'bp', `${play.correct}/${play.qs.length} right · ${t.toFixed(1)} s · speed ×${mult.toFixed(2)}`);
    const count = h('p', 'bp bwaitcount');
    screen(h('p', 'blabel', timedOut ? "Time's up!" : 'Set complete'), big, detail, count);
    updateWaitCount();
    // Sent last: if this was the final result, the host shows the leaderboard right away.
    toHost(res);
  }
  function updateWaitCount() {
    const c = main.querySelector('.bwaitcount');
    if (!c || !play) return;
    const total = play.part.length;
    const done = new Set([...finished, me]).size;
    c.textContent = done >= total ? 'Everyone\'s done. Scores coming up…' : `Waiting for others… ${done}/${total} finished`;
  }

  // ---------- leaderboard ----------
  function renderBoard(b) {
    const kids = [];
    const duel = b.mode === 'duel';
    if (b.final) {
      const win = b.rows[0];
      kids.push(h('p', 'blabel', duel ? 'Duel over' : 'Final results'));
      kids.push(h('h2', 'bh', win ? (win.id === me ? '🏆 You win!' : '🏆 ' + win.name + ' wins!') : 'Game over'));
      if (!duel && b.rows.length > 1) {
        const pod = h('div', 'bpodium');
        [1, 0, 2].forEach(i => {
          const r = b.rows[i]; if (!r) return;
          const col = h('div', 'bpod p' + (i + 1));
          col.append(h('p', 'bpodname', r.name), h('p', 'bpodpts', r.total.toLocaleString()), h('div', 'bpodblock', String(i + 1)));
          pod.append(col);
        });
        kids.push(pod);
      }
    } else {
      kids.push(h('p', 'blabel', `After set ${b.i + 1} of ${b.n} · ${b.cat}`));
      kids.push(h('h2', 'bh', 'Leaderboard'));
    }
    const ol = h('ol', 'bboard');
    b.rows.forEach((r, i) => {
      const li = h('li', r.id === me ? 'me' : null);
      const mv = r.move > 0 ? '▲' + r.move : r.move < 0 ? '▼' + (-r.move) : '';
      li.append(h('span', 'brank', String(i + 1)), h('span', 'bname', r.name + (r.id === me ? ' (you)' : '')),
        h('span', 'bmove' + (r.move > 0 ? ' up' : r.move < 0 ? ' down' : ''), mv),
        h('span', 'blast', r.last == null ? 'joined' : '+' + r.last), h('span', 'btotal', r.total.toLocaleString()));
      ol.append(li);
    });
    kids.push(ol);
    const mine = b.rows.findIndex(r => r.id === me);
    if (mine === b.rows.length - 1 && b.rows.length > 1 && !b.final) kids.push(h('p', 'bp brat', 'Dr. Brod: "You dirty rat!"'));
    if (isHost) {
      const ctl = h('div', 'brow');
      if (b.final) {
        ctl.append(btn(duel ? 'Rematch' : 'Play again', 'bbig primary', () => { sfx('start'); hostStart(); }),
          btn('Back to lobby', 'bbig', backToLobby));
      } else {
        const go = btn('Continue', 'bbig primary', () => { sfx('start'); nextSet(); });
        const wait = Math.max(0, BOARD_MIN * 1000 - (Date.now() - b.shownAt));
        if (wait > 0) {
          go.disabled = true;
          const tick = () => {
            const left = Math.ceil((BOARD_MIN * 1000 - (Date.now() - b.shownAt)) / 1000);
            if (!go.isConnected) return;
            if (left > 0) { go.textContent = `Continue (${left})`; setTimeout(tick, 250); }
            else { go.textContent = 'Continue'; go.disabled = false; }
          };
          go.textContent = `Continue (${Math.ceil(wait / 1000)})`;
          setTimeout(tick, 250);   // after the button is on screen
        }
        ctl.append(go);
      }
      kids.push(ctl);
    } else kids.push(h('p', 'bp', b.final ? 'Waiting for the host…' : 'Next set starts when the host continues…'));
    screen(...kids);
  }

  // ---------- entry points ----------
  document.getElementById('battleBtn').addEventListener('click', open);
  addEventListener('keydown', e => {
    if (!document.body.classList.contains('battling')) return;
    if (e.target.tagName === 'INPUT') return;
    if (play && !play.over && !play.locked && /^[1-4]$/.test(e.key)) {
      const b = main.querySelectorAll('.bopt')[+e.key - 1];
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    } else if (e.key === 'Escape' && !net) leave(true);
  });

  // Invite links: …/brodzlet/#battle-ABCD opens the join screen once the intro is done.
  const m = /^#battle-([A-Z]{4})$/i.exec(location.hash);
  if (m) {
    const want = m[1].toUpperCase();
    const intro = document.getElementById('intro');
    const ready = () => { if (!intro || intro.hidden) { open(); menu(want); } else setTimeout(ready, 300); };
    ready();
  }
  addEventListener('pagehide', () => { if (net) { try { if (isHost) emit({ t: 'closed' }); else toHost({ t: 'bye' }); } catch (e) {} } });
}
