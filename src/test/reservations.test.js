const { expect } = require("chai");
const { app, request, resetDb, loginAs, nextWeekday } = require("./helpers");
const { Room, Reservation } = require("../models");

describe("Reservas (RF3, RF4, RF5, RF7, RF10)", function () {
  let ana, carlos, gestor, room, date;

  before(async function () {
    await resetDb();
    ana = await loginAs("estudiante@ceu.es");
    // alumno recién registrado (sin reservas previas) para que no influya el límite de reservas activas
    carlos = request.agent(app);
    await carlos.post("/api/auth/register").send({ nombre: "Carlos", apellidos: "Test", email: "carlos.test@ceu.es", password: "12345678", password2: "12345678", terms: true });
    gestor = await loginAs("gestor@ceu.es");
    room = await Room.findOne({ where: { name: "Sala 1.01" } });
    date = nextWeekday(8);
    // vaciamos ese día para que los tests no dependan de los datos aleatorios
    await Reservation.destroy({ where: { date } });
  });

  const body = (extra) => Object.assign({ room: room.id, date, from: 10, to: 12, people: 2, reason: "" }, extra);

  it("crea una reserva normal confirmada (201)", async function () {
    const res = await ana.post("/api/reservations").send(body());
    expect(res.status).to.equal(201);
    expect(res.body.status).to.equal("confirmada");
  });

  it("RF5: no deja solapar otra reserva en la misma sala (409)", async function () {
    const res = await carlos.post("/api/reservations").send(body({ from: 11, to: 12 }));
    expect(res.status).to.equal(409);
  });

  it("RF5: no deja reservar más de 2 horas (422)", async function () {
    const res = await carlos.post("/api/reservations").send(body({ from: 13, to: 16 }));
    expect(res.status).to.equal(422);
    expect(res.body.error).to.contain("2 horas");
  });

  it("no deja reservar fuera del horario del edificio", async function () {
    const res = await carlos.post("/api/reservations").send(body({ from: 6, to: 7 }));
    expect(res.status).to.equal(422);
  });

  it("no deja reservar en una fecha pasada", async function () {
    const res = await carlos.post("/api/reservations").send(body({ date: "2020-01-07" }));
    expect(res.status).to.equal(422);
  });

  it("no deja superar el aforo de la sala", async function () {
    const res = await carlos.post("/api/reservations").send(body({ from: 14, to: 15, people: 99 }));
    expect(res.status).to.equal(422);
  });

  it("un gestor no puede hacer reservas (403)", async function () {
    const res = await gestor.post("/api/reservations").send(body({ from: 16, to: 17 }));
    expect(res.status).to.equal(403);
  });

  it("RF4: un alumno no puede cancelar la reserva de otro (403) pero sí la suya", async function () {
    const mine = await ana.post("/api/reservations").send(body({ from: 17, to: 18 }));
    const other = await carlos.patch(`/api/reservations/${mine.body.id}`).send({ status: "cancelada" });
    expect(other.status).to.equal(403);
    const own = await ana.patch(`/api/reservations/${mine.body.id}`).send({ status: "cancelada" });
    expect(own.status).to.equal(200);
    expect(own.body.status).to.equal("cancelada");
  });

  it("RF10: una reserva especial queda pendiente y el gestor la aprueba", async function () {
    const req = await carlos.post("/api/reservations").send(body({ from: 15, to: 16, special: true, reason: "Trabajo" }));
    expect(req.body.status).to.equal("pendiente");
    const ok = await gestor.patch(`/api/reservations/${req.body.id}`).send({ status: "confirmada" });
    expect(ok.status).to.equal(200);
    expect(ok.body.status).to.equal("confirmada");
    const again = await gestor.patch(`/api/reservations/${req.body.id}`).send({ status: "rechazada" });
    expect(again.status).to.equal(409); // ya no está pendiente
  });

  it("límite de 5 reservas activas por alumno", async function () {
    const D = require("../lib/dates");
    // 5 días laborables distintos
    const days = [];
    for (let off = 9; days.length < 5; off++) { const d = nextWeekday(off); if (!days.includes(d)) days.push(d); }
    let last;
    for (const d of days) last = await carlos.post("/api/reservations").send(body({ date: d, from: 9, to: 10 }));
    // ya tenía 1 activa (la especial aprobada): la 5ª de este bucle supera el límite
    expect(last.status).to.equal(409);
    expect(last.body.error).to.contain("reservas activas");
    expect(D.isValidISO(date)).to.equal(true);
  });

  it("/api/state no expone quién ha reservado cada franja", async function () {
    const res = await carlos.get("/api/state");
    expect(res.body.busy.length).to.be.greaterThan(0);
    expect(res.body.busy[0]).to.have.all.keys("room", "date", "from", "to");
    expect(res.body.reservations.every((b) => b.user === res.body.me.id)).to.equal(true);
  });
});
