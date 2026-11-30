SR.ready(function (me) {
  var $ = SR.$, db = SR.db, esc = SR.esc;
  var PAGE = 8, page = 1;
  var ROLES = [["estudiante", "Estudiante"], ["gestor", "Gestor"], ["admin", "Admin"]];

  function list() {
    var q = $("#q").value.trim().toLowerCase(), role = $("#fRole").value, st = $("#fState").value;
    return db.users.filter(function (x) {
      return (!q || x.name.toLowerCase().indexOf(q) !== -1 || x.email.toLowerCase().indexOf(q) !== -1) &&
        (!role || x.role === role) && (!st || (st === "activo") === x.active);
    });
  }
  function render() {
    var l = list(), pages = Math.max(1, Math.ceil(l.length / PAGE));
    if (page > pages) { page = pages; }
    var slice = l.slice((page - 1) * PAGE, page * PAGE);
    $("#rows").innerHTML = slice.length ? slice.map(function (x) {
      var self = x.id === me.id;
      return "<tr><td><b>" + esc(x.name) + "</b>" + (self ? ' <span class="badge badge-blue">Tú</span>' : "") + "</td><td>" + esc(x.email) + "</td><td>" +
        '<select data-role="' + x.id + '" aria-label="Rol de ' + esc(x.name) + '" style="width:auto;padding:5px 8px"' + (self ? " disabled" : "") + ">" +
        ROLES.map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === x.role ? " selected" : "") + ">" + r[1] + "</option>"; }).join("") + "</select></td><td>" +
        SR.badge(x.active ? "activo" : "bloqueado") + '</td><td><div class="actions"><button class="btn btn-sm" data-edit="' + x.id + '">Editar</button>' +
        '<button class="btn btn-sm" data-block="' + x.id + '"' + (self ? " disabled" : "") + ">" + (x.active ? "Bloquear" : "Desbloquear") + "</button>" +
        '<button class="btn btn-sm btn-danger" data-del="' + x.id + '"' + (self ? " disabled" : "") + ">Eliminar</button></div></td></tr>";
    }).join("") : '<tr><td colspan="5" class="empty">No hay usuarios con esos filtros.</td></tr>';
    SR.pager($("#pager"), l.length, PAGE, page, function (p) { page = p; render(); });
  }

  function userModal(x) {
    var body = document.createElement("div");
    body.innerHTML = '<form novalidate id="uForm"><div class="field"><label for="uName">Nombre completo</label><input type="text" id="uName" name="name"></div>' +
      '<div class="field"><label for="uMail">Correo</label><input type="email" id="uMail" name="email"></div>' +
      '<div class="field"><label for="uRole">Rol</label><select id="uRole" name="role">' + ROLES.map(function (r) { return '<option value="' + r[0] + '">' + r[1] + "</option>"; }).join("") + "</select></div></form>";
    var form = body.firstChild;
    if (x) { form.elements.name.value = x.name; form.elements.email.value = x.email; form.elements.role.value = x.role; }
    SR.modal({
      title: x ? "Editar usuario" : "Nuevo usuario", body: body,
      buttons: [{ label: "Cancelar" }, {
        label: "Guardar", cls: "btn-primary",
        onClick: async function () {
          var ok = SR.validate(form, {
            name: SR.required("Introduce el nombre."),
            email: SR.emailOk
          });
          if (!ok) { return false; }
          var data = { name: form.elements.name.value.trim(), email: form.elements.email.value.trim(), role: form.elements.role.value };
          if (x && x.id === me.id) { delete data.role; }
          try {
            if (x) {
              await SR.api("PATCH", "/api/users/" + x.id, data);
              SR.toast("Usuario actualizado.", "ok");
            } else {
              var res = await SR.api("POST", "/api/users", data);
              // la contraseña temporal solo se enseña una vez: el admin se la comunica al usuario
              SR.modal({
                title: "Usuario creado",
                body: "<p>Comunica a <b>" + esc(res.user.name) + "</b> su contraseña temporal. No se volverá a mostrar.</p><p><span class=\"temp-pass\">" + esc(res.tempPassword) + "</span></p>"
              });
            }
            await SR.load();
            render();
          } catch (ex) {
            SR.showError(ex, form);
            return false; // el diálogo sigue abierto para corregir
          }
        }
      }]
    });
  }

  async function patch(x, data, msg) {
    try {
      await SR.api("PATCH", "/api/users/" + x.id, data);
      await SR.load();
      render();
      SR.toast(msg, "ok");
    } catch (ex) { SR.showError(ex); await SR.load(); render(); }
  }

  $("#rows").addEventListener("change", function (e) {
    var sel = e.target.closest("[data-role]");
    if (!sel) { return; }
    var x = SR.user(sel.getAttribute("data-role"));
    patch(x, { role: sel.value }, "Rol de " + x.name + " cambiado a " + SR.roleLabel(sel.value) + ".");
  });
  $("#rows").addEventListener("click", function (e) {
    var ed = e.target.closest("[data-edit]"), bl = e.target.closest("[data-block]"), del = e.target.closest("[data-del]"), pw = e.target.closest("[data-pass]");
    if (pw) {
      var px = SR.user(pw.getAttribute("data-pass"));
      SR.confirm("Restablecer contraseña", "Se generará una contraseña temporal nueva para " + px.name + " y la actual dejará de funcionar.", "Generar", false).then(async function (ok) {
        if (!ok) { return; }
        try {
          var r = await SR.api("POST", "/api/users/" + px.id + "/password");
          SR.modal({ title: "Contraseña temporal", body: "<p>Comunica a <b>" + esc(px.name) + "</b> su nueva contraseña. No se volverá a mostrar.</p><p><span class=\"temp-pass\">" + esc(r.tempPassword) + "</span></p>" });
        } catch (ex) { SR.showError(ex); }
      });
    }
    if (ed) { userModal(SR.user(ed.getAttribute("data-edit"))); }
    if (bl) {
      var x = SR.user(bl.getAttribute("data-block"));
      patch(x, { active: !x.active }, x.name + (x.active ? " bloqueado." : " desbloqueado."));
    }
    if (del) {
      var d = SR.user(del.getAttribute("data-del"));
      SR.confirm("Eliminar usuario", "¿Eliminar a " + d.name + "? Se conservarán sus reservas pasadas para las estadísticas.", "Eliminar", true).then(async function (ok) {
        if (!ok) { return; }
        try {
          await SR.api("DELETE", "/api/users/" + d.id);
          await SR.load();
          render();
          SR.toast("Usuario eliminado.", "ok");
        } catch (ex) { SR.showError(ex); }
      });
    }
  });
  $("#newUser").addEventListener("click", function () { userModal(null); });
  ["q", "fRole", "fState"].forEach(function (id) { $("#" + id).addEventListener("input", function () { page = 1; render(); }); });
  SR.onChange(render); // p. ej. alguien se registra mientras el admin mira la lista
  render();
});
