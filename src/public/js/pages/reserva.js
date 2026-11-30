SR.ready(function (u) {
  var $ = SR.$, db = SR.db, esc = SR.esc, sending = false;
  var form = $("#resForm"), f = form.elements;
  var rooms = db.rooms.filter(function (r) { return r.active; });
  if (!rooms.length) { $("#reserveLayout").innerHTML = '<div class="card empty">Ahora mismo no hay salas disponibles.</div>'; return; }
  var todayISO = SR.iso(SR.today());

  f.room.innerHTML = rooms.map(function (r) { return '<option value="' + r.id + '">' + esc(r.name) + " · planta " + r.floor + " · " + r.capacity + " pers.</option>"; }).join("");
  f.date.min = todayISO;
  f.date.max = SR.iso(SR.addDays(SR.today(), (db.rules && db.rules.maxDaysAhead) || 60));

  /* valores iniciales (vienen del calendario de la sala) */
  var qRoom = SR.qs("room"), qFrom = parseInt(SR.qs("from"), 10), qTo = parseInt(SR.qs("to"), 10);
  if (qRoom && SR.room(qRoom) && SR.room(qRoom).active) { f.room.value = qRoom; }
  var d0 = SR.qs("date");
  if (!d0 || d0 < todayISO) {
    d0 = todayISO;
    for (var i = 0; i < 14; i++) { var c = SR.iso(SR.addDays(SR.today(), i)); if (SR.openInfo(c).open) { d0 = c; break; } }
  }
  f.date.value = d0;

  function fillPeople(keep) {
    var r = SR.room(f.room.value), html = "";
    for (var n = 1; n <= r.capacity; n++) { html += '<option value="' + n + '">' + n + (n === 1 ? " persona" : " personas") + "</option>"; }
    f.people.innerHTML = html;
    f.people.value = keep && keep <= r.capacity ? keep : Math.min(2, r.capacity);
  }
  function fillFrom(keep) {
    f.from.innerHTML = SR.HOURS.map(function (h) { return '<option value="' + h + '">' + SR.hhmm(h) + "</option>"; }).join("");
    f.from.value = keep && SR.HOURS.indexOf(keep) !== -1 ? keep : 10;
  }
  function fillTo(keep) {
    var from = parseInt(f.from.value, 10), html = "";
    for (var h = from + 1; h <= Math.min(from + SR.MAX_HOURS, 21); h++) { html += '<option value="' + h + '">' + SR.hhmm(h) + "</option>"; }
    f.to.innerHTML = html;
    f.to.value = keep && keep > from && keep <= from + SR.MAX_HOURS ? keep : from + 1;
  }
  fillFrom(qFrom || 0);
  fillTo(qTo || 0);
  fillPeople(0);

  function syncSpecial() {
    var r = SR.room(f.room.value);
    f.special.checked = r.special ? true : f.special.checked;
    f.special.disabled = !!r.special;
    f.special.closest(".check").title = r.special ? "Esta sala siempre requiere aprobación." : "";
  }

  function read() {
    return {
      room: f.room.value, date: f.date.value, from: parseInt(f.from.value, 10), to: parseInt(f.to.value, 10),
      people: parseInt(f.people.value, 10), reason: f.reason.value.trim(), special: f.special.checked
    };
  }
  function problem(v) {
    if (!v.date) { return "Elige una fecha."; }
    if (v.date < todayISO) { return "No puedes reservar en una fecha pasada."; }
    var info = SR.openInfo(v.date);
    if (!info.open) { return "El edificio está cerrado ese día (" + info.reason + "). Elige otra fecha."; }
    if (v.from < info.from || v.to > info.to) { return "La franja está fuera del horario de apertura (" + SR.hhmm(info.from) + " – " + SR.hhmm(info.to) + ")."; }
    if (v.date === todayISO && v.from <= new Date().getHours()) { return "Esa hora ya ha comenzado. Elige una franja posterior."; }
    if (v.to <= v.from) { return "La hora de fin debe ser posterior a la de inicio."; }
    if (v.to - v.from > SR.MAX_HOURS) { return "Una reserva no puede superar las " + SR.MAX_HOURS + " horas."; }
    var bad = SR.conflictsFor(v.room, v.date, v.from, v.to);
    if (bad !== -1) { return "La sala ya está reservada en esa franja (" + SR.hhmm(bad) + "). Elige otra."; }
    return "";
  }

  function summary() {
    var v = read(), r = SR.room(v.room), msg = problem(v);
    var box = $("#conflict");
    box.textContent = msg ? "⚠ " + msg : "";
    box.classList.toggle("hidden", !msg);
    $("#summary").innerHTML = "<h2>Resumen de la reserva</h2>" + SR.roomImg(r) +
      "<h3 style=\"margin-top:14px\">" + esc(r.name) + " · Planta " + r.floor + "</h3>" +
      "<dl><dt>Fecha:</dt><dd>" + (v.date ? SR.fmtDate(v.date) : "–") + "</dd>" +
      "<dt>Franja:</dt><dd>" + SR.hhmm(v.from) + " – " + SR.hhmm(v.to) + "</dd>" +
      "<dt>Personas:</dt><dd>" + v.people + "</dd>" +
      "<dt>Tipo:</dt><dd>" + (v.special ? "Especial (pendiente de aprobación)" : "Reserva normal") + "</dd></dl>" +
      '<button type="button" class="btn btn-primary btn-lg btn-block" id="confirmBtn"' + (msg ? " disabled" : "") + ">" + (v.special ? "Enviar solicitud" : "Confirmar reserva") + "</button>" +
      '<a class="btn btn-block" style="margin-top:10px" href="/sala?id=' + r.id + '">Cancelar</a>';
  }

  f.room.addEventListener("change", function () { fillPeople(parseInt(f.people.value, 10)); syncSpecial(); summary(); });
  f.from.addEventListener("change", function () { fillTo(parseInt(f.to.value, 10)); summary(); });
  // (el motivo no se incluye: repintar el resumen al perder el foco "se comería" el clic en Confirmar)
  ["date", "to", "people", "special"].forEach(function (n) { f[n].addEventListener("input", summary); f[n].addEventListener("change", summary); });
  syncSpecial();
  summary();

  async function submit() {
    var v = read(), msg = problem(v);
    if (msg || sending) { summary(); return; }
    sending = true;
    $("#confirmBtn").disabled = true;
    var b;
    try {
      // el servidor vuelve a comprobar todas las reglas (solapes, horario, máx. 2 h...)
      b = await SR.api("POST", "/api/reservations", v);
    } catch (ex) {
      sending = false;
      SR.showError(ex, form);
      await SR.load().catch(function () {});   // puede que otra persona haya cogido la franja
      summary();
      return;
    }
    var r = SR.room(v.room);
    var special = b.status === "pendiente";
    $$steps();
    $("#reserveLayout").classList.add("hidden");
    var done = $("#doneBox");
    done.classList.remove("hidden");
    done.innerHTML = '<div class="card panel" style="max-width:640px;margin:0 auto;text-align:center">' +
      '<div style="font-size:3rem" aria-hidden="true">' + (special ? "⏳" : "✅") + "</div>" +
      "<h2>" + (special ? "Solicitud enviada" : "¡Reserva confirmada!") + "</h2>" +
      '<p class="muted">' + (special ? "Un bibliotecario revisará tu reserva especial. Te avisaremos aquí mismo cuando la apruebe o la rechace." : "Tu sala te espera. Puedes consultarla o cancelarla desde Mis reservas.") + "</p>" +
      '<p><b>' + esc(r.name) + "</b> · " + SR.fmtDate(v.date) + " · " + SR.hhmm(v.from) + " – " + SR.hhmm(v.to) + " · " + v.people + " pers.</p>" +
      '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px"><a class="btn btn-primary" href="/mis-reservas">Ver mis reservas</a><a class="btn" href="/salas">Reservar otra sala</a></div></div>';
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function $$steps() {
    SR.$$("#steps .step").forEach(function (s) { s.classList.remove("on"); s.classList.add("done"); });
    $("#steps [data-s='3']").classList.add("on");
    $("#steps [data-s='3']").classList.remove("done");
  }
  $("#summary").addEventListener("click", function (e) { if (e.target.id === "confirmBtn") { submit(); } });
  form.addEventListener("submit", function (e) { e.preventDefault(); submit(); });
  // tiempo real: si alguien reserva la misma franja mientras rellenamos el formulario, se avisa al momento
  SR.onChange(function () { if (!sending) { summary(); } });
});
