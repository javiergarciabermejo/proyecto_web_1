"use strict";
/* Carga los datos de ejemplo.  Uso:  npm run seed   (borra la BD y la vuelve a crear)
   Las fechas se generan relativas a "hoy" para que la demo siempre tenga reservas próximas
   y un histórico de ~10 semanas con el que calcular las estadísticas reales. */
require("dotenv").config({ quiet: true });
process.env.TZ = process.env.TZ || "Europe/Madrid";
const bcrypt = require("bcryptjs");
const D = require("../lib/dates");
const { sequelize, User, Room, Reservation, Incident, Schedule, Closure } = require("../models");

const DEMO_PASSWORD = "demo1234";

const ROOMS = [
  ["Sala 0.01", 0, 4, ["Pizarra", "Enchufes", "Wi-Fi"], true, false, "Sala pequeña junto a la entrada, ideal para repasar en pareja o en grupos reducidos."],
  ["Sala 0.02", 0, 6, ["Pizarra", "Pantalla", "Enchufes", "Wi-Fi"], true, false, "Sala luminosa con pantalla para ensayar presentaciones en grupo."],
  ["Sala 0.03", 0, 8, ["Pizarra", "Enchufes", "Wi-Fi"], false, false, "Sala de trabajo en grupo. Actualmente cerrada por reforma del mobiliario."],
  ["Sala 1.01", 1, 4, ["Enchufes", "Wi-Fi"], true, false, "Sala silenciosa para estudio individual o en pareja."],
  ["Sala 1.02", 1, 6, ["Pizarra", "Pantalla", "Enchufes", "Wi-Fi"], true, false, "Sala equipada con pizarra y pantalla, perfecta para proyectos de grupo."],
  ["Sala 1.03", 1, 6, ["Pizarra", "Pantalla", "Enchufes", "Wi-Fi"], true, false, "Sala amplia con mucha luz natural. Una de las más reservadas del edificio."],
  ["Sala 2.01", 2, 10, ["Pizarra", "Pantalla", "Enchufes", "Wi-Fi"], true, true, "Sala grande para talleres y trabajos en grupo. Requiere aprobación del bibliotecario."],
  ["Sala 2.02", 2, 4, ["Enchufes", "Wi-Fi"], true, false, "Sala tranquila en la última planta."]
];

const USERS = [
  ["Ana Ruiz", "estudiante@ceu.es", "estudiante", true],
  ["Marta López", "gestor@ceu.es", "gestor", true],
  ["Admin StudyRoom", "admin@ceu.es", "admin", true],
  ["Carlos Pérez", "carlos.perez@ceu.es", "estudiante", true],
  ["Lucía Gómez", "lucia.gomez@ceu.es", "estudiante", true],
  ["Diego Martín", "diego.martin@ceu.es", "estudiante", false],
  ["Sara Navarro", "sara.navarro@ceu.es", "estudiante", true],
  ["Pablo Ortega", "pablo.ortega@ceu.es", "gestor", true],
  ["Elena Torres", "elena.torres@ceu.es", "estudiante", true],
  ["Hugo Sanz", "hugo.sanz@ceu.es", "estudiante", true]
];

const SCHEDULE = [
  [1, "Lunes", true, "08:00", "21:00"], [2, "Martes", true, "08:00", "21:00"], [3, "Miércoles", true, "08:00", "21:00"],
  [4, "Jueves", true, "08:00", "21:00"], [5, "Viernes", true, "08:00", "21:00"], [6, "Sábado", true, "09:00", "14:00"],
  [0, "Domingo", false, "", ""]
];

const CLOSURES = [
  ["2026-10-12", "Fiesta nacional"], ["2026-11-01", "Todos los Santos"], ["2026-12-06", "Día de la Constitución"],
  ["2026-12-08", "Inmaculada Concepción"], ["2026-12-25", "Navidad"], ["2027-01-01", "Año Nuevo"], ["2027-01-06", "Reyes"]
];

