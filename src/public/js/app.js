/* StudyRoom · lógica compartida del front-end (JS propio, sin librerías).
   Cambios respecto a la práctica 3:
   - Los datos ya no están en localStorage: se piden al servidor con fetch (GET /api/state).
   - Las acciones (reservar, cancelar, aprobar...) llaman a la API REST con SR.api().
   - Socket.IO avisa cuando otro usuario cambia algo y la página se repinta sola (tiempo real).
   - La cabecera y el menú los genera el servidor con EJS; aquí solo se les añaden los eventos. */
(function () {
  "use strict";

  var FLASH_KEY = "studyroom.flash";
  var DAY_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  var HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]; // hora de inicio de cada franja de 1 h
  var MAX_HOURS = 2;

  /* ---------------- utilidades ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function hhmm(h) { return pad(h) + ":00"; }
  function qs(name) { return new URLSearchParams(location.search).get(name); }

  /* ---------------- fechas ---------------- */
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseISO(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fmtDate(s) { var p = s.split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function fmtShort(s) { var p = s.split("-"); return p[2] + "/" + p[1]; }

  /* ---------------- comunicación con el servidor ---------------- */
  /** Llama a la API. Devuelve el JSON de la respuesta o lanza un Error con .status y .fields */
  async function api(method, url, body) {
    var opts = { method: method, headers: { Accept: "application/json" }, credentials: "same-origin" };
    if (body !== undefined) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    var res;
    try {
      res = await fetch(url, opts);
    } catch (e) {
      var netErr = new Error("No se ha podido conectar con el servidor. Comprueba tu conexión.");
      netErr.status = 0;
      throw netErr;
    }
    var data = null;
    if (res.status !== 204) { try { data = await res.json(); } catch (e) { data = null; } }
    if (!res.ok) {
      var err = new Error((data && data.error) || "Error " + res.status);
      err.status = res.status;
      err.fields = data && data.fields;
      if (res.status === 401 && method !== "POST") { // sesión caducada
        flash("Tu sesión ha caducado. Vuelve a iniciar sesión.", "bad");
        location.href = "/login?next=" + encodeURIComponent(location.pathname + location.search);
      }
      throw err;
    }
    return data;
  }

  var db = { rooms: [], schedule: [], closures: [], busy: [], reservations: [], incidents: [], users: [] };
  async function load() {
    var s = await api("GET", "/api/state");
    Object.keys(s).forEach(function (k) { db[k] = s[k]; });
    if (s.rules) { MAX_HOURS = s.rules.maxHours; }
    return db;
  }

  function byId(list, id) { return list.filter(function (x) { return String(x.id) === String(id); })[0]; }
  function room(id) { return byId(db.rooms, id); }
  function user(id) { return byId(db.users, id); }
  function resDate(b) { return b.date; }
  function incDate(i) { return i.date; }

  /* estado "efectivo": una reserva confirmada cuyo horario ya pasó se muestra como finalizada */
  function effStatus(b) {
    var end = parseISO(b.date);
    end.setHours(b.to, 0, 0, 0);
    if (b.status === "confirmada" && end.getTime() < Date.now()) { return "finalizada"; }
    return b.status;
  }
  function isFuture(b) {
    var start = parseISO(b.date);
    start.setHours(b.from, 0, 0, 0);
    return start.getTime() > Date.now();
  }

  /* ---------------- horarios y disponibilidad ----------------
     Se calcula en el navegador para pintar el calendario al instante, pero quien decide
     de verdad es el servidor: al reservar vuelve a comprobar todas las reglas. */
  function openInfo(dateISO) {
    var closure = db.closures.filter(function (c) { return c.date === dateISO; })[0];
    if (closure) { return { open: false, reason: closure.reason }; }
    var day = parseISO(dateISO).getDay();
    var s = db.schedule.filter(function (x) { return x.day === day; })[0];
    if (!s || !s.open) { return { open: false, reason: "sin apertura" }; }
    return { open: true, from: parseInt(s.from, 10), to: parseInt(s.to, 10) };
  }
  function isBusy(roomId, dateISO, hour) {
    return db.busy.some(function (b) {
      return String(b.room) === String(roomId) && b.date === dateISO && hour >= b.from && hour < b.to;
    });
  }
  /* forBooking = true: una franja que ya ha empezado hoy no se puede reservar */
  function slotState(roomId, dateISO, hour, forBooking) {
    var info = openInfo(dateISO);
    if (!info.open || hour < info.from || hour >= info.to) { return "closed"; }
    if (forBooking && dateISO === iso(today()) && hour <= new Date().getHours()) { return "closed"; }
    return isBusy(roomId, dateISO, hour) ? "busy" : "free";
  }
  function conflictsFor(roomId, dateISO, from, to) {
    for (var h = from; h < to; h++) { if (slotState(roomId, dateISO, h, true) !== "free") { return h; } }
    return -1;
  }
  function nowStatus(r) {
    if (!r.active) { return "cerrada"; }
    var st = slotState(r.id, iso(today()), new Date().getHours());
    return st === "free" ? "libre" : (st === "closed" ? "fuera" : "ocupada");
  }
  function nowBadge(r) {
    var s = nowStatus(r);
    if (s === "libre") { return '<span class="badge badge-ok">Libre ahora</span>'; }
    if (s === "ocupada") { return '<span class="badge badge-grey">Ocupada</span>'; }
    if (s === "cerrada") { return '<span class="badge badge-bad">Cerrada</span>'; }
    return '<span class="badge badge-grey">Cerrado ahora</span>';
  }
  function freeNowCount() { return db.rooms.filter(function (r) { return nowStatus(r) === "libre"; }).length; }
  function todayBookings() { var t = iso(today()); return db.busy.filter(function (b) { return b.date === t; }).length; }

  /* ---------------- sesión ---------------- */
  var ROLE_HOME = { estudiante: "/", gestor: "/gestor-salas", admin: "/admin-usuarios" };
  var current = window.SR_USER || null;
  function homeFor(u) { return u ? ROLE_HOME[u.role] : "/"; }
  function roleLabel(r) { return { estudiante: "Estudiante", gestor: "Gestor", admin: "Admin" }[r] || r; }
  function initials(name) { return name.split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase(); }
  async function logout() {
    try { await api("POST", "/api/auth/logout"); } catch (e) { /* aunque falle, salimos */ }
    flash("Has cerrado la sesión.", "");
    location.href = "/";
  }

  /* ---------------- avisos y diálogos ---------------- */
  function toast(msg, type) {
    var box = $(".toasts");
    if (!box) { box = document.createElement("div"); box.className = "toasts"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite"); document.body.appendChild(box); }
    var t = document.createElement("div");
    t.className = "toast " + (type || "");
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, 5000);
  }
  /* mensaje que se muestra en la página siguiente (tras una redirección) */
  function flash(msg, type) { try { sessionStorage.setItem(FLASH_KEY, JSON.stringify({ msg: msg, type: type })); } catch (e) { /* nada */ } }
  function showFlash() {
    try {
      var raw = sessionStorage.getItem(FLASH_KEY);
      if (!raw) { return; }
      sessionStorage.removeItem(FLASH_KEY);
      var f = JSON.parse(raw);
      toast(f.msg, f.type);
    } catch (e) { /* nada */ }
  }
  /** Muestra el error de una llamada a la API: en los campos del formulario si vienen, y siempre en un toast */
  function showError(err, form) {
    if (form && err.fields) {
      Object.keys(err.fields).forEach(function (name) {
        var input = form.elements[name];
        if (!input || !input.closest) { return; }
        var field = input.closest(".field") || input.parentNode;
        var box = $(".field-error", field);
        if (!box) { box = document.createElement("div"); box.className = "field-error"; field.appendChild(box); }
        field.classList.add("invalid");
        box.textContent = err.fields[name];
      });
    }
    toast(err.message, "bad");
  }

  function modal(opts) {
    var opener = document.activeElement;
    var back = document.createElement("div");
    back.className = "modal-back";
    var m = document.createElement("div");
    m.className = "modal";
    m.setAttribute("role", "dialog");
    m.setAttribute("aria-modal", "true");
    m.setAttribute("aria-labelledby", "modalTitle");
    m.innerHTML = '<h2 id="modalTitle">' + esc(opts.title) + "</h2>";
    var body = document.createElement("div");
    if (typeof opts.body === "string") { body.innerHTML = opts.body; } else if (opts.body) { body.appendChild(opts.body); }
    m.appendChild(body);
    var btns = document.createElement("div");
    btns.className = "btns";
    function close() {
      document.removeEventListener("keydown", onKey);
      back.remove();
      if (opener && opener.focus) { opener.focus(); } // devolvemos el foco (accesibilidad)
    }
    function onKey(e) { if (e.key === "Escape") { close(); } }
    (opts.buttons || [{ label: "Cerrar" }]).forEach(function (b) {
      var el = document.createElement("button");
      el.type = "button";
      el.className = "btn " + (b.cls || "");
      el.textContent = b.label;
      el.addEventListener("click", async function () {
        var keep = false;
        if (b.onClick) {
          el.disabled = true;
          try { keep = (await b.onClick(m, close)) === false; } finally { el.disabled = false; }
        }
        if (!keep) { close(); }
      });
      btns.appendChild(el);
    });
    m.appendChild(btns);
    back.appendChild(m);
    back.addEventListener("mousedown", function (e) { if (e.target === back) { close(); } });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(back);
    var first = $("input, select, textarea, button", m);
    if (first) { first.focus(); }
    return { close: close, el: m };
  }
  function confirmDialog(title, text, okLabel, danger) {
    return new Promise(function (resolve) {
      modal({
        title: title, body: "<p>" + esc(text) + "</p>",
        buttons: [
          { label: "Volver", onClick: function () { resolve(false); } },
          { label: okLabel || "Aceptar", cls: danger ? "btn-danger" : "btn-primary", onClick: function () { resolve(true); } }
        ]
      });
    });
  }

  /* ---------------- piezas de interfaz ---------------- */
  var FLOOR_COLORS = [["#cfdcf5", "#9db8ea"], ["#c7e6e0", "#8fcfc3"], ["#dcd3f2", "#b3a3e3"]];
  var ROOM_SVG = '<svg viewBox="0 0 100 70" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" aria-hidden="true"><rect x="20" y="22" width="60" height="22" rx="4"/><path d="M30 44v16M70 44v16M12 30v14M88 30v14"/></svg>';
  function roomImg(r, extra) {
    var c = FLOOR_COLORS[r.floor] || FLOOR_COLORS[0];
    var inner = r.img ? '<img src="' + esc(r.img) + '" alt="">' : ROOM_SVG;
    return '<div class="room-img ' + (extra || "") + '" style="--c1:' + c[0] + ";--c2:" + c[1] + '" role="img" aria-label="Imagen de ' + esc(r.name) + '">' +
      inner + '<span class="room-tag">' + esc(r.name) + "</span></div>";
  }
  function roomCard(r) {
    return '<article class="card room-card">' + roomImg(r) + '<div class="body"><div class="name">' + esc(r.name) + '</div>' +
      '<div class="muted small">Planta ' + r.floor + " · " + r.capacity + " personas</div>" +
      '<div class="small muted">' + esc(r.equipment.join(" · ")) + "</div>" +
      '<div class="foot">' + nowBadge(r) + '<a class="btn btn-sm" href="/sala?id=' + r.id + '">Ver sala</a></div></div></article>';
  }
  var STATUS_BADGE = {
    confirmada: ["badge-ok", "Confirmada"], pendiente: ["badge-warn", "Pendiente"], cancelada: ["badge-grey", "Cancelada"],
    finalizada: ["badge-blue", "Finalizada"], rechazada: ["badge-bad", "Rechazada"],
    abierta: ["badge-bad", "Abierta"], "en curso": ["badge-warn", "En curso"], resuelta: ["badge-ok", "Resuelta"],
    activa: ["badge-ok", "Activa"], cerrada: ["badge-grey", "Cerrada"], activo: ["badge-ok", "Activo"], bloqueado: ["badge-bad", "Bloqueado"]
  };
  function badge(key) { var b = STATUS_BADGE[key] || ["badge-grey", key]; return '<span class="badge ' + b[0] + '">' + b[1] + "</span>"; }

  function pager(container, total, size, cur, onChange) {
    var pages = Math.max(1, Math.ceil(total / size));
    container.innerHTML = "";
    if (pages <= 1) { return; }
    function mk(label, page, opts) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      if (opts && opts.disabled) { b.disabled = true; }
      if (opts && opts.current) { b.setAttribute("aria-current", "true"); }
      b.setAttribute("aria-label", opts && opts.aria ? opts.aria : "Página " + label);
      b.addEventListener("click", function () { onChange(page); });
      container.appendChild(b);
    }
    mk("‹", cur - 1, { disabled: cur <= 1, aria: "Página anterior" });
    for (var p = 1; p <= pages; p++) { mk(String(p), p, { current: p === cur }); }
    mk("›", cur + 1, { disabled: cur >= pages, aria: "Página siguiente" });
  }

  /* Validación en el cliente (la del servidor se hace aparte, en lib/validators.js) */
  function validate(form, rules) {
    // rules: { nombreCampo: function(valor, form) -> mensaje de error o "" }
    var ok = true, firstBad = null;
    Object.keys(rules).forEach(function (name) {
      var input = form.elements[name];
      if (!input) { return; }
      var msg = rules[name](input.type === "checkbox" ? input.checked : input.value.trim(), form);
      var field = input.closest(".field") || input.parentNode;
      var err = $(".field-error", field);
      if (!err) { err = document.createElement("div"); err.className = "field-error"; field.appendChild(err); }
      err.id = err.id || "err-" + name;
      if (msg) {
        field.classList.add("invalid"); err.textContent = msg; ok = false;
        input.setAttribute("aria-invalid", "true"); input.setAttribute("aria-describedby", err.id);
        if (!firstBad) { firstBad = input; }
      } else {
        field.classList.remove("invalid"); err.textContent = ""; input.removeAttribute("aria-invalid");
      }
    });
    if (firstBad) { firstBad.focus(); }
    return ok;
  }
  var required = function (msg) { return function (v) { return v ? "" : (msg || "Este campo es obligatorio."); }; };
  var emailOk = function (v) {
    if (!v) { return "Introduce tu correo electrónico."; }
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? "" : "El correo no tiene un formato válido.";
  };
  /* Reduce una imagen en un canvas y la devuelve como data URL (para enviarla en JSON) */
  function shrinkImage(file, maxW) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, maxW / img.width), c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        resolve(c.toDataURL("image/jpeg", 0.75));
      };
      img.onerror = function () { reject(new Error("No se ha podido leer la imagen.")); };
      img.src = URL.createObjectURL(file);
    });
  }

  /* ---------------- cabecera, menú y pie (el HTML lo genera EJS) ---------------- */
  function wireChrome() {
    var toggle = $(".menu-toggle"), nav = $("#nav");
    if (toggle && nav) {
      toggle.addEventListener("click", function () {
        var open = nav.classList.toggle("open");
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }
    $$("[data-logout]").forEach(function (b) { b.addEventListener("click", logout); });
    var prof = $("[data-profile]");
    if (prof) {
      prof.addEventListener("click", function () {
        if (!current) { location.href = "/login"; return; }
        modal({
          title: current.name, body: "<p class=\"muted\">" + esc(current.email) + " · " + roleLabel(current.role) + "</p>",
          buttons: [{ label: "Cerrar" }, { label: "Salir", cls: "btn-danger", onClick: function () { logout(); return false; } }]
        });
      });
    }
    var priv = $("[data-privacy]");
    if (priv) {
      priv.addEventListener("click", function (e) {
        e.preventDefault();
        modal({ title: "Privacidad", body: "<p>StudyRoom guarda tu nombre, tu correo universitario y tus reservas para gestionar las salas de la biblioteca. Las contraseñas se almacenan cifradas (bcrypt) y no se comparten con terceros. Los demás alumnos solo ven qué franjas están ocupadas, nunca quién las ha reservado.</p>" });
      });
    }
  }

  /* ---------------- tiempo real (Socket.IO) ---------------- */
  var listeners = [];
  var reloadTimer = null;
  /** La página registra aquí su función de repintado; se llama cuando cambian los datos en el servidor */
  function onChange(fn) { listeners.push(fn); }
  function scheduleReload(what) {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(async function () {
      try {
        await load();
        listeners.forEach(function (fn) { fn(what); });
      } catch (e) { /* el banner de conexión ya avisa */ }
    }, 250); // agrupamos varios avisos seguidos en una sola recarga
  }
  function connectSocket() {
    if (typeof io !== "function") { return; }
    var socket = io();
    var banner = $("#connBanner"), pill = $("#livePill");
    socket.on("connect", function () {
      if (banner && !banner.classList.contains("hidden")) { banner.classList.add("hidden"); scheduleReload("reconnect"); }
      if (pill) { pill.classList.remove("off"); }
    });
    socket.on("disconnect", function () {
      if (banner) { banner.classList.remove("hidden"); }
      if (pill) { pill.classList.add("off"); }
    });
    socket.on("online", function (n) { var el = $("#onlineCount"); if (el) { el.textContent = n; } });
    socket.on("changed", function (msg) { scheduleReload(msg.what); });
    socket.on("notify", function (n) { toast(n.msg, n.type); });
    SR.socket = socket;
  }

  /* ---------------- arranque ---------------- */
  var readyQueue = [], isReady = false;
  window.SR = {
    $: $, $$: $$, esc: esc, qs: qs, pad: pad, hhmm: hhmm, HOURS: HOURS, DAY_SHORT: DAY_SHORT,
    get MAX_HOURS() { return MAX_HOURS; },
    db: db, api: api, load: load, room: room, user: user,
    today: today, addDays: addDays, iso: iso, parseISO: parseISO, fmtDate: fmtDate, fmtShort: fmtShort,
    resDate: resDate, incDate: incDate, effStatus: effStatus, isFuture: isFuture,
    openInfo: openInfo, isBusy: isBusy, slotState: slotState, conflictsFor: conflictsFor,
    nowStatus: nowStatus, nowBadge: nowBadge, freeNowCount: freeNowCount, todayBookings: todayBookings,
    user_: current, logout: logout, homeFor: homeFor, roleLabel: roleLabel, initials: initials,
    toast: toast, flash: flash, showError: showError, modal: modal, confirm: confirmDialog,
    ROOM_SVG: ROOM_SVG, roomImg: roomImg, roomCard: roomCard, badge: badge, pager: pager,
    validate: validate, required: required, emailOk: emailOk, shrinkImage: shrinkImage, onChange: onChange,
    /** Ejecuta fn(usuario) cuando los datos del servidor ya están cargados */
    ready: function (fn) { if (isReady) { fn(current); } else { readyQueue.push(fn); } }
  };

  async function boot() {
    wireChrome();
    showFlash();
    connectSocket();
    try {
      await load();
    } catch (e) {
      var main = $("#main");
      if (main && e.status !== 401) {
        main.innerHTML = '<div class="card panel" style="max-width:560px;margin:40px auto;text-align:center"><h1>No se han podido cargar los datos</h1><p class="muted">' +
          esc(e.message) + '</p><button class="btn btn-primary" onclick="location.reload()">Reintentar</button></div>';
      }
      return;
    }
    isReady = true;
    readyQueue.forEach(function (fn) {
      try { fn(current); } catch (err) { console.error(err); toast("Ha ocurrido un error al mostrar la página.", "bad"); }
    });
  }
  // errores no capturados en promesas (por ejemplo, una llamada a la API dentro de un evento)
  window.addEventListener("unhandledrejection", function (e) {
    var msg = e.reason && e.reason.message ? e.reason.message : "Ha ocurrido un error inesperado.";
    toast(msg, "bad");
  });
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", boot); } else { boot(); }
})();
