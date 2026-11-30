SR.ready(function (u) {
  var $ = SR.$, db = SR.db, esc = SR.esc;
  var form = $("#incForm"), drop = $("#drop"), file = $("#file"), photoFile = null;

  form.elements.room.innerHTML = '<option value="">Selecciona una sala</option>' +
    db.rooms.map(function (r) { return '<option value="' + r.id + '">' + esc(r.name) + "</option>"; }).join("");
  var pre = SR.qs("sala");
  if (pre && SR.room(pre)) { form.elements.room.value = pre; }

  function resetDrop() { photoFile = null; $("#fileError").textContent = ""; drop.innerHTML = '<span id="dropText">Arrastra una imagen aquí o haz clic para subirla</span>'; file.value = ""; }
  function takeFile(fl) {
    var err = $("#fileError");
    err.textContent = ""; err.style.display = "none";
    if (!fl) { return; }
    if (!/^image\//.test(fl.type)) { err.textContent = "El archivo debe ser una imagen."; err.style.display = "block"; return; }
    if (fl.size > 2 * 1024 * 1024) { err.textContent = "La imagen no puede superar los 2 MB."; err.style.display = "block"; return; }
    var url = URL.createObjectURL(fl);
    photoFile = fl;
    drop.innerHTML = '<img src="' + url + '" alt="Vista previa"><span>' + esc(fl.name) + " · clic para cambiar</span>";
  }
  drop.addEventListener("click", function () { file.click(); });
  drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } });
  file.addEventListener("change", function () { takeFile(file.files[0]); });
  ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("drag"); }); });
  ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("drag"); }); });
  drop.addEventListener("drop", function (e) { takeFile(e.dataTransfer.files[0]); });

  function renderMine() {
    var l = db.incidents.filter(function (i) { return i.user === u.id; })
      .sort(function (a, b) { return SR.incDate(a) < SR.incDate(b) ? 1 : -1; }).slice(0, 4);
    $("#mine").innerHTML = l.length ? l.map(function (i) {
      var r = SR.room(i.room);
      return '<div class="card inc-card"><div class="top"><span>' + esc(r ? r.name : "") + " · " + SR.fmtDate(SR.incDate(i)) + "</span>" + SR.badge(i.estado) + "</div>" +
        '<div class="muted small" style="margin-top:6px"><b>' + esc(i.type) + ":</b> " + esc(i.desc) + "</div></div>";
    }).join("") : '<div class="card empty">Todavía no has reportado ninguna incidencia.</div>';
  }

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    var ok = SR.validate(form, {
      room: SR.required("Selecciona la sala."),
      type: SR.required("Selecciona el tipo de incidencia."),
      desc: function (v) { return v.length >= 10 ? "" : "Describe el problema con al menos 10 caracteres."; }
    });
    if (!ok) { return; }
    var btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      // la foto se reduce en el navegador (máx. 1000 px) y se envía como data URL dentro del JSON
      var photo = photoFile ? await SR.shrinkImage(photoFile, 1000) : null;
      await SR.api("POST", "/api/incidents", {
        room: form.elements.room.value, type: form.elements.type.value, desc: form.elements.desc.value.trim(), photo: photo
      });
      await SR.load();
      SR.toast("Incidencia enviada. ¡Gracias por avisar!", "ok");
      form.reset();
      resetDrop();
      renderMine();
    } catch (ex) {
      SR.showError(ex, form);
    } finally {
      btn.disabled = false;
    }
  });
  form.addEventListener("reset", function () {
    setTimeout(function () { SR.$$(".field.invalid", form).forEach(function (f) { f.classList.remove("invalid"); }); resetDrop(); }, 0);
  });
  SR.onChange(renderMine); // cuando el gestor cambia el estado de una incidencia
  renderMine();
});
