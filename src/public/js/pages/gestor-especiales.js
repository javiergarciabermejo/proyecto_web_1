SR.ready(function () {
  var $ = SR.$, db = SR.db, esc = SR.esc;
  var tab = "pendiente";

  function specials() { return db.reservations.filter(function (b) { return b.special; }); }
  function sorter(a, b) { var ka = SR.resDate(a) + SR.pad(a.from), kb = SR.resDate(b) + SR.pad(b.from); return ka < kb ? -1 : 1; }

  function render() {
    var all = specials();
    function n(s) { return all.filter(function (b) { return b.status === s; }).length; }
    $("#kpis").innerHTML =
      '<div class="kpi"><span>Pendientes</span><b>' + n("pendiente") + '</b></div>' +
      '<div class="kpi"><span>Aprobadas</span><b>' + n("confirmada") + '</b></div>' +
      '<div class="kpi"><span>Rechazadas</span><b>' + n("rechazada") + "</b></div>";
    var l = all.filter(function (b) { return b.status === tab; }).sort(sorter);
    $("#rows").innerHTML = l.length ? l.map(function (b) {
      var r = SR.room(b.room);
      var acts = b.status === "pendiente" ?
        '<div class="actions"><button class="btn btn-sm btn-primary" data-ok="' + b.id + '">Aprobar</button><button class="btn btn-sm btn-danger" data-no="' + b.id + '">Rechazar</button></div>' : '<span class="muted">—</span>';
      return "<tr><td>" + esc(b.userName || "(usuario eliminado)") + "</td><td>" + esc(r ? r.name : "—") + "</td><td>" + SR.fmtDate(SR.resDate(b)) + "</td><td>" + SR.hhmm(b.from) + " – " + SR.hhmm(b.to) +
        "</td><td>" + esc(b.reason || "—") + "</td><td>" + acts + "</td></tr>";
    }).join("") : '<tr><td colspan="6" class="empty">No hay reservas en esta lista.</td></tr>';
  }

  SR.$$(".tab").forEach(function (t) {
    t.addEventListener("click", function () {
      tab = t.getAttribute("data-t");
      SR.$$(".tab").forEach(function (x) { x.setAttribute("aria-selected", x === t); });
      render();
    });
  });

  $("#rows").addEventListener("click", function (e) {
    var ok = e.target.closest("[data-ok]"), no = e.target.closest("[data-no]");
    var id = (ok || no) && (ok || no).getAttribute(ok ? "data-ok" : "data-no");
    if (!id) { return; }
    var b = db.reservations.filter(function (x) { return String(x.id) === String(id); })[0];
    async function setStatus(status, msg) {
      try {
        // el servidor comprueba que no choque con otra reserva confirmada y avisa al alumno por Socket.IO
        await SR.api("PATCH", "/api/reservations/" + b.id, { status: status });
        await SR.load();
        render();
        SR.toast(msg, "ok");
      } catch (ex) { SR.showError(ex); }
    }
    if (ok) { setStatus("confirmada", "Reserva aprobada."); }
    else {
      SR.confirm("Rechazar reserva", "¿Rechazar la solicitud de " + (b.userName || "este usuario") + "?", "Rechazar", true).then(function (yes) {
        if (yes) { setStatus("rechazada", "Reserva rechazada."); }
      });
    }
  });
  SR.onChange(render); // llegan solicitudes nuevas en tiempo real
  render();
});
