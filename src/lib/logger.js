"use strict";
/* Logger con winston (visto en clase).
   - logs/error.log: solo errores
   - logs/combined.log: todo desde nivel info
   - En desarrollo además se muestra por consola.
   No registramos datos sensibles (contraseñas, correos completos...). */
const path = require("path");
const winston = require("winston");

const dir = path.join(__dirname, "..", "logs");

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || "info",
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  defaultMeta: { service: "studyroom" },
  transports: [
    new winston.transports.File({ filename: path.join(dir, "error.log"), level: "error" }),
    new winston.transports.File({ filename: path.join(dir, "combined.log") })
  ]
});

if (process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test") {
  logger.add(new winston.transports.Console({ format: winston.format.simple() }));
}
if (process.env.NODE_ENV === "test") logger.silent = true;

module.exports = logger;
