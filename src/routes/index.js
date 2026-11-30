"use strict";
/* Rutas de las páginas (vistas EJS).
   Las páginas restringidas se protegen en el servidor con pageFor(...roles):
   si no hay sesión se redirige al login y si el rol no corresponde se muestra "Sin acceso". */
const express = require("express");
const { pageFor } = require("../middleware/auth");

const router = express.Router();

const HOME = { estudiante: "/", gestor: "/gestor-salas", admin: "/admin-usuarios" };

/* [ruta, vista, título, descripción, roles permitidos (vacío = público)] */
const PAGES = [
  ["/", "index", "Inicio", "Reserva salas de estudio en la biblioteca del campus.", []],
  ["/salas", "salas", "Salas de estudio", "Listado de salas con filtros y disponibilidad en tiempo real.", []],
  ["/sala", "sala", "Detalle de sala", "Detalle y calendario de disponibilidad de la sala.", []],
  ["/acerca-de", "acerca-de", "Acerca de", "Qué es StudyRoom y quién lo ha hecho.", []],
  ["/contacto", "contacto", "Contacto", "Contacta con la biblioteca.", []],
  ["/reserva", "reserva", "Nueva reserva", "Reserva una sala de estudio.", ["estudiante"]],
  ["/mis-reservas", "mis-reservas", "Mis reservas", "Tus reservas próximas y tu historial.", ["estudiante"]],
  ["/incidencia", "incidencia", "Reportar incidencia", "Avisa de un problema en una sala.", ["estudiante"]],
  ["/gestor-salas", "gestor-salas", "Gestión de salas", "Alta, edición y baja de salas.", ["gestor"]],
  ["/gestor-reservas-especiales", "gestor-reservas-especiales", "Reservas especiales", "Aprobar o rechazar solicitudes.", ["gestor"]],
  ["/gestor-incidencias", "gestor-incidencias", "Incidencias", "Seguimiento de incidencias.", ["gestor"]],
  ["/admin-usuarios", "admin-usuarios", "Usuarios", "Gestión de usuarios y roles.", ["admin"]],
  ["/admin-horarios", "admin-horarios", "Horarios", "Horario del edificio y cierres.", ["admin"]],
  ["/admin-estadisticas", "admin-estadisticas", "Estadísticas", "Estadísticas de uso de las salas.", ["admin"]]
];

for (const [path, view, title, description, roles] of PAGES) {
  const guards = roles.length ? [pageFor(...roles)] : [];
  router.get(path, ...guards, (req, res) => {
    res.render(view, { title, description, page: path });
  });
}

/* Login y registro: si ya hay sesión no tiene sentido verlos */
function guestOnly(req, res, next) {
  if (req.user) return res.redirect(HOME[req.user.role]);
  next();
}
router.get("/login", guestOnly, (req, res) => res.render("login", { title: "Iniciar sesión", description: "Accede a tu cuenta de StudyRoom.", page: "/login" }));
router.get("/registro", guestOnly, (req, res) => res.render("registro", { title: "Crear cuenta", description: "Regístrate en StudyRoom.", page: "/registro" }));

/* Compatibilidad con los enlaces de la práctica 3 (salas.html -> /salas) */
router.get(/^\/([\w-]+)\.html$/, (req, res) => {
  const name = req.params[0];
  const qs = req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "";
  res.redirect(301, (name === "index" ? "/" : "/" + name) + qs);
});

module.exports = { router, HOME };
