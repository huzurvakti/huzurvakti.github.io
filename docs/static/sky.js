// The app's living sky on the web (Dec 2026). Colours come from the app's own
// tables (kod/lib/core/sky.dart): the sky is a function of the sun's elevation
// alone, a morning table while it climbs and an evening table while it sinks.
// Sun position: the usual low-precision solar formulas (good to a fraction of
// a degree, plenty for colour). Draws behind the hero; pauses when the tab is
// hidden and paints a single still frame under prefers-reduced-motion.
(function () {
  var cv = document.getElementById('sky');
  if (!cv || !cv.getContext) return;
  var cx = cv.getContext('2d');
  var LAT = +cv.getAttribute('data-lat'), LON = +cv.getAttribute('data-lon');
  function hx(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function K(e, t, m, h, s) { return { e: e, c: [hx(t), hx(m), hx(h)], s: s }; }
  var MOR = [K(-18, '#05081A', '#0C1436', '#1C2650', 1), K(-12, '#070D26', '#111C44', '#233366', .85), K(-6, '#0F1E48', '#2A3F7A', '#6A6F9A', .45),
    K(-2, '#1A3366', '#4A6AA6', '#E2A46A', .1), K(2, '#2A5090', '#6F93C8', '#F2C083', 0), K(10, '#2B6AB8', '#6AA3DD', '#CFE2F3', 0), K(35, '#1D5DB0', '#4E95DA', '#B9D6EF', 0)];
  var EVE = [K(-18, '#05081A', '#0C1436', '#1C2650', 1), K(-10, '#080F2A', '#1A2250', '#3A3560', .7), K(-5, '#0D1A3E', '#3A3466', '#8E4E4E', .3),
    K(-1, '#14264E', '#5A4A7E', '#D97B4A', .05), K(3, '#24427E', '#6D5E92', '#EFA560', 0), K(10, '#2460AE', '#6B97CF', '#E9D3B0', 0), K(35, '#1D5DB0', '#4E95DA', '#B9D6EF', 0)];
  function L(a, b, t) { return a.map(function (v, i) { return v + (b[i] - v) * t; }); }
  function rgb(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : a) + ')'; }
  function skyFor(e, desc) {
    var T = desc ? EVE : MOR;
    if (e <= T[0].e) return T[0];
    if (e >= T[T.length - 1].e) return T[T.length - 1];
    for (var i = 1; i < T.length; i++) if (e <= T[i].e) {
      var a = T[i - 1], b = T[i], t = (e - a.e) / (b.e - a.e);
      return { c: a.c.map(function (x, k) { return L(x, b.c[k], t); }), s: a.s + (b.s - a.s) * t };
    }
  }
  function sun(d) {
    var n = d / 864e5 + 2440587.5 - 2451545, R = Math.PI / 180;
    var Lm = (280.46 + .9856474 * n) % 360, g = (357.528 + .9856003 * n) * R;
    var lam = (Lm + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * R, eps = (23.439 - 4e-7 * n) * R;
    var ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    var gmst = (18.697374558 + 24.06570982441908 * n) % 24, ha = (gmst * 15 + LON) * R - ra, la = LAT * R;
    var el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
    return { el: el / R, desc: Math.sin(ha) > 0 };
  }
  function moon(d) {
    var P = 29.530589, p = ((d / 864e5 - Date.UTC(2000, 0, 6, 18, 14) / 864e5) % P + P) % P;
    return { k: (1 - Math.cos(2 * Math.PI * p / P)) / 2, waxing: p < P / 2 };
  }
  var W, H, stars = [], t0 = performance.now(), still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function resize() {
    var r = cv.getBoundingClientRect(), dp = 1;  // a soft sky needs no more than one pixel per CSS pixel
    W = r.width; H = r.height; cv.width = W * dp; cv.height = H * dp; cx.setTransform(dp, 0, 0, dp, 0, 0);
    var s = 7; function R() { return (s = (s * 16807) % 2147483647) / 2147483647; }
    stars = []; for (var i = 0; i < Math.round(W * H / 2600); i++) stars.push([R() * W, R() * H * .78, R() * 1.3 + .3, R() * 6.28]);
  }
  function ridge(y0, amp, seed, col) {
    cx.beginPath(); cx.moveTo(0, H);
    for (var x = 0; x <= W; x += 6) cx.lineTo(x, y0 + amp * (Math.sin(x / 170 + seed) * .55 + Math.sin(x / 61 + seed * 2.3) * .25 + Math.sin(x / 23 + seed * 4.1) * .08));
    cx.lineTo(W, H); cx.closePath(); cx.fillStyle = col; cx.fill();
  }
  var at = null, key = '', bgA = document.createElement('canvas'), bgB = document.createElement('canvas'), cloud = document.createElement('canvas'), k = null, lit = null;
  // The still parts (sky gradient, sun, moon / ridges, shade) are painted once
  // a minute into two offscreen layers; a frame only redraws stars and clouds.
  function layers(d) {
    var dp = cv.width / W, s = sun(d);
    k = skyFor(s.el, s.desc); lit = L(k.c[1], [255, 255, 255], .25);
    cloud.width = 220; cloud.height = 70;
    var cc = cloud.getContext('2d'), cg = cc.createRadialGradient(110, 35, 0, 110, 35, 110);
    cg.addColorStop(0, rgb(lit, .16)); cg.addColorStop(1, rgb(lit, 0));
    cc.setTransform(1, 0, 0, 70 / 220, 0, 0); cc.fillStyle = cg; cc.fillRect(0, 0, 220, 220);
    [bgA, bgB].forEach(function (c) { c.width = cv.width; c.height = cv.height; c.getContext('2d').setTransform(dp, 0, 0, dp, 0, 0); });
    var a = bgA.getContext('2d'), hz = H * .76, g = a.createLinearGradient(0, 0, 0, hz + 30);
    g.addColorStop(0, rgb(k.c[0])); g.addColorStop(.6, rgb(k.c[1])); g.addColorStop(1, rgb(k.c[2]));
    a.fillStyle = g; a.fillRect(0, 0, W, H);
    var side = Math.min(1, Math.max(0, (15 - s.el) / 25)), wide = W < 700 ? .62 : .78;
    var sx = W * (s.desc ? wide + (.94 - wide) * side : wide - (wide - .5) * side), sy = hz - (H * .55) * Math.max(-.2, s.el / 45);
    if (s.el > -6) {
      var low = s.el < 8, rr = low ? 190 : 150, gr = a.createRadialGradient(sx, sy, 0, sx, sy, rr);
      gr.addColorStop(0, low ? 'rgba(255,241,200,1)' : 'rgba(255,255,255,1)'); gr.addColorStop(.12, low ? 'rgba(255,211,138,.95)' : 'rgba(255,246,220,.95)');
      gr.addColorStop(.4, low ? 'rgba(255,174,92,.42)' : 'rgba(255,242,196,.42)'); gr.addColorStop(1, 'rgba(255,138,74,0)');
      a.fillStyle = gr; a.beginPath(); a.arc(sx, sy, rr, 0, 7); a.fill();
      a.fillStyle = low ? '#FFF0C6' : '#FFFDF5'; a.beginPath(); a.arc(sx, sy, 24, 0, 7); a.fill();
    }
    var m = moon(d);
    if (s.el < -4 && m.k > .08) {
      var mx = W * (W < 700 ? .84 : .8), my = H * .16, r = 24, mg = a.createRadialGradient(mx, my, 0, mx, my, 110);
      mg.addColorStop(0, 'rgba(223,230,255,.35)'); mg.addColorStop(1, 'rgba(223,230,255,0)');
      a.fillStyle = mg; a.beginPath(); a.arc(mx, my, 110, 0, 7); a.fill();
      a.fillStyle = 'rgba(26,35,72,.55)'; a.beginPath(); a.arc(mx, my, r, 0, 7); a.fill();
      a.save(); a.translate(mx, my); if (!m.waxing) a.scale(-1, 1);
      var xx = r * (1 - 2 * m.k);
      a.beginPath(); a.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
      a.ellipse(0, 0, Math.max(.01, Math.abs(xx)), r, 0, Math.PI / 2, -Math.PI / 2, xx >= 0);
      a.closePath(); a.fillStyle = '#F4F1E6'; a.fill(); a.restore();
    }
    var b = bgB.getContext('2d'), base = [11, 16, 32], save = cx; cx = b;
    [[.72, 30, 1.2, .40], [.78, 38, 2.7, .55], [.85, 44, 4.4, .70], [.92, 36, 6.1, .84]].forEach(function (q) { ridge(H * q[0], q[1], q[2], rgb(L(k.c[2], base, q[3]))); });
    var sh = b.createLinearGradient(0, H * .86, 0, H); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(5,8,20,.55)');
    b.fillStyle = sh; b.fillRect(0, H * .86, W, H * .14); cx = save;
  }
  function draw(now) {
    var d = at || new Date(), kk = Math.floor(d / 6e4) + ':' + W + 'x' + H, tw = (now - t0) / 1000;
    if (kk !== key) { key = kk; layers(d); }
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(bgA, 0, 0); cx.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
    if (k.s > .02) {
      cx.fillStyle = '#E6ECFF';
      stars.forEach(function (p) {
        cx.globalAlpha = k.s * (.55 + .45 * Math.sin(tw * 1.3 + p[3])) * (1 - p[1] / (H * .8)) * .95;
        cx.fillRect(p[0], p[1], p[2] * 1.6, p[2] * 1.6);
      });
      cx.globalAlpha = 1;
    }
    for (var i = 0; i < 4; i++) {
      var x = ((tw * 6 * (i + 1) + i * W / 3.2) % (W + 500)) - 250, y = H * (.16 + .08 * i);
      cx.drawImage(cloud, x - 220, y - 70, 440, 140);
    }
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(bgB, 0, 0); cx.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
  }
  var raf = 0, last = 0, live = false;
  // About 20 frames a second is plenty for twinkling stars and drifting clouds;
  // the motion starts only after the page has loaded (one still frame before).
  function loop(t) { if (t - last > 48) { last = t; draw(t); } raf = still ? 0 : requestAnimationFrame(loop); }
  function start() { if (!raf) raf = requestAnimationFrame(loop); }
  window.addEventListener('load', function () { setTimeout(function () { (window.requestIdleCallback || setTimeout)(begin); }, 4000); });
  window.addEventListener('resize', function () { if (!ready) return; resize(); draw(performance.now()); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (ready) start();
  });
  // The sky is decoration: it is painted only after the page has loaded and
  // settled (the hero shows a CSS gradient until then), so it never delays
  // the times themselves.
  var ready = false;
  function begin() { if (ready) return; ready = true; resize(); draw(performance.now()); cv.style.opacity = 1; live = true; start(); }
  // city.js moves the clock (and, for screenshots, ?t=HH:MM); null = real time.
  window.HuzurSky = { at: function (d) { at = d; if (ready && still) draw(performance.now()); } };
})();
