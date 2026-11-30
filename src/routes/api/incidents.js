"use strict";
/* /api/incidents · incidencias (RF8, RF11) */
const express = require("express");
const { Incident, Room, User, out } = require("../../models");
const { validate, rules, parseId } = require("../../lib/validators");
const { HttpError } = require("../../lib/errors");
const { requireAuth, requireRole } = require("../../middleware/auth");
const D = require("../../lib/dates");
const realtime = require("../../lib/realtime");

const router = express.Router();
const TYPES = ["Equipamiento", "Mobiliario", "Limpieza", "Ruido", "Otro"];

// POST /api/incidents  (estudiante)
router.post("/", requireRole("estudiante"), async (req, res) => {
  const v = validate(req.body, {
    room: rules.intRange(1, 1e9, "Selecciona la sala."),
    type: rules.oneOf(TYPES, "Selecciona el tipo de incidencia."),
    desc: rules.minLen(10, "Describe el problema con al menos 10 caracteres.", 1000),
    photo: rules.image(2 * 1024 * 1024)
  });
  const room = await Room.findByPk(v.room);
  if (!room) throw new HttpError(404, "La sala no existe.", { room: "La sala no existe." });
  const inc = await Incident.create({
    UserId: req.user.id, RoomId: room.id, type: v.type, date: D.todayISO(), description: v.desc, photo: v.photo
  });
  realtime.changed("incidents");
  realtime.notifyRole("gestor", `Nueva incidencia #${inc.id} en ${room.name}: ${v.type}.`, "");
  res.status(201).json(out.incident(inc));
});

// GET /api/incidents/:id  (gestor, o el alumno que la creó) — incluye la foto
router.get("/:id", requireAuth, async (req, res) => {
  const inc = await Incident.findByPk(parseId(req.params.id), { include: { model: User, attributes: ["name"] } });
  if (!inc) throw new HttpError(404, "Incidencia no encontrada.");
  if (req.user.role !== "gestor" && inc.UserId !== req.user.id) throw new HttpError(403, "No puedes ver esta incidencia.");
  res.json(out.incident(inc, true));
});

// PATCH /api/incidents/:id  (gestor) { estado, comment }
router.patch("/:id", requireRole("gestor"), async (req, res) => {
  const inc = await Incident.findByPk(parseId(req.params.id), { include: Room });
  if (!inc) throw new HttpError(404, "Incidencia no encontrada.");
  const v = validate(req.body, {
    estado: rules.oneOf(["abierta", "en curso", "resuelta"], "Estado no válido."),
    comment: rules.optional(1000)
  });
  const before = inc.estado;
  await inc.update({ estado: v.estado, comment: v.comment });
  realtime.changed("incidents");
  if (before !== v.estado) {
    realtime.notifyUser(inc.UserId, `Tu incidencia #${inc.id}${inc.Room ? " en " + inc.Room.name : ""} ahora está «${v.estado}».`, v.estado === "resuelta" ? "ok" : "");
  }
  res.json(out.incident(inc));
});

module.exports = router;
