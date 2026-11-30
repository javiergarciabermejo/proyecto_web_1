"use strict";
/* Reglas de negocio de las reservas (RF3, RF5, RF10 y horarios de RF12).
   Están en un módulo aparte porque se usan al crear una reserva y al aprobar una
   reserva especial, y así se pueden probar con Mocha sin levantar el servidor. */
const { Op } = require("sequelize");
const { Room, Reservation, Schedule, Closure } = require("../models");
const D = require("./dates");
const { HttpError, bad } = require("./errors");

const MAX_HOURS = 2;        // RF5: máximo 2 horas por reserva
const MAX_DAYS_AHEAD = 60;  // no se reserva con más de 60 días de antelación
const MAX_ACTIVE = 5;       // máximo de reservas futuras activas por alumno
const ACTIVE = ["confirmada", "pendiente"];

async function openInfo(date) {
  const closure = await Closure.findByPk(date);
  if (closure) return { open: false, reason: closure.reason };
  const s = await Schedule.findByPk(D.parseISO(date).getDay());
  if (!s || !s.open) return { open: false, reason: "sin apertura" };
  return { open: true, from: parseInt(s.from, 10), to: parseInt(s.to, 10) };
}

/** Primera reserva activa de la sala que se solapa con la franja [from, to) */
function roomClash(roomId, date, from, to, ignoreId, statuses = ACTIVE) {
  return Reservation.findOne({
    where: {
      RoomId: roomId, date, status: statuses,
      id: { [Op.ne]: ignoreId || 0 },
      fromH: { [Op.lt]: to }, toH: { [Op.gt]: from }
    }
  });
}

/** Comprueba todas las reglas de una reserva nueva. Si algo falla lanza un HttpError. */
async function checkReservation(v, userId) {
  const room = await Room.findByPk(v.room);
  if (!room) throw new HttpError(404, "La sala no existe.");
  if (!room.active) throw bad("Esta sala está cerrada temporalmente y no se puede reservar.", { room: "Sala cerrada." });

  const t = D.todayISO();
  if (v.date < t) throw bad("No puedes reservar en una fecha pasada.", { date: "Fecha pasada." });
  if (v.date > D.addDaysISO(t, MAX_DAYS_AHEAD)) {
    throw bad(`Solo se puede reservar con ${MAX_DAYS_AHEAD} días de antelación como máximo.`, { date: "Demasiado lejos." });
  }
  const info = await openInfo(v.date);
  if (!info.open) throw bad(`El edificio está cerrado ese día (${info.reason}). Elige otra fecha.`, { date: "Edificio cerrado." });
  if (v.to <= v.from) throw bad("La hora de fin debe ser posterior a la de inicio.", { to: "Hora de fin no válida." });
  if (v.to - v.from > MAX_HOURS) throw bad(`Una reserva no puede superar las ${MAX_HOURS} horas.`, { to: `Máximo ${MAX_HOURS} h.` });
  if (v.from < info.from || v.to > info.to) {
    throw bad(`La franja está fuera del horario de apertura (${D.pad(info.from)}:00 – ${D.pad(info.to)}:00).`, { from: "Fuera de horario." });
  }
  if (D.hasStarted(v.date, v.from)) throw bad("Esa hora ya ha comenzado. Elige una franja posterior.", { from: "Hora pasada." });
  if (v.people > room.capacity) throw bad(`La sala admite como máximo ${room.capacity} personas.`, { people: "Supera el aforo." });

  // RF5: no se puede solapar con otra reserva de la misma sala
  const clash = await roomClash(room.id, v.date, v.from, v.to);
  if (clash) {
    throw new HttpError(409, `La sala ya está reservada en esa franja (${D.pad(Math.max(clash.fromH, v.from))}:00). Elige otra.`);
  }
  // Un alumno no puede estar en dos salas a la vez
  const mine = await Reservation.findOne({
    where: { UserId: userId, date: v.date, status: ACTIVE, fromH: { [Op.lt]: v.to }, toH: { [Op.gt]: v.from } },
    include: Room
  });
  if (mine) throw new HttpError(409, `Ya tienes otra reserva a esa hora (${mine.Room ? mine.Room.name : "otra sala"}).`);

  const active = await Reservation.count({ where: { UserId: userId, status: ACTIVE, date: { [Op.gte]: t } } });
  if (active >= MAX_ACTIVE) throw new HttpError(409, `Ya tienes ${MAX_ACTIVE} reservas activas. Cancela alguna antes de hacer otra.`);

  return { room, special: room.special || !!v.special };
}

module.exports = { MAX_HOURS, MAX_DAYS_AHEAD, MAX_ACTIVE, ACTIVE, openInfo, roomClash, checkReservation };
