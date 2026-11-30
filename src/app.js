"use strict";
/* Configuración de la aplicación Express (misma estructura que express-generator).
   El servidor HTTP y Socket.IO se arrancan en bin/www. */
require("dotenv").config({ quiet: true });
process.env.TZ = process.env.TZ || "Europe/Madrid"; // las franjas horarias son las de la biblioteca

const path = require("path");
const express = require("express");
const session = require("express-session");
const SequelizeStore = require("connect-session-sequelize")(session.Store);
const morgan = require("morgan");

const { sequelize } = require("./models");
const { loadUser } = require("./middleware/auth");
const { notFound, errorHandler } = require("./lib/errors");
const logger = require("./lib/logger");
const pages = require("./routes/index");
const api = require("./routes/api");

const app = express();
const isProd = process.env.NODE_ENV === "production";

// motor de plantillas EJS
app.set("views", path.join(__dirname, "views"));
app.set("view engine", "ejs");
app.set("trust proxy", 1); // detrás de un proxy (Render, Docker con nginx...) para las cookies "secure"

// logging de peticiones con morgan: en producción solo los errores, a través de winston
if (process.env.NODE_ENV !== "test") {
  app.use(isProd
    ? morgan("common", { skip: (req, res) => res.statusCode < 400, stream: { write: (m) => logger.warn(m.trim()) } })
    : morgan("dev"));
}

app.use(express.json({ limit: "3mb" }));                   // imágenes en base64 de las salas / incidencias
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, "public")));

// Sesiones guardadas en la propia BD (con MemoryStore se perderían al reiniciar el servidor)
const store = new SequelizeStore({ db: sequelize, tableName: "Sessions" });
const sessionMiddleware = session({
  name: "studyroom.sid",
  secret: process.env.SESSION_SECRET || "cambia-esto-en-el-fichero-env",
  store,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: isProd && process.env.COOKIE_SECURE !== "false", maxAge: 1000 * 60 * 60 * 8 }
});
app.use(sessionMiddleware);
app.use(loadUser); // req.user y res.locals.user

app.use("/api", api);
app.use("/", pages.router);

app.use(notFound);
app.use(errorHandler);

app.locals.sessionMiddleware = sessionMiddleware;
app.locals.sessionStore = store;
app.locals.HOME = pages.HOME;

module.exports = app;
