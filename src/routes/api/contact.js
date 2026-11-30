"use strict";
/* POST /api/contact · formulario de contacto (RF15). Se guarda en la BD y se avisa a los gestores. */
const express = require("express");
const { ContactMessage } = require("../../models");
const { validate, rules } = require("../../lib/validators");
const realtime = require("../../lib/realtime");

const router = express.Router();
const SUBJECTS = ["Duda sobre una reserva", "Problema técnico", "Sugerencia", "Otro"];

router.post("/", async (req, res) => {
  const v = validate(req.body, {
    nombre: rules.required("Introduce tu nombre.", 120),
    email: rules.email(),
    asunto: rules.oneOf(SUBJECTS, "Selecciona un asunto."),
    mensaje: rules.minLen(10, "Escribe un mensaje de al menos 10 caracteres.", 2000)
  });
  const m = await ContactMessage.create({ name: v.nombre, email: v.email, subject: v.asunto, message: v.mensaje });
  realtime.notifyRole("gestor", `Nuevo mensaje de contacto: «${v.asunto}».`, "");
  res.status(201).json({ id: m.id });
});

module.exports = router;
