{
  const SETS = window.BRODZLET_SETS || [];
  const set = SETS[0];
  const $ = id => document.getElementById(id);
  const KEY = 'brodzlet:v1';
  const STARS = 'brodzlet:stars';
  let stars = new Set();
  try { stars = new Set(JSON.parse(localStorage.getItem(STARS)) || []); } catch (e) { stars = new Set(); }
  const saveStars = () => { try { localStorage.setItem(STARS, JSON.stringify([...stars])); } catch (e) {} };
  const isWhere = c => /^where\b/i.test(c.q);
  const say = (t, m) => { if (window.brodSay) window.brodSay(t, m); };
  const sfx = n => { if (window.sfx) window.sfx.play(n); };

  // Decks: starred, the whole set, then one per category in guide order.
  const cats = [];
  for (const c of set.cards) if (!cats.includes(c.cat)) cats.push(c.cat);
  const decks = [{ key: 'starred', name: '★ Starred', get cards() { return set.cards.filter(c => stars.has(c.id)); } },
    { key: 'all', name: 'All cards', cards: set.cards }]
    .concat(cats.map(cat => ({ key: cat, name: cat, cards: set.cards.filter(c => c.cat === cat) })));

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { saved = {}; }
  const st = {
    deck: decks.some(d => d.key === saved.deck) ? saved.deck : 'all',
    shuffle: !!saved.shuffle,
    hideWhere: !!saved.hideWhere,
    mc: !!saved.mc,
    order: [], pos: 0, flipped: false,
    answers: {},          // card id -> { opts: [...], pick: index or null }
    right: 0, done: 0, streak: 0
  };
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify({ deck: st.deck, shuffle: st.shuffle, hideWhere: st.hideWhere, mc: st.mc, pos: st.shuffle ? 0 : st.pos })); } catch (e) {}
  };

  $('setTitle').textContent = set.title;
  const sel = $('deck');
  for (const d of decks) {
    const o = document.createElement('option');
    o.value = d.key;
    sel.appendChild(o);
  }
  const labelDecks = () => decks.forEach((d, i) => { sel.options[i].textContent = `${d.name} (${d.cards.length})`; });
  labelDecks();

  const shuffled = a => {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
  };

  function build(keepPos) {
    const deck = decks.find(d => d.key === st.deck);
    // Multiple choice skips cards with no options (Q51, your representative).
    const list = deck.cards.filter(c => !(st.hideWhere && isWhere(c)) && !(st.mc && !c.mc));
    st.order = st.shuffle ? shuffled(list) : list;
    st.pos = keepPos ? Math.min(keepPos, Math.max(st.order.length - 1, 0)) : 0;
    st.flipped = false;
    st.answers = {}; st.right = 0; st.done = 0; st.streak = 0;
    render();
  }

  const sizeClass = t => t.length > 320 ? 'xlong' : t.length > 150 ? 'long' : '';
  const meta = (el, label, c) => {
    el.textContent = '';
    const b = document.createElement('b');
    b.textContent = label;
    el.append(b, `Guide Q${c.n} · ${c.cat}`);
  };

  // Options for a card, in a random order that stays put while you're on the card.
  const entry = c => {
    if (!st.answers[c.id]) {
      const opts = shuffled([{ t: c.mc.r, ok: true }].concat(c.mc.w.map(t => ({ t, ok: false }))));
      st.answers[c.id] = { opts, pick: null };
    }
    return st.answers[c.id];
  };

  function renderMc(c) {
    meta($('metaM'), 'Multiple choice', c);
    const q = $('mcQ');
    q.textContent = c.q; q.className = 'text q ' + sizeClass(c.q);
    const e = entry(c);
    const box = $('opts');
    box.textContent = '';
    e.opts.forEach((o, i) => {
      const b = document.createElement('button');
      b.className = 'opt';
      b.dataset.sfx = 'own';
      const k = document.createElement('span');
      k.className = 'k'; k.textContent = 'ABCD'[i];
      const t = document.createElement('span');
      t.textContent = o.t;
      b.append(k, t);
      if (e.pick !== null) {
        b.disabled = true;
        if (o.ok) b.classList.add('right');
        else if (i === e.pick) b.classList.add('wrong');
      }
      b.addEventListener('click', () => answer(i));
      box.appendChild(b);
    });
    const fb = $('fb');
    fb.hidden = e.pick === null;
    if (e.pick !== null) {
      const ok = e.opts[e.pick].ok;
      const v = $('verdict');
      v.textContent = ok ? '✓ Correct!' : '✗ Not quite.';
      v.className = 'verdict ' + (ok ? 'yes' : 'no');
      $('full').textContent = c.a;
      $('mcNote').hidden = !c.note;
      $('mcNote').textContent = c.note || '';
    }
    $('score').textContent = st.done ? `Score: ${st.right} / ${st.done}` + (st.streak >= 3 ? ` · 🔥 ${st.streak} in a row` : '') : '';
  }

  function answer(i) {
    if (!st.order.length) return;
    const c = st.order[st.pos];
    const e = entry(c);
    if (e.pick !== null || i >= e.opts.length) return;
    e.pick = i;
    st.done++;
    if (e.opts[i].ok) {
      st.right++; st.streak++;
      if (st.streak % 5 === 0) { sfx('streak'); say('All seriousness aside… not bad.', 'jump'); }
      else sfx('right');
    } else {
      st.streak = 0;
      sfx('wrong');
      say('You dirty rat!', 'bob');
    }
    render();
  }

  function render() {
    sel.value = st.deck;
    $('shuffle').setAttribute('aria-pressed', st.shuffle);
    $('hideWhere').setAttribute('aria-pressed', st.hideWhere);
    $('mcMode').setAttribute('aria-pressed', st.mc);
    $('keysCards').hidden = st.mc;
    $('keysMc').hidden = !st.mc;
    const n = st.order.length;
    const card = $('card'), mc = $('mc');
    $('empty').hidden = n > 0;
    $('empty').textContent = st.deck === 'starred' ? 'No starred cards yet. Tap ☆ on any card to add it here.' : 'No cards in this deck with these settings.';
    card.hidden = n === 0 || st.mc;
    mc.hidden = n === 0 || !st.mc;
    $('star').hidden = n === 0;
    $('total').textContent = n;
    $('pos').textContent = n ? st.pos + 1 : 0;
    $('fill').style.width = n ? ((st.pos + 1) / n * 100) + '%' : '0';
    $('prev').disabled = st.pos <= 0;
    $('next').disabled = st.pos >= n - 1;
    card.classList.toggle('flipped', st.flipped);
    if (!n) { save(); return; }
    const c = st.order[st.pos];
    const on = stars.has(c.id);
    const sb = $('star');
    sb.textContent = on ? '★' : '☆';
    sb.setAttribute('aria-pressed', on);
    sb.setAttribute('aria-label', on ? 'Unstar this card' : 'Star this card');
    if (st.mc) { renderMc(c); save(); return; }
    meta($('metaF'), 'Question', c);
    meta($('metaB'), 'Answer', c);
    const q = $('qText'), a = $('aText');
    q.textContent = c.q; q.className = 'text q ' + sizeClass(c.q);
    a.textContent = c.a; a.className = 'text a ' + sizeClass(c.a);
    const note = $('note');
    note.hidden = !c.note;
    note.textContent = c.note || '';
    card.setAttribute('aria-label', st.flipped ? 'Answer: ' + c.a : 'Question: ' + c.q);
    save();
  }

  const flip = () => { if (!st.order.length || st.mc) return; sfx('flip'); st.flipped = !st.flipped; render(); };
  const go = d => {
    const p = st.pos + d;
    if (p < 0 || p >= st.order.length) return;
    st.pos = p; st.flipped = false; render();
  };
  const toggleStar = () => {
    if (!st.order.length) return;
    const id = st.order[st.pos].id;
    if (stars.has(id)) { stars.delete(id); sfx('click'); } else { stars.add(id); sfx('star'); }
    saveStars(); labelDecks(); render();
  };
  const toggleMc = () => { st.mc = !st.mc; build(0); };

  $('star').addEventListener('click', toggleStar);
  $('card').addEventListener('click', flip);
  $('prev').addEventListener('click', () => go(-1));
  $('next').addEventListener('click', () => go(1));
  sel.addEventListener('change', () => { st.deck = sel.value; build(0); });
  $('mcMode').addEventListener('click', toggleMc);
  $('shuffle').addEventListener('click', () => { st.shuffle = !st.shuffle; build(0); });
  $('hideWhere').addEventListener('click', () => { st.hideWhere = !st.hideWhere; build(0); });
  $('restart').addEventListener('click', () => build(0));

  document.addEventListener('keydown', e => {
    if (document.body.classList.contains('battling')) return;
    if (!document.getElementById('notice').hidden) return;
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (e.key === 'ArrowRight') { go(1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { go(-1); e.preventDefault(); }
    else if (st.mc && /^[1-4]$/.test(e.key)) answer(+e.key - 1);
    else if (st.mc && e.key === 'Enter' && e.target.tagName !== 'BUTTON') {
      const c = st.order[st.pos];
      if (c && st.answers[c.id] && st.answers[c.id].pick !== null) go(1);
      e.preventDefault();
    }
    else if (!st.mc && (e.key === ' ' || e.key === 'Enter') && e.target.tagName !== 'BUTTON') { flip(); e.preventDefault(); }
    else if (k === 's') { st.shuffle = !st.shuffle; build(0); }
    else if (k === 't') toggleStar();
    else if (k === 'm') toggleMc();
  });

  // Swipe left/right on phones.
  let x0 = null, y0 = null;
  const stage = document.querySelector('.stage');
  stage.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
    x0 = null;
  });

  build(st.shuffle ? 0 : (saved.pos || 0));
}
