SR.ready(function () {
  var $ = SR.$;
  // Por defecto: las últimas 8 semanas (de lunes a hoy). Los datos se calculan en el servidor con las reservas reales.
  var t = SR.today(), monday = SR.addDays(t, -((t.getDay() + 6) % 7) - 7 * 7);
  $("#dFrom").value = SR.iso(monday);
  $("#dTo").value = SR.iso(t);
  $("#dTo").max = SR.iso(t);

  function barChart(vals) {
    var W = 520, H = 250, L = 34, B = 28, T = 10, max = 100;
    var bw = (W - L - 10) / vals.length, svg = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Ocupación por hora del día">';
    [0, 25, 50, 75, 100].forEach(function (g) {
      var y = T + (H - B - T) * (1 - g / max);
      svg += '<line x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="#e2e5ec"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + g + "%</text>";
    });
    vals.forEach(function (v, i) {
      var h = (H - B - T) * Math.min(v, max) / max, x = L + i * bw + 4;
      svg += '<rect x="' + x + '" y="' + (H - B - h) + '" width="' + (bw - 8) + '" height="' + h + '" rx="3" fill="#003da5" opacity=".85"><title>' + SR.hhmm(8 + i) + ": " + Math.round(v) + "%</title></rect>";
      svg += '<text x="' + (x + (bw - 8) / 2) + '" y="' + (H - 10) + '" text-anchor="middle">' + (8 + i) + "h</text>";
    });
    return svg + "</svg>";
  }
  function lineChart(ws) {
    var W = 520, H = 250, L = 38, B = 28, T = 14;
    var max = Math.ceil(Math.max.apply(null, ws.map(function (w) { return w.bookings; })) / 50) * 50 + 50;
    var step = ws.length > 1 ? (W - L - 44) / (ws.length - 1) : 0;
    var svg = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Reservas por semana">';
    for (var g = 0; g <= max; g += 50) {
      var y = T + (H - B - T) * (1 - g / max);
      svg += '<line x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="#e2e5ec"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + g + "</text>";
    }
    var pts = ws.map(function (w, i) { return [L + 10 + i * step, T + (H - B - T) * (1 - w.bookings / max)]; });
    svg += '<polyline fill="none" stroke="#1f2430" stroke-width="2.5" points="' + pts.map(function (p) { return p.join(","); }).join(" ") + '"/>';
    ws.forEach(function (w, i) {
      svg += '<circle cx="' + pts[i][0] + '" cy="' + pts[i][1] + '" r="4.5" fill="#1f2430"><title>Semana del ' + SR.fmtShort(w.start) + ": " + w.bookings + " reservas</title></circle>";
      svg += '<text x="' + pts[i][0] + '" y="' + (H - 10) + '" text-anchor="middle">' + SR.fmtShort(w.start) + "</text>";
    });
    return svg + "</svg>";
  }

  async function render() {
    var a = $("#dFrom").value, b = $("#dTo").value;
    if (!a || !b) { return; }
    var S;
    try {
      S = await SR.api("GET", "/api/stats?from=" + encodeURIComponent(a) + "&to=" + encodeURIComponent(b));
    } catch (ex) { SR.showError(ex); return; }
    var ws = S.weeks;
    var total = ws.reduce(function (x, w) { return x + w.bookings; }, 0);
    if (!total) {
      $("#kpis").innerHTML = "";
      $("#barChart").innerHTML = $("#lineChart").innerHTML = '<p class="empty">No hay datos en ese rango de fechas.</p>';
      $("#topRows").innerHTML = '<tr><td colspan="4" class="empty">Sin datos.</td></tr>';
      return;
    }
    var cancel = ws.reduce(function (x, w) { return x + w.cancel; }, 0);
    var occ = Math.round(ws.reduce(function (x, w) { return x + w.occ; }, 0) / ws.length);
    $("#kpis").innerHTML =
      '<div class="kpi"><span>Reservas totales</span><b>' + total.toLocaleString("es-ES") + "</b></div>" +
      '<div class="kpi"><span>Ocupación media</span><b>' + occ + " %</b></div>" +
      '<div class="kpi"><span>Cancelaciones</span><b>' + Math.round(cancel / total * 100) + " %</b></div>" +
      '<div class="kpi"><span>Incidencias abiertas</span><b>' + S.openIncidents + "</b></div>";
    $("#barChart").innerHTML = barChart(S.hours);
    $("#lineChart").innerHTML = lineChart(ws);
    $("#topRows").innerHTML = S.topRooms.map(function (r, i) {
      return "<tr><td>" + (i + 1) + "</td><td><b>" + SR.esc(r[0]) + "</b></td><td>" + r[1] + "</td><td>" + r[2] + " %</td></tr>";
    }).join("");
  }
  $("#dFrom").addEventListener("change", render);
  $("#dTo").addEventListener("change", render);
  SR.onChange(function (what) { if (what === "reservations" || what === "incidents") { render(); } });
  render();
});
