"use strict";
/* Autenticación y autorización.
   La sesión solo guarda el id del usuario. En cada petición lo leemos de la BD para que,
   si un administrador lo bloquea o le cambia el rol, el cambio sea inmediato.
   El usuario se deja en req.user y en res.locals.user (disponible en las vistas EJS). */
const { User, out } = require("../models");
const { HttpError } = require("../lib/errors");

async function loadUser(req, res, next) {
  req.user = null;
  const id = req.session && req.session.userId;
  if (id) {
    const u = await User.findByPk(id);
    if (u && u.active) req.user = out.user(u);
    else delete req.session.userId; // borrado o bloqueado: sesión invalidada
  }
  res.locals.user = req.user;
  next();
}

/* ---- para la API (responde JSON) ---- */
function requireAuth(req, res, next) {
  if (!req.user) return next(new HttpError(401, "Inicia sesión para continuar."));
  next();
}
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(new HttpError(401, "Inicia sesión para continuar."));
  if (!roles.includes(req.user.role)) return next(new HttpError(403, "Tu rol no tiene permiso para hacer esta operación."));
  next();
};

/* ---- para las páginas (redirige al login, como la "página restringida" de la demo de clase) ---- */
const pageFor = (...roles) => (req, res, next) => {
  if (!req.user) return res.redirect("/login?next=" + encodeURIComponent(req.originalUrl));
  if (roles.length && !roles.includes(req.user.role)) {
    return res.status(403).render("error", { title: "Sin acceso", status: 403, message: "Tu rol no puede ver esta página." });
  }
  next();
};

module.exports = { loadUser, requireAuth, requireRole, pageFor };
