{
  // Title sequence: "click to start" (browsers allow sound only after a click),
  // then the studio credit (about 3 s) with a low drone, then the Brodzlet title,
  // the subtitle a beat later, then the Start button.
  // With sound muted, the click-to-start screen is skipped.
  const $ = id => document.getElementById(id);
  const intro = $('intro'), gate = $('gate'), credits = $('credits'), title = $('titleScene'),
        sub = $('sub'), start = $('start'), skip = $('skip');
  const sfx = () => window.sfx || { play() {}, drone() {}, unlock() {}, muted: true };
  const timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const clear = () => { while (timers.length) clearTimeout(timers.pop()); };
  let stage = 'gate';

  function showCredits() {
    clear();
    stage = 'credits';
    gate.hidden = true;
    credits.hidden = false;
    skip.textContent = 'Click or press any key to skip';
    sfx().unlock();
    sfx().drone(true);
    later(3000, () => credits.classList.add('out'));
    later(3400, showTitle);
  }
  function showTitle() {
    clear();
    stage = 'title';
    gate.hidden = true;
    credits.hidden = true;
    title.hidden = false;
    sfx().play('slam');
    later(900, () => sub.classList.add('on'));
    later(1700, showStart);
  }
  function showStart() {
    clear();
    stage = 'start';
    sub.classList.add('on');
    start.classList.add('on');
    skip.textContent = 'Press Enter or click Start';
    start.focus();
  }
  function begin() {
    clear();
    stage = 'done';
    sfx().play('start');
    sfx().drone(false);
    intro.classList.add('gone');
    intro.setAttribute('aria-hidden', 'true');
    setTimeout(() => { intro.hidden = true; }, 500);
    if (window.showNotice) window.showNotice();
  }
  function advance() {
    if (stage === 'gate') showCredits();
    else if (stage === 'credits') showTitle();
    else if (stage === 'title') showStart();
  }

  if (sfx().muted) showCredits(); else skip.textContent = '';

  start.addEventListener('click', e => { e.stopPropagation(); begin(); });
  // Start on press-down (not release) so the drone kicks in instantly.
  let gateAt = 0;
  intro.addEventListener('pointerdown', e => {
    if (stage !== 'gate' || e.target.closest('.mute')) return;
    gateAt = Date.now();
    showCredits();
  });
  intro.addEventListener('click', e => {
    if (e.target.closest('.mute')) return;
    if (Date.now() - gateAt < 600) return;   // the release of the press that started it
    if (stage === 'start') begin(); else advance();
  });
  document.addEventListener('keydown', e => {
    if (stage === 'done') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (stage === 'start' && (e.key === 'Enter' || e.key === ' ')) begin();
    else advance();
  }, true);
}
