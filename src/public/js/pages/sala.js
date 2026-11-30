SR.ready(function (u) {
  var $ = SR.$, $$ = SR.$$, esc = SR.esc;
  var MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  var root = $("#roomRoot");
  var r = SR.room(SR.qs("id"));
  if (!r) {
    root.innerHTML = '<div class="card panel" style="max-width:560px;margin:40px auto;text-align:center"><h1>Sala no encontrada</h1><p class="muted">Esa sala no existe o ha sido eliminada.</p><a class="btn btn-primary" href="/salas">Ver todas las salas</a></div>';
    return;
  }
  document.title = r.name + " · StudyRoom";

  var days = [];
  for (var i = 0; i < 7; i++) { days.push(SR.iso(SR.addDays(SR.today(), i))); }
  var date = SR.qs("date");
  if (days.indexOf(date) === -1) {
    date = days.filter(function (d) { return SR.openInfo(d).open; })[0] || days[0];
  }
  var sel = [];

  var canReserve = !u || u.role === "estudiante";
  root.innerHTML =
    '<div class="breadcrumb"><a href="/salas">Salas</a> › ' + esc(r.name) + "</div>" +
    '<div class="detail-top"><div>' + SR.roomImg(r, "big") +
      '<div class="thumbs">' + SR.roomImg(r) + SR.roomImg(r) + SR.roomImg(r) + "</div></div>" +
    "<div><h1>" + esc(r.name) + "</h1><p>" + SR.nowBadge(r) + (r.special ? ' <span class="badge badge-blue">Requiere aprobación</span>' : "") + "</p>" +
      '<p>Planta ' + r.floor + " · Capacidad: " + r.capacity + " personas</p><p class=\"muted\">" + esc(r.desc) + "</p>" +
      "<h3>Equipamiento</h3><div class=\"equip\">" + r.equipment.map(function (e) { return "<span>" + esc(e) + "</span>"; }).join("") + "</div>" +
      (canReserve ? '<a class="btn" id="incBtn" href="#">Reportar incidencia en la sala</a>' : "") + "</div></div>" +
    "<h2>Disponibilidad · selecciona día y franja</h2>" +
    '<div class="day-tabs" id="days" role="tablist"></div>' +
    '<div id="closedMsg"></div><div class="slots" id="slots"></div>' +
    '<div class="legend"><span><i></i>Libre</span><span><i class="busy"></i>Ocupada</span><span><i class="sel"></i>Tu selección</span></div>' +
    '<div class="reserve-bar" id="bar"></div>';

  if (canReserve) {
    var inc = "/incidencia?sala=" + r.id;
    $("#incBtn").href = u ? inc : "/login?next=" + encodeURIComponent(inc);
  }

  function renderDays() {
    $("#days").innerHTML = days.map(function (d) {
      var dt = SR.parseISO(d);
      var closed = !SR.openInfo(d).open;
      return '<button type="button" class="day-tab' + (closed ? " closed" : "") + '" role="tab" data-d="' + d + '" aria-selected="' + (d === date) + '">' +
        SR.DAY_SHORT[dt.getDay()] + " " + dt.getDate() + "<small>" + MONTHS[dt.getMonth()] + "</small></button>";
    }).join("");
  }
  function renderSlots() {
    // si otra persona acaba de reservar una franja que teníamos seleccionada, se quita de la selección
    sel = sel.filter(function (h) { return r.active && SR.slotState(r.id, date, h, true) === "free"; });
    var info = SR.openInfo(date);
    $("#closedMsg").innerHTML = !r.active ? '<div class="alert alert-bad">Esta sala está cerrada temporalmente y no se puede reservar.</div>' :
      (info.open ? "" : '<div class="alert alert-info">El edificio está cerrado este día (' + esc(info.reason) + "). Elige otro día.</div>");
    $("#slots").innerHTML = SR.HOURS.map(function (h) {
      var st = r.active ? SR.slotState(r.id, date, h, true) : "closed";
      var on = sel.indexOf(h) !== -1;
      var cls = on ? "sel" : (st === "busy" ? "busy" : (st === "closed" ? "closed" : ""));
      return '<button type="button" class="slot ' + cls + '" data-h="' + h + '"' + (st !== "free" ? " disabled" : "") + ' aria-pressed="' + on + '">' + SR.hhmm(h) + "</button>";
    }).join("");
    renderBar();
  }
  function renderBar() {
    var bar = $("#bar");
    if (u && !canReserve) { bar.innerHTML = '<span class="muted">Los perfiles de gestión no realizan reservas; aquí puedes consultar la disponibilidad.</span>'; return; }
    var hasSel = sel.length > 0;
    var from = hasSel ? Math.min.apply(null, sel) : 0, to = hasSel ? Math.max.apply(null, sel) + 1 : 0;
    var url = "/reserva?room=" + r.id + "&date=" + date + "&from=" + from + "&to=" + to;
    var label = u ? "Reservar franja seleccionada" : "Inicia sesión para reservar";
    var href = u ? url : "/login?next=" + encodeURIComponent(url);
    bar.innerHTML = '<a class="btn btn-primary btn-lg' + (hasSel ? "" : " disabled") + '" id="goBtn" href="' + (hasSel ? href : "#") + '"' + (hasSel ? "" : ' aria-disabled="true" style="opacity:.45;pointer-events:none"') + ">" + label + "</a>" +
      '<span class="muted">' + (hasSel ? esc(r.name) + " · " + SR.fmtDate(date) + " · " + SR.hhmm(from) + " – " + SR.hhmm(to) : "Máx. " + SR.MAX_HOURS + " h por reserva") + "</span>";
  }

  $("#days").addEventListener("click", function (e) {
    var b = e.target.closest(".day-tab");
    if (!b) { return; }
    date = b.getAttribute("data-d");
    sel = [];
    renderDays();
    renderSlots();
  });
  $("#slots").addEventListener("click", function (e) {
    var b = e.target.closest(".slot");
    if (!b || b.disabled) { return; }
    var h = parseInt(b.getAttribute("data-h"), 10);
    var min = Math.min.apply(null, sel), max = Math.max.apply(null, sel);
    if (sel.indexOf(h) !== -1) {
      sel = (h === min || h === max) ? sel.filter(function (x) { return x !== h; }) : [h];
    } else if (sel.length && (h === max + 1 || h === min - 1)) {
      if (sel.length >= SR.MAX_HOURS) { SR.toast("Máximo " + SR.MAX_HOURS + " horas por reserva.", "bad"); sel = [h]; }
      else { sel.push(h); }
    } else {
      sel = [h];
    }
    renderSlots();
  });

  renderDays();
  renderSlots();
  // tiempo real: cuando alguien reserva o cancela, el calendario se actualiza sin recargar
  SR.onChange(function () {
    var fresh = SR.room(r.id);
    if (fresh) { r = fresh; }
    renderDays();
    renderSlots();
  });
});
