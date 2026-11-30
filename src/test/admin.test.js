const { expect } = require("chai");
const { resetDb, loginAs } = require("./helpers");
const booking = require("../lib/booking");

describe("Gestión (RF6, RF9, RF11, RF12, RF13)", function () {
  let gestor, admin, ana;
  before(async function () {
    await resetDb();
    gestor = await loginAs("gestor@ceu.es");
    admin = await loginAs("admin@ceu.es");
    ana = await loginAs("estudiante@ceu.es");
  });

  it("RF6: el gestor crea, edita y borra una sala", async function () {
    const created = await gestor.post("/api/rooms").send({ name: "Sala 2.03", floor: 2, capacity: 5, equipment: ["Pizarra"], active: true });
    expect(created.status).to.equal(201);
    const dup = await gestor.post("/api/rooms").send({ name: "Sala 2.03", floor: 2, capacity: 5 });
    expect(dup.status).to.equal(409);
    const edited = await gestor.put(`/api/rooms/${created.body.id}`).send({ name: "Sala 2.03", floor: 2, capacity: 8, equipment: [], active: false });
    expect(edited.body.capacity).to.equal(8);
    const del = await gestor.delete(`/api/rooms/${created.body.id}`);
    expect(del.status).to.equal(204);
  });

  it("RF6: valida los datos de la sala en el servidor", async function () {
    const res = await gestor.post("/api/rooms").send({ name: "", floor: 7, capacity: 0 });
    expect(res.status).to.equal(422);
    expect(res.body.fields).to.include.keys("name", "floor", "capacity");
  });

  it("un alumno no puede crear salas (403)", async function () {
    const res = await ana.post("/api/rooms").send({ name: "Hack", floor: 0, capacity: 2 });
    expect(res.status).to.equal(403);
  });

  it("RF11: el gestor cambia el estado de una incidencia", async function () {
    const inc = await ana.post("/api/incidents").send({ room: 1, type: "Limpieza", desc: "Hay papeles por el suelo de la sala" });
    expect(inc.status).to.equal(201);
    const upd = await gestor.patch(`/api/incidents/${inc.body.id}`).send({ estado: "resuelta", comment: "Limpio" });
    expect(upd.body.estado).to.equal("resuelta");
  });

  it("RF9: el admin crea un usuario con contraseña temporal y lo bloquea", async function () {
    const res = await admin.post("/api/users").send({ name: "Nuevo Gestor", email: "nuevo@ceu.es", role: "gestor" });
    expect(res.status).to.equal(201);
    expect(res.body.tempPassword).to.have.length.greaterThan(6);
    const blk = await admin.patch(`/api/users/${res.body.user.id}`).send({ active: false });
    expect(blk.body.active).to.equal(false);
  });

  it("RF9: el admin restablece la contraseña y la nueva sirve para entrar", async function () {
    const { User } = require("../models");
    const u = await User.findOne({ where: { email: "hugo.sanz@ceu.es" } });
    const res = await admin.post(`/api/users/${u.id}/password`);
    expect(res.status).to.equal(200);
    const { app, request } = require("./helpers");
    const login = await request(app).post("/api/auth/login").send({ email: "hugo.sanz@ceu.es", password: res.body.tempPassword });
    expect(login.status).to.equal(200);
  });

  it("RF9: el admin no puede bloquearse a sí mismo", async function () {
    const me = (await admin.get("/api/auth/me")).body.user;
    const res = await admin.patch(`/api/users/${me.id}`).send({ active: false });
    expect(res.status).to.equal(409);
  });

  it("RF12: el horario rechaza una apertura posterior al cierre", async function () {
    const days = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ day: d, open: true, from: "20:00", to: "08:00" }));
    const res = await admin.put("/api/schedule").send(days);
    expect(res.status).to.equal(422);
  });

  it("RF12: un día de cierre hace que no se pueda reservar ese día", async function () {
    const date = require("./helpers").nextWeekday(20);
    await admin.post("/api/closures").send({ date, reason: "Prueba" });
    const info = await booking.openInfo(date);
    expect(info.open).to.equal(false);
  });

  it("RF13: las estadísticas se calculan con datos reales", async function () {
    const res = await admin.get("/api/stats");
    expect(res.status).to.equal(200);
    expect(res.body.weeks.length).to.be.greaterThan(4);
    expect(res.body.hours).to.have.length(13);
  });
});
