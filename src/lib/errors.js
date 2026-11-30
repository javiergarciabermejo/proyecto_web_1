"use strict";
/* Gestión centralizada de errores (como el error handler de express-generator).
   - HttpError: error "esperado" con código HTTP y un mensaje pensado para el usuario.
   - notFound / errorHandler: últimos middlewares de app.js.
   En Express 5 las excepciones lanzadas en funciones async llegan solas a errorHandler,
   así que en las rutas basta con hacer `throw new HttpError(...)`. */
const logger = require("./logger");

class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    if (fields) this.fields = fields;
  }
}

const bad = (msg, fields) => new HttpError(422, msg, fields);

function notFound(req, res, next) {
  next(new HttpError(404, req.path.startsWith("/api/") ? "Recurso no encontrado." : "La página que buscas no existe."));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message;

  if (err.type === "entity.parse.failed") { status = 400; message = "El cuerpo de la petición no es JSON válido."; }
  else if (err.type === "entity.too.large") { status = 413; message = "Los datos enviados son demasiado grandes (máx. 3 MB)."; }
  else if (err.name === "SequelizeUniqueConstraintError") { status = 409; message = "Ya existe un registro con esos datos."; }
  else if (err.name === "SequelizeValidationError") { status = 422; message = "Algún dato no es válido: " + err.errors.map((e) => e.path).join(", "); }

  if (status >= 500) {
    logger.error(`${req.method} ${req.originalUrl} -> ${err.stack || err}`);
    message = "Ha ocurrido un error interno. Inténtalo de nuevo en unos segundos.";
  } else if (status !== 401 && status !== 404) {
    logger.warn(`${status} ${req.method} ${req.originalUrl}: ${message}`);
  }

  if (req.path.startsWith("/api/")) {
    const body = { error: message };
    if (err.fields) body.fields = err.fields;
    return res.status(status).json(body);
  }
  res.status(status).render("error", { title: "Error", status, message });
}

module.exports = { HttpError, bad, notFound, errorHandler };
