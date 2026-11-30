"use strict";
/* /api/schedule y /api/closures · horarios del edificio y días de cierre (RF12) */
const express = require("express");
const { sequelize, Schedule, Closure, out } = require("../../models");
const { validate, rules } = require("../../lib/validators");
const { HttpError, bad } = require("../../lib/errors");
const { requireRole } = require("../../middleware/auth");
const { isValidISO } = require("../../lib/dates");
const realtime = require("../../lib/realtime");

const router = express.Router();

// GET /api/schedule
router.get("/schedule", async (req, res) => {
  res.json((await Schedule.findAll()).map(out.schedule));
});

// PUT /api/schedule (admin) -> sustituye el horario semanal completo (array de 7 días)
router.put("/schedule", requireRole("admin"), async (req, res) => {
  if (!Array.isArray(req.body) || req.body.length !== 7) throw bad("Hay que enviar el horario de los 7 días.");
  const days = req.body.map((d) => {
    const day = rules.intRange(0, 6)(d.day);
    if (day[1]) throw bad("Día no válido.");
    const open = rules.bool()(d.open)[0];
    if (!open) return { day: day[0], open: false, from: "", to: "" };
    const v = validate(d, { from: rules.time("Hora de apertura no válida."), to: rules.time("Hora de cierre no válida.") });
    if (parseInt(v.from, 10) >= parseInt(v.to, 10)) throw bad("La hora de apertura debe ser anterior a la de cierre.");
    return { day: day[0], open: true, from: v.from, to: v.to };
  });
  if (new Set(days.map((d) => d.day)).size !== 7) throw bad("Falta algún día de la semana.");
  // transacción: o se guardan los 7 días o ninguno
  await sequelize.transaction(async (transaction) => {
    for (const d of days) await Schedule.update(d, { where: { day: d.day }, transaction });
  });
  realtime.changed("schedule");
  res.json((await Schedule.findAll()).map(out.schedule));
});

// POST /api/closures (admin)
router.post("/closures", requireRole("admin"), async (req, res) => {
  const v = validate(req.body, { date: rules.date("Elige una fecha."), reason: rules.required("Indica el motivo.", 120) });
  if (await Closure.findByPk(v.date)) throw new HttpError(409, "Ya hay un cierre ese día.", { cdate: "Ya hay un cierre ese día." });
  const c = await Closure.create(v);
  realtime.changed("schedule");
  res.status(201).json({ date: c.date, reason: c.reason });
});

// DELETE /api/closures/:date (admin)
router.delete("/closures/:date", requireRole("admin"), async (req, res) => {
  if (!isValidISO(req.params.date)) throw bad("Fecha no válida.");
  const n = await Closure.destroy({ where: { date: req.params.date } });
  if (!n) throw new HttpError(404, "No hay ningún cierre ese día.");
  realtime.changed("schedule");
  res.status(204).end();
});

module.exports = router;
