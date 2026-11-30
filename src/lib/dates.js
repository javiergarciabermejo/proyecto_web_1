"use strict";
/* Utilidades de fechas. Trabajamos siempre con fechas "YYYY-MM-DD" en la zona horaria
   del servidor (TZ=Europe/Madrid, se fija en server.js / Dockerfile). */

const pad = (n) => String(n).padStart(2, "0");

function iso(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function parseISO(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function isValidISO(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return iso(parseISO(s)) === s; // descarta 2026-02-31 y similares
}
function today() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
function todayISO() { return iso(today()); }
function addDays(d, n) {
  const x = new Date(d.getTime());
  x.setDate(x.getDate() + n);
  return x;
}
function addDaysISO(s, n) { return iso(addDays(parseISO(s), n)); }
/** Lunes de la semana de la fecha dada */
function mondayOf(s) {
  const d = parseISO(s);
  const dow = (d.getDay() + 6) % 7;
  return iso(addDays(d, -dow));
}
/** ¿La franja (date, hora) ya ha empezado? */
function hasStarted(date, hour) {
  const t = parseISO(date);
  t.setHours(hour, 0, 0, 0);
  return t.getTime() <= Date.now();
}

module.exports = { pad, iso, parseISO, isValidISO, today, todayISO, addDays, addDaysISO, mondayOf, hasStarted };
