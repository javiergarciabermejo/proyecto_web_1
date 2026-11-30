SR.ready(function () {
  var $ = SR.$;
  $("#authImg").innerHTML = SR.ROOM_SVG;
  var form = $("#regForm"), btn = form.querySelector("button[type=submit]");

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    // 1) validación en el cliente: respuesta inmediata al usuario
    var ok = SR.validate(form, {
      nombre: SR.required("Introduce tu nombre."),
      apellidos: SR.required("Introduce tus apellidos."),
      email: function (v) {
        var m = SR.emailOk(v);
        if (m) { return m; }
        return /@([\w-]+\.)*ceu\.es$/i.test(v) ? "" : "Usa tu correo universitario (acaba en @ceu.es).";
      },
      password: function (v) { return v.length >= 8 ? "" : "La contraseña debe tener al menos 8 caracteres."; },
      password2: function (v, f) { return v === f.elements.password.value ? "" : "Las contraseñas no coinciden."; },
      terms: function (v) { return v ? "" : "Debes aceptar las normas de uso."; }
    });
    if (!ok) { return; }
    // 2) el servidor vuelve a validar todo (y comprueba que el correo no esté ya registrado)
    btn.disabled = true;
    var f = form.elements;
    try {
      await SR.api("POST", "/api/auth/register", {
        nombre: f.nombre.value, apellidos: f.apellidos.value, email: f.email.value,
        password: f.password.value, password2: f.password2.value, terms: f.terms.checked
      });
      SR.flash("Cuenta creada. ¡Bienvenido/a, " + f.nombre.value.trim() + "!", "ok");
      location.href = "/";
    } catch (ex) {
      SR.showError(ex, form);
      btn.disabled = false;
    }
  });
});
