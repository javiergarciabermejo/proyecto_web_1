"use strict";
/* /api/auth · registro, inicio y cierre de sesión (RF1) */
const express = require("express");
const bcrypt = require("bcryptjs");
const { User, out } = require("../../models");
const { validate, rules } = require("../../lib/validators");
const { HttpError } = require("../../lib/errors");
const realtime = require("../../lib/realtime");
const logger = require("../../lib/logger");

const router = express.Router();

/* Inicia la sesión regenerando el id (evita la fijación de sesión) */
function startSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = user.id;
      req.session.save((e) => (e ? reject(e) : resolve()));
    });
  });
}

// GET /api/auth/me -> usuario de la sesión (o null)
router.get("/me", (req, res) => {
  res.json({ user: req.user });
});

// POST /api/auth/register
router.post("/register", async (req, res) => {
  const v = validate(req.body, {
    nombre: rules.required("Introduce tu nombre.", 60),
    apellidos: rules.required("Introduce tus apellidos.", 60),
    email: rules.ceuEmail(),
    password: rules.password(),
    password2: rules.optional(72),
    terms: rules.bool()
  });
  if (v.password !== req.body.password2) throw new HttpError(422, "Las contraseñas no coinciden.", { password2: "Las contraseñas no coinciden." });
  if (!v.terms) throw new HttpError(422, "Debes aceptar las normas de uso.", { terms: "Debes aceptar las normas de uso." });
  if (await User.findOne({ where: { email: v.email } })) {
    throw new HttpError(409, "Ya existe una cuenta con ese correo.", { email: "Ya existe una cuenta con ese correo." });
  }
  const user = await User.create({
    name: `${v.nombre} ${v.apellidos}`, email: v.email, role: "estudiante",
    passwordHash: await bcrypt.hash(v.password, 10)
  });
  await startSession(req, user);
  logger.info(`Nuevo usuario registrado (id ${user.id})`);
  realtime.changed("users");
  res.status(201).json({ user: out.user(user) });
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const v = validate(req.body, { email: rules.email(), password: rules.required("Introduce tu contraseña.", 72) });
  const user = await User.findOne({ where: { email: v.email } });
  // mismo mensaje si no existe el usuario o la contraseña es incorrecta (no damos pistas)
  if (!user || !(await bcrypt.compare(v.password, user.passwordHash))) {
    logger.warn("Intento de login fallido");
    throw new HttpError(401, "Correo o contraseña incorrectos.");
  }
  if (!user.active) throw new HttpError(403, "Esta cuenta está bloqueada. Contacta con la biblioteca.");
  await startSession(req, user);
  if (req.body.remember) req.session.cookie.maxAge = 1000 * 60 * 60 * 24 * 30; // "Recordarme": 30 días
  res.json({ user: out.user(user) });
});

// POST /api/auth/logout
router.post("/logout", (req, res, next) => {
  const id = req.session.userId;
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie("studyroom.sid");
    if (id) realtime.disconnectUser(id);
    res.status(204).end();
  });
});

module.exports = router;
