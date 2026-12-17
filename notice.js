{
  // Announcement shown after the title screen's Start button.
  // Edit the text here. It stops showing automatically after `until` (local time).
  const NOTICE = {
    until: '2026-12-17T08:00:00',
    title: 'Night Before the Final',
    lines: [
      'A right-before-the-test guide goes live at 8:00 AM.',
      'Last-minute requests? Text 689-332-8917.'
    ],
    sms: '6893328917'
  };

  const box = document.getElementById('notice');
  const live = () => Date.now() < new Date(NOTICE.until).getTime();

  function close() {
    box.classList.add('gone');
    setTimeout(() => { box.hidden = true; box.classList.remove('gone'); }, 350);
    document.removeEventListener('keydown', onKey, true);
  }
  function onKey(e) {
    if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  }

  window.showNotice = () => {
    if (!box || !live()) return;
    box.textContent = '';
    const card = document.createElement('div');
    card.className = 'ncard';
    const moon = document.createElement('p'); moon.className = 'nmoon'; moon.textContent = '🌙';
    const h = document.createElement('h2'); h.className = 'ntitle'; h.textContent = NOTICE.title;
    card.append(moon, h);
    NOTICE.lines.forEach((t, i) => {
      const p = document.createElement('p');
      p.className = 'nline';
      if (i === NOTICE.lines.length - 1 && NOTICE.sms) {
        const at = t.indexOf('689-332-8917');
        const a = document.createElement('a');
        a.href = 'sms:' + NOTICE.sms; a.textContent = '689-332-8917';
        p.append(t.slice(0, at), a, t.slice(at + 12));
      } else p.textContent = t;
      card.append(p);
    });
    const go = document.createElement('button');
    go.className = 'start on nbtn'; go.textContent = "Let's study";
    const hint = document.createElement('p');
    hint.className = 'nhint'; hint.textContent = 'Click anywhere to continue';
    card.append(go, hint);
    box.append(card);
    box.onclick = e => { if (!e.target.closest('a')) close(); };   // anywhere continues, except the phone link
    box.hidden = false;
    document.addEventListener('keydown', onKey, true);
    setTimeout(() => go.focus(), 50);
  };
}
