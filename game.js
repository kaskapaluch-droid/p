(function () {
  const stage = document.getElementById('stage');
  const scoreEl = document.getElementById('score');
  const streakEl = document.getElementById('streak');
  const bestEl = document.getElementById('best');
  const heartsEl = document.getElementById('hearts');
  const eqEl = document.getElementById('eq');
  const yearEl = document.getElementById('year');
  const leftBtn = document.getElementById('leftBtn');
  const rightBtn = document.getElementById('rightBtn');
  const jumpBtn = document.getElementById('jumpBtn');
  const startBtn = document.getElementById('startBtn');
  const reshuffleBtn = document.getElementById('reshuffleBtn');
  const muteBtn = document.getElementById('mute');

  yearEl.textContent = new Date().getFullYear();

  const W = stage.clientWidth;
  const H = stage.clientHeight;
  const PLAYER_W = 56, PLAYER_H = 52;
  const GRAV = 0.85, MOVE = 4.8, FRICTION = 0.86, JUMP_VY = -15.2;

  // State
  let running = false, muted = false;
  let lives = 3, score = 0, streak = 0, best = 0;
  let eq = makeEquation();
  let platforms = makePlatforms(W, H);
  let tokens = placeTokens(eq.answer, W, H);
  let px = 30, py = 0, vx = 0, vy = 0, grounded = false;
  let leftHeld = false, rightHeld = false, jumpHeld = false;
  let lastDir = "right";
  let raf = 0;
  let mniamEl = null;

  function rand(min, max) { return Math.floor(Math.random()*(max-min+1))+min; }

  // Audio (bleeps)
  let audioCtx = null;
  function ensureAudio() { if (!audioCtx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) audioCtx = new AC(); } }
  function beep(freq=820, dur=0.09, type='sine') {
    if (muted) return;
    ensureAudio();
    if (!audioCtx) return;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    o.connect(g); g.connect(audioCtx.destination);
    const now = audioCtx.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.25, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.start(now); o.stop(now + dur + 0.02);
  }

  function drawUI() {
    scoreEl.textContent = String(score);
    streakEl.textContent = String(streak);
    bestEl.textContent = String(best);
    heartsEl.innerHTML = "";
    for (let i=0;i<3;i++) {
      const span = document.createElement('span');
      span.textContent = i < lives ? "❤️" : "🤍";
      heartsEl.appendChild(span);
    }
    eqEl.textContent = eq.text;
  }

  function clearStageDynamic() {
    stage.querySelectorAll('.platform, .token, .panda, .toast').forEach(n => n.remove());
  }

  function renderPlatforms() {
    platforms.forEach(p => {
      const el = document.createElement('div');
      el.className = 'platform';
      el.style.left = p.x + 'px';
      el.style.top = p.y + 'px';
      el.style.width = p.w + 'px';
      el.style.height = p.h + 'px';
      stage.appendChild(el);
    });
  }

  function renderTokens() {
    tokens.forEach(t => {
      const el = document.createElement('div');
      el.className = 'token';
      el.style.left = (t.x - 20) + 'px';
      el.style.top = (t.y - 20) + 'px';
      el.dataset.id = String(t.id);
      el.textContent = String(t.value);
      stage.appendChild(el);
    });
  }

  function renderPanda() {
    const el = document.createElement('div');
    el.className = 'panda';
    el.style.left = px + 'px';
    el.style.top = py + 'px';
    el.innerHTML = window.renderPandaSVG();
    stage.appendChild(el);
  }

  function layout() {
    clearStageDynamic();
    renderPlatforms();
    renderTokens();
    renderPanda();
  }

  function start() {
    running = true;
    lives = 3; score = 0; streak = 0;
    eq = makeEquation();
    platforms = makePlatforms(W,H);
    tokens = placeTokens(eq.answer, W,H);
    px = 30; py = 0; vx = 0; vy = 0;
    drawUI(); layout();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function gameOver() {
    running = false;
    best = Math.max(best, score);
    drawUI();
  }

  function loop() {
    // input
    let dir = 0;
    if (leftHeld) dir -= 1;
    if (rightHeld) dir += 1;
    if (dir === 0 && (leftHeld || rightHeld)) dir = lastDir === 'left' ? -1 : 1;

    const ax = dir * MOVE;
    let nvx = dir === 0 ? vx * FRICTION : ax;
    let nvy = vy + GRAV;
    let ngx = px + nvx;
    let ngy = py + nvy;
    let ngrounded = false;

    // bounds
    if (ngx < 0) { ngx = 0; nvx = 0; }
    if (ngx > W - PLAYER_W) { ngx = W - PLAYER_W; nvx = 0; }

    // collisions (feet)
    for (const p of platforms) {
      const wasAbove = py + PLAYER_H <= p.y && ngy + PLAYER_H >= p.y;
      const withinX = (ngx + PLAYER_W > p.x) && (ngx < p.x + p.w);
      if (wasAbove && withinX && vy >= 0) {
        ngy = p.y - PLAYER_H; nvy = 0; ngrounded = true;
      }
    }
    // ground
    if (ngy + PLAYER_H >= H - 6) { ngy = H - 6 - PLAYER_H; nvy = 0; ngrounded = true; }

    // jump
    if (jumpHeld && ngrounded) { nvy = JUMP_VY; ngrounded = false; jumpHeld = false; beep(900, .06, 'triangle'); }

    // commit
    px = ngx; py = ngy; vx = nvx; vy = nvy; grounded = ngrounded;

    // token pickup
    const cx = px + PLAYER_W/2, cy = py + PLAYER_H/2, r = 26;
    let pickedIndex = -1;
    for (let i=0;i<tokens.length;i++) {
      const t = tokens[i];
      const dx = cx - t.x, dy = cy - t.y;
      if (dx*dx + dy*dy < (r + 20)*(r + 20)) { pickedIndex = i; break; }
    }
    if (pickedIndex !== -1) {
      const picked = tokens[pickedIndex];
      if (picked.value === eq.answer) {
        score += 10 + Math.min(streak, 10);
        streak += 1;
        beep(1200, .09, 'sine');
        showMniam(px, py-10);
        // next equation: clear tokens immediately to avoid accidental life loss
        tokens = [];
        setTimeout(() => {
          eq = makeEquation();
          platforms = makePlatforms(W,H);
          tokens = placeTokens(eq.answer, W,H);
        }, 500);
      } else {
        // wrong
        streak = 0;
        beep(220, .12, 'sawtooth');
        lives -= 1;
        tokens.splice(pickedIndex,1);
        if (lives <= 0) setTimeout(gameOver, 300);
      }
      drawUI();
    }

    // draw
    layout();

    if (running) raf = requestAnimationFrame(loop);
  }

  function showMniam(x, y) {
    if (mniamEl) mniamEl.remove();
    mniamEl = document.createElement('div');
    mniamEl.className = 'toast';
    mniamEl.style.left = (x+18) + 'px'; mniamEl.style.top = (y) + 'px';
    mniamEl.textContent = 'mniam!';
    stage.appendChild(mniamEl);
    setTimeout(() => { if (mniamEl) mniamEl.remove(); mniamEl = null; }, 650);
  }

  // Generators
  function makeEquation() {
    const ops = ['+','-','×'];
    const op = ops[rand(0, ops.length-1)];
    let a = rand(0,12), b = rand(0,12);
    if (op === '+') { const result = a+b; return { a, op, result, answer: b, text: `${a} + ? = ${result}` }; }
    if (op === '-') { const result = Math.max(0, a-b); const trueB = a - result; return { a, op, result, answer: trueB, text: `${a} - ? = ${result}` }; }
    a = rand(2,12); b = rand(0,12); const result = a*b; return { a, op: '×', result, answer: b, text: `${a} × ? = ${result}` };
  }

  function makePlatforms(W,H) {
    const base = [
      { x: 0, y: H-40, w: W, h: 20 },
      { x: 60, y: H-130, w: 240, h: 14 },
      { x: 340, y: H-190, w: 200, h: 14 },
      { x: 600, y: H-260, w: 230, h: 14 },
      { x: 700, y: H-120, w: 190, h: 14 },
      // higher tiers
      { x: 80, y: H-320, w: 170, h: 12 },
      { x: 300, y: H-360, w: 160, h: 12 },
      { x: 520, y: H-380, w: 170, h: 12 },
      { x: 720, y: H-340, w: 160, h: 12 },
    ];
    return base.map(p => ({ ...p, y: p.y + rand(-6,6), x: p.x + rand(-10,10) }));
  }

  let tokenId = 1;
  function placeTokens(correct, W, H) {
    const distractors = new Set();
    while (distractors.size < 5) {
      const d = rand(0, 12);
      if (d !== correct) distractors.add(d);
    }
    const values = [correct, ...Array.from(distractors)];
    const spots = [
      { x: 200, y: H-140 },
      { x: 280, y: H-140 },
      { x: 420, y: H-200 },
      { x: 520, y: H-200 },
      { x: 700, y: H-280 },
      { x: 760, y: H-120 },
      { x: 110, y: H-300 },
      { x: 330, y: H-340 },
      { x: 560, y: H-360 },
      { x: 740, y: H-320 },
    ];
    for (let i=spots.length-1;i>0;i--) { const j = Math.floor(Math.random()*(i+1)); [spots[i],spots[j]] = [spots[j],spots[i]]; }
    return values.slice(0, spots.length).map((v,i)=>({ id: tokenId++, x: spots[i].x, y: spots[i].y, value: v }));
  }

  // Controls
  function bindPointer(btn, down, up) {
    btn.addEventListener('pointerdown', e => { btn.setPointerCapture?.(e.pointerId); down(); });
    btn.addEventListener('pointerup', e => { btn.releasePointerCapture?.(e.pointerId); up && up(); });
    btn.addEventListener('pointercancel', () => { up && up(); });
  }
  bindPointer(leftBtn, () => { leftHeld = true; lastDir = 'left'; }, () => leftHeld = false);
  bindPointer(rightBtn, () => { rightHeld = true; lastDir = 'right'; }, () => rightHeld = false);
  bindPointer(jumpBtn, () => { jumpHeld = true; }, () => {});

  // Keyboard
  stage.addEventListener('keydown', e => {
    const c = e.code;
    if (['ArrowLeft','KeyA'].includes(c)) { leftHeld = true; lastDir = 'left'; e.preventDefault(); }
    if (['ArrowRight','KeyD'].includes(c)) { rightHeld = true; lastDir = 'right'; e.preventDefault(); }
    if (['Space','ArrowUp','KeyW'].includes(c)) { jumpHeld = true; e.preventDefault(); }
  });
  stage.addEventListener('keyup', e => {
    const c = e.code;
    if (['ArrowLeft','KeyA'].includes(c)) { leftHeld = false; e.preventDefault(); }
    if (['ArrowRight','KeyD'].includes(c)) { rightHeld = false; e.preventDefault(); }
    if (['Space','ArrowUp','KeyW'].includes(c)) { jumpHeld = false; e.preventDefault(); }
  });

  // Buttons
  startBtn.addEventListener('click', start);
  reshuffleBtn.addEventListener('click', () => { eq = makeEquation(); platforms = makePlatforms(W,H); tokens = placeTokens(eq.answer,W,H); layout(); drawUI(); });
  muteBtn.addEventListener('click', () => { muted = !muted; muteBtn.textContent = muted ? '🔇' : '🔊'; });

  // First render
  drawUI(); layout();
})();
