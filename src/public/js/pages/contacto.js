SR.ready(function (u) {
  var $ = SR.$;
  var form = $("#contactForm");
  if (u) { form.elements.nombre.value = u.name; form.elements.email.value = u.email; }

  $("#hours").innerHTML = SR.db.schedule.map(function (s) {
    return "<li>" + s.name + ": " + (s.open ? s.from + " – " + s.to : "cerrado") + "</li>";
  }).join("");

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    $("#sent").classList.add("hidden");
    var ok = SR.validate(form, {
      nombre: SR.required("Introduce tu nombre."),
      email: SR.emailOk,
      asunto: SR.required("Selecciona un asunto."),
      mensaje: function (v) { return v.length >= 10 ? "" : "Escribe un mensaje de al menos 10 caracteres."; }
    });
    if (!ok) { return; }
    var btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      await SR.api("POST", "/api/contact", {
        nombre: form.elements.nombre.value, email: form.elements.email.value,
        asunto: form.elements.asunto.value, mensaje: form.elements.mensaje.value
      });
      form.elements.mensaje.value = "";
      form.elements.asunto.value = "";
      $("#sent").classList.remove("hidden");
      SR.toast("Mensaje enviado.", "ok");
    } catch (ex) {
      SR.showError(ex, form);
    } finally {
      btn.disabled = false;
    }
  });
});
