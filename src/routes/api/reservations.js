"use strict";
/* /api/reservations · reservas (RF3, RF4, RF5, RF7, RF10) */
const express = require("express");
const { Reservation, Room, User, out } = require("../../models");
const { validate, rules, parseId } = require("../../lib/validators");
const { HttpError } = require("../../lib/errors");
const { requireAuth, requireRole } = require("../../middleware/auth");
const { checkReservation, roomClash } = require("../../lib/booking");
const D = require("../../lib/dates");
const realtime = require("../../lib/realtime");
const logger = require("../../lib/logger");

const router = express.Router();
const fmt = (b, room) => `${room ? room.name : "la sala"} el ${b.date.split("-").reverse().join("/")} a las ${D.pad(b.fromH)}:00`;

// POST /api/reservations  (estudiante) -> crea una reserva o una solicitud especial
router.post("/", requireRole("estudiante"), async (req, res) => {
  const v = validate(req.body, {
    room: rules.intRange(1, 1e9, "Selecciona la sala."),
    date: rules.date("Elige una fecha válida."),
    from: rules.intRange(0, 23, "Hora de inicio no válida."),
    to: rules.intRange(1, 24, "Hora de fin no válida."),
    people: rules.intRange(1, 30, "Número de personas no válido."),
    reason: rules.optional(300),
    special: rules.bool()
  });
  const { room, special } = await checkReservation(v, req.user.id);
  const b = await Reservation.create({
    UserId: req.user.id, RoomId: room.id, date: v.date, fromH: v.from, toH: v.to, people: v.people,
    reason: v.reason, special, status: special ? "pendiente" : "confirmada"
  });
  logger.info(`Reserva ${b.id} creada (${b.status})`);
  realtime.changed("reservations");
  if (special) realtime.notifyRole("gestor", `Nueva solicitud de reserva especial: ${fmt(b, room)}.`, "");
  res.status(201).location(`/api/reservations/${b.id}`).json(out.reservation(b));
});

// GET /api/reservations/:id  (dueño o gestor)
router.get("/:id", requireAuth, async (req, res) => {
  const b = await Reservation.findByPk(parseId(req.params.id), { include: { model: User, attributes: ["name"] } });
  if (!b) throw new HttpError(404, "Reserva no encontrada.");
  if (req.user.role === "estudiante" && b.UserId !== req.user.id) throw new HttpError(403, "Esa reserva no es tuya.");
  res.json(out.reservation(b));
});

/* PATCH /api/reservations/:id  { status }
   - estudiante: solo puede pasar SU reserva futura a "cancelada" (RF4)
   - gestor: aprueba ("confirmada") o rechaza ("rechazada") reservas especiales pendientes (RF10) */
router.patch("/:id", requireRole("estudiante", "gestor"), async (req, res) => {
  const b = await Reservation.findByPk(parseId(req.params.id), { include: Room });
  if (!b) throw new HttpError(404, "Reserva no encontrada.");
  const { status } = validate(req.body, { status: rules.oneOf(["cancelada", "confirmada", "rechazada"], "Estado no válido.") });

  if (req.user.role === "estudiante") {
    if (b.UserId !== req.user.id) throw new HttpError(403, "Esa reserva no es tuya.");
    if (status !== "cancelada") throw new HttpError(403, "Solo puedes cancelar tus reservas.");
    if (!["confirmada", "pendiente"].includes(b.status)) throw new HttpError(409, "Esta reserva ya no está activa.");
    if (D.hasStarted(b.date, b.fromH)) throw new HttpError(409, "Solo se pueden cancelar reservas que aún no han empezado.");
    await b.update({ status });
    realtime.changed("reservations");
    if (b.special) realtime.notifyRole("gestor", `Se ha cancelado una solicitud especial de ${fmt(b, b.Room)}.`, "");
    return res.json(out.reservation(b));
  }

  // gestor
  if (!b.special || b.status !== "pendiente") throw new HttpError(409, "Solo se pueden aprobar o rechazar reservas especiales pendientes.");
  if (status === "cancelada") throw new HttpError(422, "El gestor aprueba o rechaza; la cancelación la hace el alumno.");
  if (status === "confirmada") {
    if (D.hasStarted(b.date, b.fromH)) throw new HttpError(409, "La franja de esta solicitud ya ha pasado. Recházala.");
    const clash = await roomClash(b.RoomId, b.date, b.fromH, b.toH, b.id, ["confirmada"]);
    if (clash) throw new HttpError(409, "No se puede aprobar: la sala ya tiene otra reserva confirmada en esa franja.");
  }
  await b.update({ status });
  realtime.changed("reservations");
  realtime.notifyUser(b.UserId,
    status === "confirmada" ? `Tu reserva especial de ${fmt(b, b.Room)} ha sido aprobada.` : `Tu reserva especial de ${fmt(b, b.Room)} ha sido rechazada.`,
    status === "confirmada" ? "ok" : "bad");
  res.json(out.reservation(b));
});

module.exports = router;
