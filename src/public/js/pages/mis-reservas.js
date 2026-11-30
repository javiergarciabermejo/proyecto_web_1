SR.ready(function (u) {
  var $ = SR.$, db = SR.db, esc = SR.esc;
  var PAGE = 6, tab = "next", page = 1;

  function find(id) { return db.reservations.filter(function (x) { return String(x.id) === String(id); })[0]; }
  function mine() { return db.reservations.filter(function (b) { return b.user === u.id; }); }
  function isNext(b) { return isFutureActive(b); }
  function isFutureActive(b) { return SR.isFuture(b) && (b.status === "confirmada" || b.status === "pendiente"); }
  function key(b) { return SR.resDate(b) + SR.pad(b.from); }

  function list() {
    var dateF = $("#fDate").value, stF = $("#fState").value;
    var l = mine().filter(function (b) { return tab === "next" ? isNext(b) : !isNext(b); });
    if (dateF) { l = l.filter(function (b) { return SR.resDate(b) === dateF; }); }
    if (stF) { l = l.filter(function (b) { return SR.effStatus(b) === stF; }); }
    l.sort(function (a, b) { return tab === "next" ? (key(a) < key(b) ? -1 : 1) : (key(a) < key(b) ? 1 : -1); });
    return l;
  }

  function render() {
    var l = list();
    var pages = Math.max(1, Math.ceil(l.length / PAGE));
    if (page > pages) { page = pages; }
    var slice = l.slice((page - 1) * PAGE, page * PAGE);
    $("#rows").innerHTML = slice.length ? slice.map(function (b) {
      var r = SR.room(b.room), st = SR.effStatus(b);
      return "<tr><td><b>" + esc(r ? r.name : "(sala eliminada)") + "</b></td><td>" + SR.fmtDate(SR.resDate(b)) + "</td><td>" + SR.hhmm(b.from) + " – " + SR.hhmm(b.to) + "</td><td>" + SR.badge(st) +
        (b.special ? ' <span class="badge badge-blue" title="Reserva especial">Especial</span>' : "") + '</td><td><div class="actions"><button class="btn btn-sm" data-view="' + b.id + '">Ver</button>' +
        (isNext(b) ? '<button class="btn btn-sm btn-danger" data-cancel="' + b.id + '">Cancelar</button>' : "") + "</div></td></tr>";
    }).join("") : '<tr><td colspan="5" class="empty">' + (tab === "next" ? "No tienes reservas próximas. <a href=\"/salas\">Reserva una sala</a>." : "No hay reservas en tu historial con esos filtros.") + "</td></tr>";
    SR.pager($("#pager"), l.length, PAGE, page, function (p) { page = p; render(); });
  }

  function setTab(t) {
    tab = t; page = 1;
    $("#tNext").setAttribute("aria-selected", t === "next");
    $("#tHist").setAttribute("aria-selected", t === "hist");
    render();
  }
  $("#tNext").addEventListener("click", function () { setTab("next"); });
  $("#tHist").addEventListener("click", function () { setTab("hist"); });
  $("#fDate").addEventListener("change", function () { page = 1; render(); });
  $("#fState").addEventListener("change", function () { page = 1; render(); });
  $("#fClear").addEventListener("click", function () { $("#fDate").value = ""; $("#fState").value = ""; page = 1; render(); });

  $("#rows").addEventListener("click", function (e) {
    var v = e.target.closest("[data-view]"), c = e.target.closest("[data-cancel]");
    if (v) {
      var b = find(v.getAttribute("data-view")), r = SR.room(b.room);
      SR.modal({
        title: "Reserva " + (r ? r.name : ""),
        body: '<dl style="display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:0"><dt class="muted">Fecha</dt><dd style="margin:0">' + SR.fmtDate(SR.resDate(b)) +
          '</dd><dt class="muted">Franja</dt><dd style="margin:0">' + SR.hhmm(b.from) + " – " + SR.hhmm(b.to) + '</dd><dt class="muted">Personas</dt><dd style="margin:0">' + b.people +
          '</dd><dt class="muted">Tipo</dt><dd style="margin:0">' + (b.special ? "Especial" : "Normal") + '</dd><dt class="muted">Estado</dt><dd style="margin:0">' + SR.badge(SR.effStatus(b)) +
          '</dd><dt class="muted">Motivo</dt><dd style="margin:0">' + (b.reason ? esc(b.reason) : "—") + "</dd></dl>"
      });
    }
    if (c) {
      var bb = find(c.getAttribute("data-cancel")), rr = SR.room(bb.room);
      SR.confirm("Cancelar reserva", "¿Seguro que quieres cancelar tu reserva de " + (rr ? rr.name : "la sala") + " el " + SR.fmtDate(bb.date) + " a las " + SR.hhmm(bb.from) + "?", "Cancelar reserva", true).then(async function (ok) {
        if (!ok) { return; }
        try {
          await SR.api("PATCH", "/api/reservations/" + bb.id, { status: "cancelada" });
          await SR.load();
          SR.toast("Reserva cancelada.", "ok");
          render();
        } catch (ex) { SR.showError(ex); }
      });
    }
  });

  SR.onChange(render); // p. ej. cuando el gestor aprueba una reserva especial
  render();
});
