// FJORD POST — browser boot: canvas painter for the draw list, keyboard /
// mouse / touch input, synthesized engine + wind audio, menu flow and
// localStorage progress. No libraries, no network requests.
(function () {
  'use strict';
  var FP = window.FP;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = 1280, H = 720;
  canvas.width = W; canvas.height = H;

  function paint(dl) {
    dl.cmds.forEach(function (c) {
      ctx.globalAlpha = c.a == null ? 1 : c.a;
      if (c.t === 'grad') {
        var g = ctx.createLinearGradient(0, c.y, 0, c.y + c.h);
        c.stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
        ctx.fillStyle = g; ctx.fillRect(c.x, c.y, c.w, c.h);
      } else if (c.t === 'poly') {
        ctx.fillStyle = c.c; ctx.beginPath();
        c.pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
        ctx.closePath(); ctx.fill();
      } else if (c.t === 'line') {
        ctx.strokeStyle = c.c; ctx.lineWidth = c.w; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(c.x1, c.y1); ctx.lineTo(c.x2, c.y2); ctx.stroke();
      } else if (c.t === 'circle') {
        ctx.fillStyle = c.c; ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(0.6, c.r), 0, Math.PI * 2); ctx.fill();
      } else if (c.t === 'rect') {
        ctx.fillStyle = c.c; ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(c.x, c.y, c.w, c.h, c.r || 0); else ctx.rect(c.x, c.y, c.w, c.h);
        ctx.fill();
      } else if (c.t === 'text') {
        ctx.fillStyle = c.c;
        ctx.font = (c.weight || 700) + ' ' + c.size + 'px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = c.align || 'left'; ctx.textBaseline = 'alphabetic';
        ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
        ctx.fillText(c.s, c.x, c.y);
        ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      }
    });
    ctx.globalAlpha = 1;
  }

  // ---- progress -----------------------------------------------------------
  var store = { unlocked: 0, bests: {} };
  try { store = JSON.parse(localStorage.getItem('fjord-post') || JSON.stringify(store)); } catch (e) { /* private mode */ }
  function save() { try { localStorage.setItem('fjord-post', JSON.stringify(store)); } catch (e) { /* ignore */ } }

  // ---- audio: engine hum + wind + chimes, all synthesized -----------------
  var audio = null, muted = false;
  function ensureAudio() {
    if (audio || muted) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      var ac = new AC();
      var osc = ac.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 82;
      var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      var gain = ac.createGain(); gain.gain.value = 0.0;
      osc.connect(lp); lp.connect(gain); gain.connect(ac.destination); osc.start();
      audio = { ac: ac, osc: osc, gain: gain };
    } catch (e) { audio = null; }
  }
  function chime(freq) {
    if (!audio || muted) return;
    var ac = audio.ac, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.16, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.5);
    o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.55);
  }

  // ---- input --------------------------------------------------------------
  var keys = {}, drag = null, touch = { bank: 0, pitch: 0, boost: false, brake: false, drop: false };
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true; ensureAudio();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    handleKey(e.code);
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  canvas.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY }; ensureAudio(); });
  window.addEventListener('pointermove', function (e) { if (drag) { drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y; } });
  window.addEventListener('pointerup', function () { drag = null; });
  document.querySelectorAll('[data-touch]').forEach(function (btn) {
    var name = btn.getAttribute('data-touch');
    function on(e) { e.preventDefault(); ensureAudio(); touch[name] = true; if (name === 'camera') cycleView(); }
    function off(e) { e.preventDefault(); touch[name] = false; }
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointerleave', off);
  });

  var mode = 'title'; // title | flying | paused | debrief
  var st = FP.newSortie(4); // aurora backdrop behind the title
  st.plane.z = 2400; st.plane.y = 170; st.plane.speed = 70; st.objIndex = 2;
  var lastScore = 0;

  function startSortie(i) {
    st = FP.newSortie(i); mode = 'flying'; lastScore = 0;
    document.body.classList.add('flying');
  }
  function cycleView() { if (st) st.view = st.view === 'cockpit' ? 'chase' : 'cockpit'; }
  function handleKey(code) {
    if (mode === 'title') {
      var n = parseInt(code.replace('Digit', ''), 10);
      if (n >= 1 && n <= 5 && n - 1 <= store.unlocked) startSortie(n - 1);
      if (code === 'Enter') startSortie(Math.min(store.unlocked, 4));
    } else if (mode === 'flying') {
      if (code === 'KeyC') cycleView();
      if (code === 'KeyP' || code === 'Escape') mode = 'paused';
      if (code === 'KeyM') { muted = !muted; if (audio) audio.gain.gain.value = 0; }
    } else if (mode === 'paused') {
      if (code === 'KeyP' || code === 'Enter') mode = 'flying';
      if (code === 'Escape') { mode = 'title'; document.body.classList.remove('flying'); }
    } else if (mode === 'debrief') {
      if (code === 'Enter') startSortie(Math.min(st.missionIndex + (st.finished ? 1 : 0), 4));
      if (code === 'Escape') { mode = 'title'; document.body.classList.remove('flying'); }
    }
  }

  function readInput() {
    var bank = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    var pitch = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
    if (drag && drag.dx != null) {
      bank += FP.clamp(drag.dx / 90, -1, 1);
      pitch += FP.clamp(-drag.dy / 90, -1, 1);
    }
    return {
      bank: FP.clamp(bank, -1, 1), pitch: FP.clamp(pitch, -1, 1),
      boost: !!(keys.ShiftLeft || keys.ShiftRight || touch.boost),
      brake: !!(keys.Space || touch.brake),
      drop: !!(keys.KeyF || touch.drop)
    };
  }

  var last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'title') {
      st.time += dt; st.plane.z += st.plane.speed * dt * 0.6;
      st.plane.roll = Math.sin(st.time * 0.4) * 0.3;
      if (st.plane.z > 5600) st.plane.z = 1600;
      FP.updateCamera(st, dt);
      var dl = FP.renderScene(st, W, H);
      FP.drawTitle(dl, st, W, H, store.unlocked, store.bests);
      paint(dl);
      return;
    }
    if (mode === 'flying') {
      FP.step(st, dt, readInput());
      if (st.score > lastScore) { chime(880); lastScore = st.score; }
      if (audio && !muted) {
        audio.osc.frequency.value = 62 + st.plane.speed * 0.85;
        audio.gain.gain.value = 0.035;
      }
      if (st.over) {
        mode = 'debrief';
        if (st.finished) store.unlocked = Math.max(store.unlocked, Math.min(4, st.missionIndex + 1));
        if (!store.bests[st.missionIndex] || st.score > store.bests[st.missionIndex]) store.bests[st.missionIndex] = st.score;
        save();
        if (audio) audio.gain.gain.value = 0;
      }
    }
    var dl2 = FP.frame(st, W, H);
    if (mode === 'paused') {
      dl2.rect(0, 0, W, H, '#04101e', 0.5);
      dl2.text('PAUSED', W / 2, H * 0.44, 54, '#f4fbff', 'center', 800);
      dl2.text('P resume · Esc menu', W / 2, H * 0.44 + 44, 20, '#a9c8d8', 'center', 600);
    }
    if (mode === 'debrief') FP.drawDebrief(dl2, st, W, H);
    paint(dl2);
  }
  requestAnimationFrame(frame);
})();
