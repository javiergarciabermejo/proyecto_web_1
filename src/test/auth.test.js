const { expect } = require("chai");
const { app, request, resetDb } = require("./helpers");

describe("Autenticación (RF1)", function () {
  before(resetDb);

  it("rechaza el login con una contraseña incorrecta (401)", async function () {
    const res = await request(app).post("/api/auth/login").send({ email: "estudiante@ceu.es", password: "mala" });
    expect(res.status).to.equal(401);
    expect(res.body.error).to.equal("Correo o contraseña incorrectos.");
  });

  it("no deja entrar a una cuenta bloqueada (403)", async function () {
    const res = await request(app).post("/api/auth/login").send({ email: "diego.martin@ceu.es", password: "demo1234" });
    expect(res.status).to.equal(403);
  });

  it("inicia sesión y /api/auth/me devuelve el usuario sin el hash", async function () {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/login").send({ email: "estudiante@ceu.es", password: "demo1234" });
    expect(res.status).to.equal(200);
    const me = await agent.get("/api/auth/me");
    expect(me.body.user).to.include({ email: "estudiante@ceu.es", role: "estudiante" });
    expect(me.body.user).to.not.have.property("passwordHash");
  });

  it("valida el registro en el servidor (correo que no es @ceu.es)", async function () {
    const res = await request(app).post("/api/auth/register")
      .send({ nombre: "Eva", apellidos: "Gil", email: "eva@gmail.com", password: "12345678", password2: "12345678", terms: true });
    expect(res.status).to.equal(422);
    expect(res.body.fields).to.have.property("email");
  });

  it("registra un alumno nuevo (201) y no permite repetir el correo (409)", async function () {
    const data = { nombre: "Eva", apellidos: "Gil", email: "eva.gil@ceu.es", password: "12345678", password2: "12345678", terms: true };
    const ok = await request(app).post("/api/auth/register").send(data);
    expect(ok.status).to.equal(201);
    expect(ok.body.user.role).to.equal("estudiante");
    const dup = await request(app).post("/api/auth/register").send(data);
    expect(dup.status).to.equal(409);
  });

  it("protege las páginas: sin sesión /mis-reservas redirige al login", async function () {
    const res = await request(app).get("/mis-reservas");
    expect(res.status).to.equal(302);
    expect(res.headers.location).to.match(/^\/login\?next=/);
  });

  it("responde JSON 400 si el cuerpo no es JSON válido", async function () {
    const res = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{mal json");
    expect(res.status).to.equal(400);
    expect(res.body).to.have.property("error");
  });
});
