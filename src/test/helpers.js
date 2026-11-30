const request = require("supertest");
const app = require("../app");
const { seed } = require("../seeders/seed");

/** Vuelve a cargar los datos de ejemplo antes de cada bloque de tests */
async function resetDb() {
  await seed({ fast: true });
  await app.locals.sessionStore.sync();
}

/** Devuelve un "agente" de supertest que guarda la cookie de sesión */
async function loginAs(email) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ email, password: "demo1234" });
  if (res.status !== 200) throw new Error(`Login fallido para ${email}: ${res.status}`);
  return agent;
}

/** Siguiente día abierto (lunes a viernes, sin cierres) a partir de mañana */
function nextWeekday(offset = 1) {
  const D = require("../lib/dates");
  let d = D.addDaysISO(D.todayISO(), offset);
  while ([0, 6].includes(D.parseISO(d).getDay()) || ["2026-12-08", "2026-12-25", "2027-01-01", "2027-01-06"].includes(d)) d = D.addDaysISO(d, 1);
  return d;
}

module.exports = { app, request, resetDb, loginAs, nextWeekday };
