"use strict";
/* Validación en servidor. Nunca nos fiamos de lo que llega del navegador:
   aunque el front-end ya valida, cualquiera puede llamar a la API con curl o Postman.
   validate(body, rules) devuelve los valores limpios o lanza un 422 con el error de cada campo. */
const { bad } = require("./errors");
const { isValidISO } = require("./dates");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CEU_RE = /@([\w-]+\.)*ceu\.es$/i;

const str = (v) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
const int = (v) => (typeof v === "number" ? v : /^-?\d+$/.test(str(v)) ? parseInt(v, 10) : NaN);

/* Reglas: cada regla recibe el valor y devuelve [valorLimpio, mensajeError|""] */
const rules = {
  required: (msg, max = 200) => (v) => {
    const s = str(v);
    if (!s) return [s, msg || "Este campo es obligatorio."];
    if (s.length > max) return [s, `Máximo ${max} caracteres.`];
    return [s, ""];
  },
  optional: (max = 500) => (v) => { const s = str(v); return [s, s.length > max ? `Máximo ${max} caracteres.` : ""]; },
  minLen: (n, msg, max = 2000) => (v) => {
    const s = str(v);
    if (s.length < n) return [s, msg];
    return [s, s.length > max ? `Máximo ${max} caracteres.` : ""];
  },
  email: () => (v) => {
    const s = str(v).toLowerCase();
    if (!s) return [s, "Introduce el correo electrónico."];
    if (s.length > 120 || !EMAIL_RE.test(s)) return [s, "El correo no tiene un formato válido."];
    return [s, ""];
  },
  ceuEmail: () => (v) => {
    const [s, e] = rules.email()(v);
    if (e) return [s, e];
    return [s, CEU_RE.test(s) ? "" : "Usa tu correo universitario (acaba en @ceu.es)."];
  },
  password: () => (v) => {
    const s = typeof v === "string" ? v : "";
    if (s.length < 8) return [s, "La contraseña debe tener al menos 8 caracteres."];
    if (s.length > 72) return [s, "La contraseña no puede superar los 72 caracteres."];
    return [s, ""];
  },
  intRange: (min, max, msg) => (v) => {
    const n = int(v);
    return [n, Number.isInteger(n) && n >= min && n <= max ? "" : msg || `Debe ser un número entre ${min} y ${max}.`];
  },
  oneOf: (list, msg) => (v) => { const s = str(v); return [s, list.includes(s) ? "" : msg || "Valor no permitido."]; },
  bool: () => (v) => [v === true || v === "true" || v === 1 || v === "1" || v === "on", ""],
  date: (msg) => (v) => {
    const s = str(v);
    return [s, isValidISO(s) ? "" : msg || "La fecha no es válida."];
  },
  time: (msg) => (v) => { const s = str(v); return [s, /^([01]\d|2[0-3]):00$/.test(s) ? "" : msg || "Hora no válida (formato HH:00)."]; },
  stringList: (allowed) => (v) => {
    const arr = Array.isArray(v) ? v.map(str) : [];
    const okList = arr.filter((x) => allowed.includes(x));
    return [Array.from(new Set(okList)), okList.length === arr.length ? "" : "Contiene valores no permitidos."];
  },
  image: (maxBytes) => (v) => {
    if (v == null || v === "") return [null, ""];
    if (typeof v !== "string" || !/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)) return [null, "El archivo debe ser una imagen (PNG, JPG, WEBP o GIF)."];
    const bytes = Math.floor((v.length - v.indexOf(",") - 1) * 3 / 4);
    return [v, bytes > maxBytes ? `La imagen no puede superar los ${Math.round(maxBytes / 1024 / 1024)} MB.` : ""];
  }
};

function validate(body, schema) {
  const src = body && typeof body === "object" ? body : {};
  const out = {}, fields = {};
  for (const [name, rule] of Object.entries(schema)) {
    const [val, err] = rule(src[name]);
    out[name] = val;
    if (err) fields[name] = err;
  }
  const keys = Object.keys(fields);
  if (keys.length) throw bad(fields[keys[0]], fields);
  return out;
}

const parseId = (v) => {
  const n = int(v);
  if (!Number.isInteger(n) || n < 1) throw bad("Identificador no válido.");
  return n;
};

module.exports = { validate, rules, parseId, EMAIL_RE, CEU_RE };
