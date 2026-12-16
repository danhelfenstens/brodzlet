{
  // Dr. Brod: stands in the corner and heckles.
  // Click him: "Pipe down!"  Sit still for 20 s: "Hurry up, turtle boy!" (once per pause)
  // Other parts of the site can call window.brodSay(text, 'bob' | 'jump').
  const brod = document.getElementById('brod');
  const bubble = document.getElementById('bubble');
  const btn = document.getElementById('brodBtn');
  const intro = document.getElementById('intro');
  let hideT = null, idleT = null;

  function say(text, move) {
    clearTimeout(hideT);
    brod.classList.remove('jump', 'bob');
    void brod.offsetWidth;            // restart the animation
    bubble.textContent = text;
    bubble.hidden = false;
    bubble.style.animation = 'none'; void bubble.offsetWidth; bubble.style.animation = '';
    brod.classList.add(move || 'jump');
    if (window.sfx) setTimeout(() => window.sfx.play('brod'), move === 'bob' ? 280 : 0);
    hideT = setTimeout(() => { bubble.hidden = true; brod.classList.remove('jump', 'bob'); }, 2600);
  }
  window.brodSay = say;

  btn.addEventListener('click', () => { say('Pipe down!', 'jump'); resetIdle(); });

  const IDLE_MS = 20000;
  function resetIdle() {
    clearTimeout(idleT);
    idleT = setTimeout(() => {
      if (intro && !intro.hidden) { resetIdle(); return; }   // not during the title screen
      if (document.hidden) { resetIdle(); return; }           // not while the tab is in the background
      if (document.body.classList.contains('battling')) return; // not during a battle
      say('Hurry up, turtle boy!', 'bob');
      // No new timer here: he waits until you do something before he can nag again.
    }, IDLE_MS);
  }
  for (const ev of ['keydown', 'pointerdown', 'touchstart']) document.addEventListener(ev, resetIdle, { passive: true });
  resetIdle();
}
