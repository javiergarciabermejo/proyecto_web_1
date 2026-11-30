SR.ready(function () {
  var $ = SR.$;
  var next = SR.qs("next");
  var safeNext = next && /^\/[\w\-\/]*(\?[\w=&%.\-]*)?$/.test(next) && next.indexOf("//") === -1 ? next : null;

  $("#authImg").innerHTML = SR.ROOM_SVG;
  var form = $("#loginForm"), err = $("#loginError"), btn = form.querySelector("button[type=submit]");

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    err.classList.add("hidden");
    var ok = SR.validate(form, {
      email: SR.emailOk,
      password: SR.required("Introduce tu contraseña.")
    });
    if (!ok) { return; }
    btn.disabled = true;
    try {
      var res = await SR.api("POST", "/api/auth/login", {
        email: form.elements.email.value.trim(), password: form.elements.password.value, remember: form.elements.remember.checked
      });
      SR.flash("Hola, " + res.user.name.split(" ")[0] + ". Has iniciado sesión.", "ok");
      location.href = safeNext && res.user.role === "estudiante" ? safeNext : SR.homeFor(res.user);
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.remove("hidden");
      btn.disabled = false;
    }
  });

  SR.$$("[data-demo]").forEach(function (b) {
    b.addEventListener("click", function () {
      form.elements.email.value = b.getAttribute("data-demo");
      form.elements.password.value = "demo1234";
      form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true }));
    });
  });
  $("#forgot").addEventListener("click", function () {
    SR.modal({ title: "Recuperar contraseña", body: "<p>De momento la recuperación por correo no está disponible. Pide en el mostrador de la biblioteca que un administrador te genere una contraseña temporal nueva.</p>" });
  });
});
