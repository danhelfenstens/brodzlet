{
  // Announcement shown after the title screen's Start button.
  // Edit the text here. It stops showing automatically after `until` (local time).
  const NOTICE = {
    until: '2026-12-17T08:00:00',
    icon: '🌅',
    title: 'Morning of the Final',
    lines: [
      'A right-before-the-test super cram guide goes live at 8:00 AM.',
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
    const moon = document.createElement('p'); moon.className = 'nmoon'; moon.textContent = NOTICE.icon || '🌙';
    const h = document.createElement('h2'); h.className = 'ntitle'; h.textContent = NOTICE.title;
    card.append(moon, h);
    NOTICE.lines.forEach((t, i) => {
      const p = document.createElement('p');
      p.className = 'nline';
      if (NOTICE.sms && t.includes('689-332-8917')) {
        const at = t.indexOf('689-332-8917');
        const a = document.createElement('a');
        a.href = 'sms:' + NOTICE.sms; a.textContent = '689-332-8917';
        p.append(t.slice(0, at), a, t.slice(at + 12));
      } else p.textContent = t;
      card.append(p);
    });
    let go;
    if (NOTICE.link) {
      go = document.createElement('a');
      go.href = NOTICE.link.href; go.textContent = NOTICE.link.text;
    } else {
      go = document.createElement('button');
      go.textContent = "Let's study";
    }
    go.className = 'start on nbtn';
    const hint = document.createElement('p');
    hint.className = 'nhint'; hint.textContent = NOTICE.link ? 'Click anywhere else for flashcards' : 'Click anywhere to continue';
    card.append(go, hint);
    box.append(card);
    box.onclick = e => { if (!e.target.closest('a')) close(); };   // anywhere continues, except the phone link
    box.hidden = false;
    document.addEventListener('keydown', onKey, true);
    setTimeout(() => go.focus(), 50);
  };
}
