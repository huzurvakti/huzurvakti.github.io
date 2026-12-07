// City page (Dec 2026 design): brings the page to the visitor's moment in the
// city's own time zone - today's six times, the current and next prayer, the
// countdown ring, the day strip, the month table - and sets the page's colours
// to the prayer time it is now in that city (data-v on <html>). The page is
// built once a month; every time it shows is already in it (the app's own
// calculation), this only picks the day and the moment.
(function () {
  var el = document.getElementById('pt');
  if (!el) return;
  var d = JSON.parse(el.textContent);
  var zero = d.zero || 48;
  function loc(s) {
    if (zero === 48) return String(s);
    return String(s).replace(/[0-9]/g, function (c) { return String.fromCharCode(zero + c.charCodeAt(0) - 48); });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function cityNow() {
    var o = {};
    new Intl.DateTimeFormat('en-GB', {
      timeZone: d.tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date()).forEach(function (p) { o[p.type] = p.value; });
    return { y: +o.year, m: +o.month, d: +o.day, s: (+o.hour % 24) * 3600 + (+o.minute) * 60 + (+o.second) };
  }
  var f = d.from.split('-'), origin = Date.UTC(+f[0], +f[1] - 1, +f[2]);
  function indexOf(y, m, day) { return Math.round((Date.UTC(y, m - 1, day) - origin) / 86400000); }
  function dayTimes(i) {
    var raw = d.days.substr(i * 24, 24);
    if (raw.length < 24) return null;
    var out = [];
    for (var k = 0; k < 6; k++) out.push(raw.substr(k * 4, 2) + ':' + raw.substr(k * 4 + 2, 2));
    return out;
  }
  function secs(t) { return (+t.substr(0, 2)) * 3600 + (+t.substr(3, 2)) * 60; }
  // ?t=HH:MM shows the page at that moment of the city's day (for checking the design).
  var fixed = /[?&]t=(\d\d):(\d\d)/.exec(location.search);
  var PH = ['imsak', 'sabah', 'ogle', 'ikindi', 'aksam', 'gece'];
  var cards = document.querySelectorAll('.today li'), names = [];
  cards.forEach(function (li) { names.push(li.querySelector('.name').textContent); });
  var $ = function (id) { return document.getElementById(id); };
  var shownDay = null;

  function render() {
    var now = cityNow();
    if (fixed) now.s = (+fixed[1]) * 3600 + (+fixed[2]) * 60;
    var i = indexOf(now.y, now.m, now.d), today = dayTimes(i);
    if (!today) return;
    var key = now.y + '-' + now.m + '-' + now.d;
    if (key !== shownDay) {
      shownDay = key;
      cards.forEach(function (li, k) { li.querySelector('.time').textContent = loc(today[k]); });
      var dl = document.querySelector('.dateline');
      if (dl) try {
        dl.textContent = new Intl.DateTimeFormat(d.locale, { timeZone: d.tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
      } catch (e) { /* keep the printed date */ }
      renderMonth(now);
      var len = secs(today[4]) - secs(today[1]);
      if ($('daylen') && len > 0) $('daylen').textContent = loc(Math.floor(len / 3600) + ':' + pad(Math.floor(len % 3600 / 60)));
      strip(today);
    }
    var cur = -1;
    for (var k = 0; k < 6; k++) if (now.s >= secs(today[k])) cur = k;
    var next = cur + 1, start, end, label;
    if (cur < 0) { var y = dayTimes(i - 1); start = y ? secs(y[5]) - 86400 : 0; end = secs(today[0]); label = names[0]; next = 0; }
    else if (cur === 5) { var tm = dayTimes(i + 1); start = secs(today[5]); end = tm ? secs(tm[0]) + 86400 : start + 1; label = names[0]; next = -1; }
    else { start = secs(today[cur]); end = secs(today[next]); label = names[next]; }
    document.documentElement.setAttribute('data-v', cur < 0 || cur === 5 ? 'gece' : PH[cur]);
    cards.forEach(function (li, k) { li.classList.toggle('cur', k === cur); li.classList.toggle('next', k === next); });
    var left = Math.max(0, end - now.s), mins = Math.ceil(left / 60);
    if ($('cd')) $('cd').textContent = loc(mins >= 60 ? Math.floor(mins / 60) + ':' + pad(mins % 60) : String(mins));
    if ($('arc')) $('arc').style.strokeDashoffset = (364.4 * (1 - Math.min(1, Math.max(0, (now.s - start) / (end - start))))).toFixed(1);
    if ($('nextname')) $('nextname').textContent = label;
    if ($('nextat')) $('nextat').textContent = loc(next >= 0 ? today[next] : (dayTimes(i + 1) || today)[0]);
    if ($('nowdot')) $('nowdot').style.left = (now.s / 864).toFixed(2) + '%';
    if ($('clock')) $('clock').textContent = loc(pad(Math.floor(now.s / 3600)) + ':' + pad(Math.floor(now.s % 3600 / 60)));
    if (window.HuzurSky) window.HuzurSky.at(fixed ? new Date(Date.now() + (now.s - cityNow().s) * 1000) : null);
  }

  // The day strip: night, dawn, day, dusk along 24 hours, a tick per prayer.
  function strip(t) {
    var tr = $('track');
    if (!tr) return;
    var p = t.map(function (x) { return secs(x) / 864; }), pc = function (v) { return v.toFixed(2) + '%'; };
    // Painted into a 288-pixel strip (one per 5 minutes) and stretched: a CSS
    // gradient with this many stops was very slow to paint on weak phones.
    var stops = [[0, '#141d3d'], [p[0], '#141d3d'], [(p[0] + p[1]) / 2, '#6b5a9a'], [p[1], '#f0b48a'], [Math.min(p[2], p[1] + 4.2), '#a9d6f5'],
      [p[2], '#a9d6f5'], [p[3], '#f2dcae'], [p[4], '#e0905f'], [(p[4] + p[5]) / 2, '#4a3566'], [p[5], '#141d3d'], [100, '#141d3d']];
    var c = tr.querySelector('canvas') || tr.insertBefore(document.createElement('canvas'), tr.firstChild);
    c.width = 288; c.height = 1;
    var g = c.getContext('2d'), img = g.createImageData(288, 1), hx = function (h) { return [1, 3, 5].map(function (j) { return parseInt(h.substr(j, 2), 16); }); };
    for (var x = 0; x < 288; x++) {
      var v = (x + .5) / 2.88, j = 1;
      while (j < stops.length - 1 && stops[j][0] < v) j++;
      var a = stops[j - 1], b = stops[j], f2 = b[0] > a[0] ? (v - a[0]) / (b[0] - a[0]) : 0, ca = hx(a[1]), cb = hx(b[1]);
      for (var q = 0; q < 3; q++) img.data[x * 4 + q] = ca[q] + (cb[q] - ca[q]) * Math.min(1, Math.max(0, f2));
      img.data[x * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    tr.querySelectorAll('.mk').forEach(function (m, k) {
      m.style.left = pc(p[k]);
      var b = m.querySelector('b'); if (b) b.textContent = loc(t[k]);
    });
  }

  function renderMonth(now) {
    var table = document.querySelector('table.month');
    if (!table) return;
    var want = now.y + '-' + pad(now.m), body = table.tBodies[0];
    if (table.getAttribute('data-month') !== want) {
      var first = indexOf(now.y, now.m, 1), length = new Date(Date.UTC(now.y, now.m, 0)).getUTCDate(), rows = [];
      for (var day = 1; day <= length; day++) {
        var t = dayTimes(first + day - 1);
        if (!t) break;
        rows.push('<tr data-d="' + day + '"><td>' + loc(day) + '</td><td>' + t.map(loc).join('</td><td>') + '</td></tr>');
      }
      if (!rows.length) return;
      body.innerHTML = rows.join('');
      table.setAttribute('data-month', want);
      var title = $('month-title');
      if (title && d.months) title.textContent = d.monthTitle.replace('{month}', d.months[now.m - 1]).replace('{year}', loc(now.y));
    }
    Array.prototype.forEach.call(body.rows, function (r) { r.classList.toggle('now', +r.getAttribute('data-d') === now.d); });
  }

  render();
  setInterval(render, 15000);
})();
