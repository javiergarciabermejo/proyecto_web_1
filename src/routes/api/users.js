"use strict";
/* /api/users · gestión de usuarios por el administrador (RF9) */
const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { Op } = require("sequelize");
const { User, out } = require("../../models");
const { validate, rules, parseId } = require("../../lib/validators");
const { HttpError } = require("../../lib/errors");
const { requireRole } = require("../../middleware/auth");
const realtime = require("../../lib/realtime");

const router = express.Router();
router.use(requireRole("admin"));
const ROLES = ["estudiante", "gestor", "admin"];

async function checkEmail(email, id) {
  const dup = await User.findOne({ where: { email, id: { [Op.ne]: id || 0 } } });
  if (dup) throw new HttpError(409, "Ya existe un usuario con ese correo.", { email: "Ya existe un usuario con ese correo." });
}

// GET /api/users
router.get("/", async (req, res) => {
  res.json((await User.findAll({ order: [["id", "ASC"]] })).map(out.user));
});

// POST /api/users -> crea el usuario con una contraseña temporal que se muestra una sola vez al admin
router.post("/", async (req, res) => {
  const v = validate(req.body, { name: rules.required("Introduce el nombre.", 120), email: rules.email(), role: rules.oneOf(ROLES, "Rol no válido.") });
  await checkEmail(v.email);
  const tempPassword = crypto.randomBytes(6).toString("base64url"); // 8 caracteres
  const user = await User.create({ name: v.name, email: v.email, role: v.role, passwordHash: await bcrypt.hash(tempPassword, 10) });
  realtime.changed("users");
  res.status(201).json({ user: out.user(user), tempPassword });
});

// PATCH /api/users/:id -> cambia nombre, correo, rol o estado (activo/bloqueado)
router.patch("/:id", async (req, res) => {
  const user = await User.findByPk(parseId(req.params.id));
  if (!user) throw new HttpError(404, "Usuario no encontrado.");
  const self = user.id === req.user.id;
  const changes = {};
  if ("name" in req.body) changes.name = validate(req.body, { name: rules.required("Introduce el nombre.", 120) }).name;
  if ("email" in req.body) {
    changes.email = validate(req.body, { email: rules.email() }).email;
    await checkEmail(changes.email, user.id);
  }
  if ("role" in req.body) {
    changes.role = validate(req.body, { role: rules.oneOf(ROLES, "Rol no válido.") }).role;
    if (self && changes.role !== user.role) throw new HttpError(409, "No puedes cambiar tu propio rol.");
  }
  if ("active" in req.body) {
    changes.active = rules.bool()(req.body.active)[0];
    if (self && !changes.active) throw new HttpError(409, "No puedes bloquear tu propia cuenta.");
  }
  await user.update(changes);
  // si se bloquea o cambia de rol, sus sockets se reconectan con los permisos nuevos
  if ("active" in changes || "role" in changes) realtime.disconnectUser(user.id);
  realtime.changed("users");
  res.json(out.user(user));
});

// POST /api/users/:id/password -> el admin genera una contraseña temporal nueva (no hay envío de correos)
router.post("/:id/password", async (req, res) => {
  const user = await User.findByPk(parseId(req.params.id));
  if (!user) throw new HttpError(404, "Usuario no encontrado.");
  const tempPassword = crypto.randomBytes(6).toString("base64url");
  await user.update({ passwordHash: await bcrypt.hash(tempPassword, 10) });
  res.json({ tempPassword });
});

// DELETE /api/users/:id -> sus reservas se conservan para el histórico (UserId = NULL)
router.delete("/:id", async (req, res) => {
  const user = await User.findByPk(parseId(req.params.id));
  if (!user) throw new HttpError(404, "Usuario no encontrado.");
  if (user.id === req.user.id) throw new HttpError(409, "No puedes eliminar tu propia cuenta.");
  await user.destroy();
  realtime.disconnectUser(user.id);
  realtime.changed("users");
  res.status(204).end();
});

module.exports = router;