/* Generador pseudoaleatorio con semilla: la demo sale siempre igual */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

async function seed(opts = {}) {
  const rand = rng(opts.seed || 2026);
  await sequelize.sync({ force: true }); // borra y crea las tablas

  const hash = await bcrypt.hash(DEMO_PASSWORD, opts.fast ? 4 : 10);
  const rooms = await Room.bulkCreate(ROOMS.map((r) => ({
    name: r[0], floor: r[1], capacity: r[2], equipment: r[3], active: r[4], special: r[5], description: r[6]
  })));
  const users = await User.bulkCreate(USERS.map((u) => ({ name: u[0], email: u[1], passwordHash: hash, role: u[2], active: u[3] })));
  await Schedule.bulkCreate(SCHEDULE.map((s) => ({ day: s[0], name: s[1], open: s[2], from: s[3], to: s[4] })));
  await Closure.bulkCreate(CLOSURES.map((c) => ({ date: c[0], reason: c[1] })));

  const U = (i) => users[i - 1].id;
  const R = (i) => rooms[i - 1].id;
  const sched = Object.fromEntries(SCHEDULE.map((s) => [s[0], s]));
  const closed = new Set(CLOSURES.map((c) => c[0]));
  function hoursOf(date) {
    if (closed.has(date)) return null;
    const s = sched[D.parseISO(date).getDay()];
    return s[2] ? [parseInt(s[3], 10), parseInt(s[4], 10)] : null;
  }
  // mueve una reserva al siguiente día en que el edificio esté abierto en esa franja
  function fit(date, from, to, dir) {
    for (let i = 0; i < 14; i++) {
      const h = hoursOf(date);
      if (h && from >= h[0] && to <= h[1]) return date;
      date = D.addDaysISO(date, dir);
    }
    return date;
  }

  const rows = [];
  const busy = new Set();
  const key = (room, date, h) => `${room}|${date}|${h}`;
  const isFree = (room, date, from, to) => { for (let h = from; h < to; h++) if (busy.has(key(room, date, h))) return false; return true; };
  function add(u, room, date, from, to, people, status, special, reason) {
    if (status === "confirmada" || status === "pendiente") for (let h = from; h < to; h++) busy.add(key(room, date, h));
    const createdAt = D.parseISO(D.addDaysISO(date, -1 - Math.floor(rand() * 5)));
    rows.push({ UserId: u, RoomId: room, date, fromH: from, toH: to, people, status, special, reason: reason || "", createdAt, updatedAt: createdAt });
  }

  const t = D.todayISO();
  const at = (off, from, to) => fit(D.addDaysISO(t, off), from, to, off < 0 ? -1 : 1);

  // Reservas de la cuenta de estudiante de prueba (las mismas que en la práctica 3)
  add(U(1), R(6), at(1, 10, 12), 10, 12, 4, "confirmada", false, "Repaso de Sistemas Web");
  add(U(1), R(2), at(2, 16, 18), 16, 18, 5, "pendiente", true, "Ensayo de la presentación del proyecto");
  add(U(1), R(7), at(4, 9, 11), 9, 11, 8, "confirmada", true, "Taller de grupo");
  add(U(1), R(4), at(-5, 12, 13), 12, 13, 2, "confirmada", false, "");
  add(U(1), R(3), at(-7, 17, 19), 17, 19, 6, "cancelada", false, "");
  add(U(1), R(6), at(-11, 10, 12), 10, 12, 3, "confirmada", false, "");
  add(U(1), R(8), at(-13, 15, 16), 15, 16, 2, "confirmada", false, "");
  add(U(1), R(1), at(-17, 11, 13), 11, 13, 4, "confirmada", false, "");
  // Solicitudes especiales pendientes de otros alumnos (bandeja del gestor)
  add(U(4), R(1), at(1, 15, 17), 15, 17, 4, "pendiente", true, "Taller de grupo");
  add(U(5), R(5), at(2, 15, 17), 15, 17, 6, "pendiente", true, "Preparación de examen en grupo");
  add(U(7), R(8), at(3, 17, 19), 17, 19, 4, "pendiente", true, "Reunión de delegación");
  add(U(9), R(7), at(5, 15, 17), 15, 17, 3, "pendiente", true, "Tutoría colectiva");
  add(U(10), R(5), at(6, 18, 20), 18, 20, 6, "pendiente", true, "Taller de grupo");
  add(U(4), R(7), at(-3, 16, 18), 16, 18, 9, "confirmada", true, "Hackathon interno");
  add(U(5), R(5), at(-6, 15, 17), 15, 17, 5, "rechazada", true, "Reunión de grupo");

  // Uso del resto de alumnos: 10 semanas de histórico y 10 días hacia delante
  const students = [4, 5, 7, 9, 10].map(U);
  const activeRooms = ROOMS.map((r, i) => [R(i + 1), r]).filter(([, r]) => r[4]);
  for (let off = -70; off <= 10; off++) {
    const date = D.addDaysISO(t, off);
    const h = hoursOf(date);
    if (!h) continue;
    const week = Math.floor((off + 70) / 7);
    const intensity = off < 0 ? 0.22 + week * 0.03 : 0.16; // el uso sube según avanza el curso
    for (const [rid, r] of activeRooms) {
      for (let hour = h[0]; hour < h[1]; hour++) {
        const peak = hour >= 15 && hour <= 18 ? 1.5 : (hour >= 10 && hour <= 12 ? 1.2 : 0.7);
        if (rand() > intensity * peak) continue;
        const to = Math.min(hour + (rand() < 0.55 ? 2 : 1), h[1]);
        if (!isFree(rid, date, hour, to)) continue;
        const status = off < 0 && rand() < 0.09 ? "cancelada" : "confirmada";
        const u = students[Math.floor(rand() * students.length)];
        add(u, rid, date, hour, to, 1 + Math.floor(rand() * r[2]), status, r[5], r[5] ? "Trabajo en grupo" : "");
        hour = to - 1;
      }
    }
  }
  await Reservation.bulkCreate(rows);

  await Incident.bulkCreate([
    [1, 1, "Equipamiento", -12, "abierta", "El enchufe de la pared izquierda no da corriente.", ""],
    [4, 5, "Mobiliario", -11, "abierta", "Una de las sillas tiene el respaldo roto.", ""],
    [5, 7, "Equipamiento", -10, "abierta", "La pantalla no se enciende con el mando.", ""],
    [7, 1, "Limpieza", -9, "en curso", "Restos de comida en la mesa al llegar.", "Avisado al servicio de limpieza."],
    [1, 5, "Equipamiento", -8, "en curso", "El rotulador de la pizarra está seco, no hay más.", "Pendiente de reposición."],
    [9, 7, "Mobiliario", -6, "en curso", "La mesa cojea y se mueve al apoyarse.", "Técnico avisado."],
    [1, 3, "Ruido", -5, "resuelta", "Ruido constante de obras al lado de la sala.", "Obras terminadas."],
    [10, 4, "Limpieza", -4, "resuelta", "Papelera sin vaciar.", "Resuelto."]
  ].map((i) => ({ UserId: U(i[0]), RoomId: R(i[1]), type: i[2], date: D.addDaysISO(t, i[3]), estado: i[4], description: i[5], comment: i[6] })));

  return rows.length;
}

module.exports = { seed, DEMO_PASSWORD };

if (require.main === module) {
  seed()
    .then((n) => { console.log(`Base de datos creada con datos de ejemplo (${n} reservas). Contraseña de las cuentas demo: ${DEMO_PASSWORD}`); return sequelize.close(); })
    .catch((e) => { console.error("Error al cargar los datos:", e); process.exit(1); });
}
