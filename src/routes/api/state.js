"use strict";
/* GET /api/state · todos los datos que necesita el front-end de una vez.
   Lo que se devuelve depende del rol (cada uno solo ve lo que le corresponde):
   - todos: salas, horarios, cierres y la ocupación (franjas ocupadas, SIN datos de quién reservó)
   - estudiante: sus reservas e incidencias
   - gestor: reservas especiales (últimos 30 días y futuras) e incidencias de todos (con el nombre del alumno)
   - admin: usuarios e incidencias */
const express = require("express");
const { Op } = require("sequelize");
const { Room, Reservation, Incident, Schedule, Closure, User, out } = require("../../models");
const D = require("../../lib/dates");
const { ACTIVE, MAX_HOURS, MAX_DAYS_AHEAD } = require("../../lib/booking");

const router = express.Router();
const withName = { model: User, attributes: ["id", "name"] };

router.get("/", async (req, res) => {
  const u = req.user;
  const t = D.todayISO();
  const [rooms, schedule, closures, busy] = await Promise.all([
    Room.findAll({ order: [["name", "ASC"]] }),
    Schedule.findAll(),
    Closure.findAll({ order: [["date", "ASC"]] }),
    Reservation.findAll({
      attributes: ["RoomId", "date", "fromH", "toH"],
      where: { status: ACTIVE, date: { [Op.between]: [t, D.addDaysISO(t, MAX_DAYS_AHEAD + 1)] } },
      raw: true
    })
  ]);

  const state = {
    me: u,
    now: Date.now(),
    rules: { maxHours: MAX_HOURS, maxDaysAhead: MAX_DAYS_AHEAD },
    rooms: rooms.map(out.room),
    schedule: schedule.map(out.schedule).sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7)), // de lunes a domingo
    closures: closures.map((c) => ({ date: c.date, reason: c.reason })),
    busy: busy.map((b) => ({ room: b.RoomId, date: b.date, from: b.fromH, to: b.toH })),
    reservations: [],
    incidents: [],
    users: []
  };

  if (u && u.role === "estudiante") {
    state.reservations = (await Reservation.findAll({ where: { UserId: u.id } })).map(out.reservation);
    state.incidents = (await Incident.findAll({ where: { UserId: u.id }, order: [["id", "DESC"]] })).map((i) => out.incident(i));
  }
  if (u && u.role === "gestor") {
    state.reservations = (await Reservation.findAll({ where: { special: true, date: { [Op.gte]: D.addDaysISO(t, -30) } }, include: withName, order: [["date", "ASC"], ["fromH", "ASC"]] })).map(out.reservation);
    state.incidents = (await Incident.findAll({ include: withName, order: [["id", "ASC"]] })).map((i) => out.incident(i));
  }
  if (u && u.role === "admin") {
    state.users = (await User.findAll({ order: [["id", "ASC"]] })).map(out.user);
    state.incidents = (await Incident.findAll({ attributes: ["id", "estado"] })).map((i) => ({ id: i.id, estado: i.estado }));
  }
  res.json(state);
});

module.exports = router;
