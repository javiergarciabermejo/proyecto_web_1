"use strict";
/* Router de la API REST. Todas las respuestas son JSON.
   Métodos HTTP:  GET consulta · POST crea · PUT sustituye · PATCH modifica en parte · DELETE elimina */
const express = require("express");
const router = express.Router();

router.use("/auth", require("./auth"));
router.use("/state", require("./state"));
router.use("/rooms", require("./rooms"));
router.use("/reservations", require("./reservations"));
router.use("/incidents", require("./incidents"));
router.use("/users", require("./users"));
router.use("/stats", require("./stats"));
router.use("/contact", require("./contact"));
router.use("/", require("./schedule")); // /api/schedule y /api/closures

module.exports = router;
