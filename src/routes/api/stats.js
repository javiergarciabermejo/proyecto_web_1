"use strict";
/* GET /api/stats?from=YYYY-MM-DD&to=YYYY-MM-DD · estadísticas de uso (RF13, admin)
   En la práctica 3 eran datos inventados; ahora se calculan con las reservas reales de la BD. */
const express = require("express");
const { Op } = require("sequelize");
const { Reservation, Room, Incident, Schedule, Closure } = require("../../models");
const { requireRole } = require("../../middleware/auth");
const { bad } = require("../../lib/errors");
const D = require("../../lib/dates");

const router = express.Router();
const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

router.get("/", requireRole("admin"), async (req, res) => {
  const t = D.todayISO();
  const from = req.query.from || D.mondayOf(D.addDaysISO(t, -7 * 7));
  const to = req.query.to || t;
  if (!D.isValidISO(from) || !D.isValidISO(to)) throw bad("Fechas no válidas.");
  if (from > to) throw bad("La fecha de inicio debe ser anterior a la de fin.");

  const [rows, rooms, schedule, closures, incidents] = await Promise.all([
    Reservation.findAll({ where: { date: { [Op.between]: [from, to] }, status: { [Op.ne]: "rechazada" } }, raw: true }),
    Room.findAll({ where: { active: true }, raw: true }),
    Schedule.findAll({ raw: true }),
    Closure.findAll({ raw: true }),
    Incident.findAll({ raw: true })
  ]);
  const sched = Object.fromEntries(schedule.map((s) => [s.day, s]));
  const closed = new Set(closures.map((c) => c.date));
  const nRooms = Math.max(1, rooms.length);

  // Horas disponibles (salas activas x horas de apertura), por semana y por franja horaria
  const weeks = {};
  const hourAvail = Object.fromEntries(HOURS.map((h) => [h, 0]));
  const hourUsed = Object.fromEntries(HOURS.map((h) => [h, 0]));
  for (let d = from; d <= to; d = D.addDaysISO(d, 1)) {
    const w = D.mondayOf(d);
    weeks[w] = weeks[w] || { start: w, bookings: 0, cancel: 0, incidents: 0, availH: 0, usedH: 0 };
    const s = sched[D.parseISO(d).getDay()];
    if (!s || !s.open || closed.has(d)) continue;
    for (let h = parseInt(s.from, 10); h < parseInt(s.to, 10); h++) {
      weeks[w].availH += nRooms;
      if (h in hourAvail) hourAvail[h] += nRooms;
    }
  }

  const perRoom = {};
  for (const b of rows) {
    const w = weeks[D.mondayOf(b.date)];
    w.bookings++;
    if (b.status === "cancelada") { w.cancel++; continue; }
    if (b.status !== "confirmada") continue;
    const hours = b.toH - b.fromH;
    w.usedH += hours;
    for (let h = b.fromH; h < b.toH; h++) if (h in hourUsed) hourUsed[h]++;
    perRoom[b.RoomId] = perRoom[b.RoomId] || { n: 0, h: 0 };
    perRoom[b.RoomId].n++;
    perRoom[b.RoomId].h += hours;
  }
  for (const i of incidents) if (i.date >= from && i.date <= to) weeks[D.mondayOf(i.date)].incidents++;

  const totalAvail = Object.values(weeks).reduce((a, w) => a + w.availH, 0) / nRooms;
  const roomName = Object.fromEntries((await Room.findAll({ raw: true })).map((r) => [r.id, r.name]));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  res.json({
    from, to,
    weeks: Object.values(weeks).map((w) => ({
      start: w.start, bookings: w.bookings, cancel: w.cancel, incidents: w.incidents, occ: pct(w.usedH, w.availH)
    })),
    hours: HOURS.map((h) => pct(hourUsed[h], hourAvail[h])),
    topRooms: Object.entries(perRoom)
      .map(([id, r]) => [roomName[id] || "(eliminada)", r.n, pct(r.h, totalAvail)])
      .sort((a, b) => b[1] - a[1]).slice(0, 5),
    openIncidents: incidents.filter((i) => i.estado !== "resuelta").length
  });
});

module.exports = router;
