SR.ready(function () {
  var $ = SR.$, db = SR.db, esc = SR.esc;
  var tab = "abierta", selected = null;

  function list() {
    return db.incidents.filter(function (i) { return !tab || i.estado === tab; })
      .sort(function (a, b) { return a.id - b.id; });
  }
  function find(id) { return db.incidents.filter(function (i) { return String(i.id) === String(id); })[0]; }

  function renderRows() {
    var l = list();
    if (!l.some(function (i) { return String(i.id) === String(selected); })) { selected = l.length ? l[0].id : null; }
    $("#rows").innerHTML = l.length ? l.map(function (i) {
      var r = SR.room(i.room);
      return '<tr' + (String(i.id) === String(selected) ? ' style="background:var(--blue-soft)"' : "") + "><td><b>#" + i.id + "</b></td><td>" + esc(r ? r.name : "—") + "</td><td>" + esc(i.type) + "</td><td>" + SR.fmtDate(SR.incDate(i)) +
        "</td><td>" + SR.badge(i.estado) + '</td><td><button class="btn btn-sm" data-open="' + i.id + '">Ver</button></td></tr>';
    }).join("") : '<tr><td colspan="6" class="empty">No hay incidencias en esta lista.</td></tr>';
    renderDetail();
  }

  function renderDetail() {
    var box = $("#detail"), i = selected !== null ? find(selected) : null;
    if (!i) { box.innerHTML = '<h2>Incidencia</h2><p class="muted">Selecciona una incidencia de la lista para ver su detalle.</p>'; return; }
    var r = SR.room(i.room);
    box.innerHTML = "<h2>Incidencia #" + i.id + "</h2>" +
      '<p class="muted small">' + esc(r ? r.name : "—") + " · Reportada por " + esc(i.userName || "(usuario eliminado)") + " · " + SR.fmtDate(SR.incDate(i)) + "</p>" +
      "<p><b>" + esc(i.type) + ".</b> " + esc(i.desc) + "</p>" +
      (i.hasPhoto ? '<div class="room-img" id="incPhoto" style="height:160px;border-radius:8px;margin-bottom:14px">' + SR.ROOM_SVG + '<span class="room-tag">Cargando foto…</span></div>' : "") +
      '<form id="incEdit" novalidate><div class="field"><label for="estado">Estado</label><select id="estado" name="estado">' +
      ["abierta", "en curso", "resuelta"].map(function (s) { return '<option value="' + s + '"' + (s === i.estado ? " selected" : "") + ">" + s.charAt(0).toUpperCase() + s.slice(1) + "</option>"; }).join("") +
      '</select></div><div class="field"><label for="comment">Comentario interno</label><textarea id="comment" name="comment" placeholder="Comentario interno..." style="min-height:90px">' + esc(i.comment) +
      '</textarea></div><button class="btn btn-primary btn-block" type="submit">Actualizar incidencia</button></form>';
    if (i.hasPhoto) {
      // la foto no viene en /api/state (pesa mucho): se pide solo al abrir la incidencia
      SR.api("GET", "/api/incidents/" + i.id).then(function (full) {
        var box2 = $("#incPhoto");
        if (box2 && full.photo) { box2.innerHTML = '<img src="' + SR.esc(full.photo) + '" alt="Foto adjunta a la incidencia #' + i.id + '" style="width:100%;height:100%;object-fit:cover">'; }
      }).catch(function () { var b2 = $("#incPhoto .room-tag"); if (b2) { b2.textContent = "No se pudo cargar la foto"; } });
    }
    $("#incEdit").addEventListener("submit", async function (e) {
      e.preventDefault();
      var f = this.elements, btn = this.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        await SR.api("PATCH", "/api/incidents/" + i.id, { estado: f.estado.value, comment: f.comment.value.trim() });
        await SR.load();
        SR.toast("Incidencia #" + i.id + " actualizada.", "ok");
        renderRows();
      } catch (ex) {
        SR.showError(ex, this);
        btn.disabled = false;
      }
    });
  }

  SR.$$(".tab").forEach(function (t) {
    t.addEventListener("click", function () {
      tab = t.getAttribute("data-t");
      SR.$$(".tab").forEach(function (x) { x.setAttribute("aria-selected", x === t); });
      selected = null;
      renderRows();
    });
  });
  $("#rows").addEventListener("click", function (e) {
    var b = e.target.closest("[data-open]");
    if (b) { selected = b.getAttribute("data-open"); renderRows(); }
  });
  // tiempo real: si llega una incidencia nueva se actualiza la lista (sin perder lo que se está escribiendo)
  SR.onChange(function () {
    var editing = document.activeElement && document.activeElement.closest && document.activeElement.closest("#incEdit");
    if (!editing) { renderRows(); }
  });
  renderRows();
});
