SR.ready(function () {
  var $ = SR.$, $$ = SR.$$, db = SR.db;
  var PAGE = 6;
  var state = { view: "grid", page: 1, last: Date.now() };

  var from = $("#fFrom"), to = $("#fTo");
  from.innerHTML = '<option value="">Desde</option>' + SR.HOURS.map(function (h) { return '<option value="' + h + '">' + SR.hhmm(h) + "</option>"; }).join("");
  to.innerHTML = '<option value="">Hasta</option>' + SR.HOURS.map(function (h) { return '<option value="' + (h + 1) + '">' + SR.hhmm(h + 1) + "</option>"; }).join("");
  $("#fDate").min = SR.iso(SR.today());

  function checked(name) { return $$("input[name=" + name + "]:checked").map(function (i) { return i.value; }); }

  function filtered() {
    var q = $("#q").value.trim().toLowerCase();
    var cap = parseInt($("#fCap").value, 10) || 0;
    var floors = checked("floor"), eq = checked("eq");
    var freeNow = $("input[name=freeNow]").checked;
    var date = $("#fDate").value, f = parseInt(from.value, 10), t = parseInt(to.value, 10);
    if (f && !t) { t = f + 1; }
    if (t && !f) { f = t - 1; }
    if ((f || t) && !date) { date = SR.iso(SR.today()); }

    var list = db.rooms.filter(function (r) {
      if (q && r.name.toLowerCase().indexOf(q) === -1) { return false; }
      if (cap && r.capacity < cap) { return false; }
      if (floors.length && floors.indexOf(String(r.floor)) === -1) { return false; }
      if (eq.some(function (e) { return r.equipment.indexOf(e) === -1; })) { return false; }
      if (freeNow && SR.nowStatus(r) !== "libre") { return false; }
      if (date) {
        if (!r.active) { return false; }
        if (f && t) { return t > f && SR.conflictsFor(r.id, date, f, t) === -1; }
        for (var h = 8; h <= 20; h++) { if (SR.slotState(r.id, date, h, true) === "free") { return true; } }
        return false;
      }
      return true;
    });
    var sort = $("#sort").value;
    list.sort(function (a, b) {
      if (sort === "cap") { return b.capacity - a.capacity || a.name.localeCompare(b.name); }
      if (sort === "floor") { return a.floor - b.floor || a.name.localeCompare(b.name); }
      return a.name.localeCompare(b.name);
    });
    return list;
  }

  function render() {
    var list = filtered();
    var pages = Math.max(1, Math.ceil(list.length / PAGE));
    if (state.page > pages) { state.page = pages; }
    var slice = list.slice((state.page - 1) * PAGE, state.page * PAGE);
    var box = $("#results");
    box.className = "room-grid" + (state.view === "list" ? " room-list" : "");
    box.innerHTML = slice.length ? slice.map(SR.roomCard).join("") :
      '<div class="card empty" style="grid-column:1/-1">No hay salas que cumplan esos filtros. Prueba a cambiar la fecha o la capacidad.</div>';
    $("#count").textContent = list.length + (list.length === 1 ? " sala" : " salas");
    SR.pager($("#pager"), list.length, PAGE, state.page, function (p) { state.page = p; render(); window.scrollTo({ top: 0, behavior: "smooth" }); });
    state.last = Date.now();
  }
  function reset1() { state.page = 1; render(); }

  $("#filters").addEventListener("submit", function (e) { e.preventDefault(); reset1(); });
  $("#clear").addEventListener("click", function () { $("#filters").reset(); $("#q").value = ""; reset1(); });
  $("#q").addEventListener("input", reset1);
  $("#sort").addEventListener("change", reset1);
  function setView(v) {
    state.view = v;
    $("#vGrid").setAttribute("aria-selected", v === "grid");
    $("#vList").setAttribute("aria-selected", v === "list");
    render();
  }
  $("#vGrid").addEventListener("click", function () { setView("grid"); });
  $("#vList").addEventListener("click", function () { setView("list"); });

  setInterval(function () { $("#ago").textContent = Math.round((Date.now() - state.last) / 1000); }, 1000);
  setInterval(render, 60000);   // el estado "libre ahora" cambia con la hora
  SR.onChange(render);          // tiempo real: llega un aviso por Socket.IO y se repinta
  render();
});
