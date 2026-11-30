/* Configuración común de los tests: BD temporal aparte para no tocar la de desarrollo */
const path = require("path");
const os = require("os");
const fs = require("fs");
process.env.NODE_ENV = "test";
process.env.TZ = "Europe/Madrid";
process.env.DB_FILE = path.join(os.tmpdir(), `studyroom-test-${process.pid}.sqlite`);
process.on("exit", () => { try { fs.unlinkSync(process.env.DB_FILE); } catch (e) { /* nada */ } });
