SR.ready(function () {
  var $ = SR.$, db = SR.db, esc = SR.esc;
  var form = $("#roomForm"), f = form.elements, pendingImg = null;

  function render() {
    var q = $("#q").value.trim().toLowerCase(), fl = $("#fFloor").value;
    var l = db.rooms.filter(function (r) {
      return (!q || r.name.toLowerCase().indexOf(q) !== -1) && (fl === "" || String(r.floor) === fl);
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    $("#rows").innerHTML = l.length ? l.map(function (r) {
      return "<tr><td><b>" + esc(r.name) + "</b>" + (r.special ? ' <span class="badge badge-blue">Aprobación</span>' : "") + "</td><td>" + r.floor + "</td><td>" + r.capacity + "</td><td>" + SR.badge(r.active ? "activa" : "cerrada") +
        '</td><td><div class="actions"><button class="btn btn-sm" data-edit="' + r.id + '">Editar</button><button class="btn btn-sm btn-danger" data-del="' + r.id + '">Eliminar</button></div></td></tr>';
    }).join("") : '<tr><td colspan="5" class="empty">No hay salas con esos filtros.</td></tr>';
  }

  function resetDrop() { pendingImg = null; $("#drop").innerHTML = '<span id="dropText">Subir imagen</span>'; $("#file").value = ""; }
  function fillForm(r) {
    form.reset();
    SR.$$(".field.invalid", form).forEach(function (x) { x.classList.remove("invalid"); });
    resetDrop();
    $("#formTitle").textContent = r ? "Edición de " + r.name : "Alta de sala";
    f.id.value = r ? r.id : "";
    if (!r) { f.active.checked = true; return; }
    f.name.value = r.name; f.floor.value = r.floor; f.capacity.value = r.capacity; f.desc.value = r.desc || "";
    SR.$$("input[name=eq]", form).forEach(function (c) { c.checked = r.equipment.indexOf(c.value) !== -1; });
    f.active.checked = r.active; f.special.checked = !!r.special;
    if (r.img) { $("#drop").innerHTML = '<img src="' + esc(r.img) + '" alt="Imagen actual"><span>Clic para cambiar</span>'; }
  }

  /* la imagen se reduce en un canvas (640 px) para no enviar fotos enormes al servidor */
  async function takeFile(fl) {
    if (!fl || !/^image\//.test(fl.type)) { SR.toast("Selecciona un archivo de imagen.", "bad"); return; }
    try {
      pendingImg = await SR.shrinkImage(fl, 640);
      $("#drop").innerHTML = '<img src="' + pendingImg + '" alt="Vista previa"><span>Clic para cambiar</span>';
    } catch (ex) { SR.toast(ex.message, "bad"); }
  }
  $("#drop").addEventListener("click", function () { $("#file").click(); });
  $("#drop").addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#file").click(); } });
  $("#file").addEventListener("change", function () { takeFile(this.files[0]); });

  $("#q").addEventListener("input", render);
  $("#fFloor").addEventListener("change", render);
  $("#newRoom").addEventListener("click", function () { fillForm(null); f.name.focus(); });
  $("#cancelEdit").addEventListener("click", function () { fillForm(null); });

  $("#rows").addEventListener("click", function (e) {
    var ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]");
    if (ed) { fillForm(SR.room(ed.getAttribute("data-edit"))); form.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
    if (del) {
      var r = SR.room(del.getAttribute("data-del"));
      SR.confirm("Eliminar sala", "¿Eliminar " + r.name + "? Esta acción no se puede deshacer.", "Eliminar", true).then(async function (ok) {
        if (!ok) { return; }
        try {
          // si tiene reservas futuras el servidor responde 409 y se muestra el motivo
          await SR.api("DELETE", "/api/rooms/" + r.id);
          await SR.load();
          render(); fillForm(null);
          SR.toast("Sala eliminada.", "ok");
        } catch (ex) { SR.showError(ex); }
      });
    }
  });

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    var id = f.id.value;
    var ok = SR.validate(form, {
      name: function (v) {
        if (!v) { return "Introduce el nombre de la sala."; }
        var dup = db.rooms.some(function (x) { return x.id !== id && x.name.toLowerCase() === v.toLowerCase(); });
        return dup ? "Ya existe una sala con ese nombre." : "";
      },
      floor: SR.required("Selecciona la planta."),
      capacity: function (v) { var n = parseInt(v, 10); return n >= 1 && n <= 30 ? "" : "El aforo debe estar entre 1 y 30."; }
    });
    if (!ok) { return; }
    var data = {
      name: f.name.value.trim(), floor: parseInt(f.floor.value, 10), capacity: parseInt(f.capacity.value, 10),
      equipment: SR.$$("input[name=eq]:checked", form).map(function (c) { return c.value; }),
      desc: f.desc.value.trim(), active: f.active.checked, special: f.special.checked, img: pendingImg
    };
    var btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      if (id) { await SR.api("PUT", "/api/rooms/" + id, data); } else { await SR.api("POST", "/api/rooms", data); }
      await SR.load();
      SR.toast(id ? "Sala actualizada." : "Sala creada.", "ok");
      render(); fillForm(null);
    } catch (ex) {
      SR.showError(ex, form);
    } finally {
      btn.disabled = false;
    }
  });

  fillForm(null);
  render();
  SR.onChange(render); // otro gestor puede estar editando a la vez
});
