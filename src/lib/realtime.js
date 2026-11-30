"use strict";
/* Tiempo real con Socket.IO (RF2 y RF14) (integrado con el login, como en el ejercicio 6 de clase).
   - El socket comparte la sesión de Express: sabemos qué usuario está conectado.
   - Cada usuario entra en las "rooms" de Socket.IO "user:<id>" y "role:<rol>" para recibir avisos dirigidos.
   - Cuando cambia algo (reservas, salas, incidencias, horarios) se emite "changed" a todos
     y el navegador pide de nuevo los datos y repinta la página sin recargarla.
   - Se mantiene un contador de personas conectadas. */
const { Server } = require("socket.io");
const { User } = require("../models");
const logger = require("./logger");

let io = null;

function attach(httpServer, sessionMiddleware) {
  io = new Server(httpServer);
  io.engine.use(sessionMiddleware); // comparte la sesión de express-session

  io.on("connection", async (socket) => {
    const uid = socket.request.session && socket.request.session.userId;
    if (uid) {
      const u = await User.findByPk(uid);
      if (u && u.active) {
        socket.join(`user:${u.id}`);
        socket.join(`role:${u.role}`);
      }
    }
    broadcastOnline();
    socket.on("disconnect", broadcastOnline);
  });
  logger.info("Socket.IO listo");
  return io;
}

function broadcastOnline() {
  if (io) io.emit("online", io.engine.clientsCount);
}

/** Avisa a todos los navegadores de que un tipo de dato ha cambiado */
function changed(what) {
  if (io) io.emit("changed", { what, at: Date.now() });
}

/** Notificación (toast) para un usuario o para todos los de un rol */
function notifyUser(userId, msg, type) { if (io && userId) io.to(`user:${userId}`).emit("notify", { msg, type: type || "" }); }
function notifyRole(role, msg, type) { if (io) io.to(`role:${role}`).emit("notify", { msg, type: type || "" }); }

/** Al cerrar sesión o bloquear una cuenta cortamos sus sockets */
function disconnectUser(userId) { if (io) io.in(`user:${userId}`).disconnectSockets(true); }

module.exports = { attach, changed, notifyUser, notifyRole, disconnectUser };
