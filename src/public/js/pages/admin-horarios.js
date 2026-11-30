SR.ready(function () {
  var $ = SR.$, db = SR.db, esc = SR.esc;

  function renderHours() {
    $("#rows").innerHTML = db.schedule.map(function (s) {
      return "<tr><td><b>" + s.name + '</b></td><td><label class="check"><input type="checkbox" data-open="' + s.day + '"' + (s.open ? " checked" : "") + ' aria-label="' + s.name + ' abierto"></label></td>' +
        '<td><input type="time" step="3600" data-from="' + s.day + '" value="' + s.from + '"' + (s.open ? "" : " disabled") + ' style="width:130px" aria-label="Apertura ' + s.name + '"></td>' +
        '<td><input type="time" step="3600" data-to="' + s.day + '" value="' + s.to + '"' + (s.open ? "" : " disabled") + ' style="width:130px" aria-label="Cierre ' + s.name + '"></td></tr>';
    }).join("");
  }
  function renderClosures() {
    var l = db.closures.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    $("#closures").innerHTML = l.length ? l.map(function (c) {
      return '<div class="closure"><span>' + SR.fmtShort(c.date) + " · " + esc(c.reason) + '</span><button class="btn btn-sm" data-rm="' + c.date + '">Quitar</button></div>';
    }).join("") : '<p class="muted small">No hay cierres programados.</p>';
  }

  $("#rows").addEventListener("change", function (e) {
    var o = e.target.closest("[data-open]");
    if (!o) { return; }
    var s = db.schedule.filter(function (x) { return String(x.day) === o.getAttribute("data-open"); })[0];
    var row = o.closest("tr"), fromI = row.querySelector("[data-from]"), toI = row.querySelector("[data-to]");
    fromI.disabled = toI.disabled = !o.checked;
    if (o.checked && !fromI.value) { fromI.value = "09:00"; toI.value = "14:00"; }
    if (!o.checked) { fromI.value = ""; toI.value = ""; }
  });

  $("#saveHours").addEventListener("click", async function () {
    var bad = null, next = [];
    db.schedule.forEach(function (s) {
      var row = $("[data-open='" + s.day + "']").closest("tr");
      var open = row.querySelector("[data-open]").checked;
      var from = row.querySelector("[data-from]").value, to = row.querySelector("[data-to]").value;
      if (open && (!from || !to || parseInt(from, 10) >= parseInt(to, 10))) { bad = bad || s.name; }
      // las franjas son de horas enteras: 08:30 se guarda como 08:00
      next.push({ day: s.day, open: open, from: open ? from.slice(0, 2) + ":00" : "", to: open ? to.slice(0, 2) + ":00" : "" });
    });
    if (bad) { SR.toast("Revisa el horario del " + bad.toLowerCase() + ": la apertura debe ser anterior al cierre.", "bad"); return; }
    var btn = this;
    btn.disabled = true;
    try {
      await SR.api("PUT", "/api/schedule", next);
      await SR.load();
      renderHours();
      SR.toast("Horarios guardados.", "ok");
    } catch (ex) { SR.showError(ex); } finally { btn.disabled = false; }
  });

  $("#closures").addEventListener("click", async function (e) {
    var b = e.target.closest("[data-rm]");
    if (!b) { return; }
    try {
      await SR.api("DELETE", "/api/closures/" + b.getAttribute("data-rm"));
      await SR.load();
      renderClosures();
      SR.toast("Cierre eliminado.", "ok");
    } catch (ex) { SR.showError(ex); }
  });
  $("#closureForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var form = this;
    var ok = SR.validate(form, {
      cdate: function (v) {
        if (!v) { return "Elige una fecha."; }
        return db.closures.some(function (c) { return c.date === v; }) ? "Ya hay un cierre ese día." : "";
      },
      creason: SR.required("Indica el motivo.")
    });
    if (!ok) { return; }
    try {
      await SR.api("POST", "/api/closures", { date: form.elements.cdate.value, reason: form.elements.creason.value.trim() });
      await SR.load();
      renderClosures(); form.reset();
      SR.toast("Cierre añadido.", "ok");
    } catch (ex) { SR.showError(ex, form); }
  });

  renderHours();
  renderClosures();
  SR.onChange(function (what) { if (what === "schedule") { renderHours(); renderClosures(); } });
});
