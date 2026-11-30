"use strict";
/* /api/rooms · consulta y gestión de salas (RF2, RF6) */
const express = require("express");
const { Op } = require("sequelize");
const { Room, Reservation, out } = require("../../models");
const { validate, rules, parseId } = require("../../lib/validators");
const { HttpError } = require("../../lib/errors");
const { requireRole } = require("../../middleware/auth");
const { ACTIVE } = require("../../lib/booking");
const D = require("../../lib/dates");
const realtime = require("../../lib/realtime");

const router = express.Router();
const EQUIPMENT = ["Pizarra", "Pantalla", "Enchufes", "Wi-Fi"];

function readRoom(body) {
  const v = validate(body, {
    name: rules.required("Introduce el nombre de la sala.", 40),
    floor: rules.intRange(0, 2, "Selecciona la planta."),
    capacity: rules.intRange(1, 30, "El aforo debe estar entre 1 y 30."),
    equipment: rules.stringList(EQUIPMENT),
    desc: rules.optional(500),
    active: rules.bool(),
    special: rules.bool(),
    img: rules.image(1024 * 1024)
  });
  return {
    name: v.name, floor: v.floor, capacity: v.capacity, equipment: v.equipment,
    description: v.desc || "Sala de estudio.", active: v.active, special: v.special, img: v.img
  };
}

async function checkName(name, id) {
  const dup = await Room.findOne({ where: { name, id: { [Op.ne]: id || 0 } } });
  if (dup) throw new HttpError(409, "Ya existe una sala con ese nombre.", { name: "Ya existe una sala con ese nombre." });
}

// GET /api/rooms
router.get("/", async (req, res) => {
  res.json((await Room.findAll({ order: [["name", "ASC"]] })).map(out.room));
});

// GET /api/rooms/:id
router.get("/:id", async (req, res) => {
  const room = await Room.findByPk(parseId(req.params.id));
  if (!room) throw new HttpError(404, "Sala no encontrada.");
  res.json(out.room(room));
});

// POST /api/rooms  (gestor) -> 201 Created
router.post("/", requireRole("gestor"), async (req, res) => {
  const data = readRoom(req.body);
  await checkName(data.name);
  const room = await Room.create(data);
  realtime.changed("rooms");
  res.status(201).location(`/api/rooms/${room.id}`).json(out.room(room));
});

// PUT /api/rooms/:id  (gestor) -> sustituye los datos de la sala
router.put("/:id", requireRole("gestor"), async (req, res) => {
  const room = await Room.findByPk(parseId(req.params.id));
  if (!room) throw new HttpError(404, "Sala no encontrada.");
  const data = readRoom(req.body);
  await checkName(data.name, room.id);
  if (!data.img) delete data.img; // si no se sube imagen nueva se mantiene la actual
  await room.update(data);
  realtime.changed("rooms");
  res.json(out.room(room));
});

// DELETE /api/rooms/:id  (gestor) -> 204 No Content
router.delete("/:id", requireRole("gestor"), async (req, res) => {
  const room = await Room.findByPk(parseId(req.params.id));
  if (!room) throw new HttpError(404, "Sala no encontrada.");
  const future = await Reservation.count({ where: { RoomId: room.id, status: ACTIVE, date: { [Op.gte]: D.todayISO() } } });
  if (future) throw new HttpError(409, `${room.name} tiene reservas futuras. Márcala como inactiva en lugar de eliminarla.`);
  await room.destroy();
  realtime.changed("rooms");
  res.status(204).end();
});

module.exports = router;
