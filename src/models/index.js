"use strict";
/* Modelos de la base de datos con Sequelize (ORM) sobre SQLite,
   siguiendo el ejemplo de login + registro de los apuntes.
   SQLite no necesita instalar un servidor: la BD es un único fichero (data/studyroom.sqlite). */
const path = require("path");
const fs = require("fs");
const { Sequelize, DataTypes } = require("sequelize");

const storage = process.env.DB_FILE || path.join(__dirname, "..", "data", "studyroom.sqlite");
if (storage !== ":memory:") fs.mkdirSync(path.dirname(storage), { recursive: true });

const sequelize = new Sequelize({ dialect: "sqlite", storage, logging: false });

const User = sequelize.define("User", {
  name: { type: DataTypes.STRING(120), allowNull: false },
  email: { type: DataTypes.STRING(120), allowNull: false, unique: true, validate: { isEmail: true } },
  passwordHash: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.ENUM("estudiante", "gestor", "admin"), allowNull: false, defaultValue: "estudiante" },
  active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
});

const Room = sequelize.define("Room", {
  name: { type: DataTypes.STRING(60), allowNull: false, unique: true },
  floor: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 0, max: 2 } },
  capacity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1, max: 30 } },
  // Guardamos el equipamiento como texto JSON; con getter/setter el resto del código trabaja con un array
  equipment: {
    type: DataTypes.TEXT, allowNull: false, defaultValue: "[]",
    get() { return JSON.parse(this.getDataValue("equipment") || "[]"); },
    set(v) { this.setDataValue("equipment", JSON.stringify(v || [])); }
  },
  description: { type: DataTypes.TEXT, allowNull: false, defaultValue: "" },
  active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  special: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, // siempre requiere aprobación
  img: { type: DataTypes.TEXT } // imagen reducida en formato data URL
});

const Reservation = sequelize.define("Reservation", {
  date: { type: DataTypes.STRING(10), allowNull: false },      // YYYY-MM-DD
  fromH: { type: DataTypes.INTEGER, allowNull: false },         // hora de inicio (8 = 08:00)
  toH: { type: DataTypes.INTEGER, allowNull: false },           // hora de fin
  people: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  status: { type: DataTypes.ENUM("confirmada", "pendiente", "cancelada", "rechazada"), allowNull: false },
  special: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  reason: { type: DataTypes.STRING(300), allowNull: false, defaultValue: "" }
}, { indexes: [{ fields: ["RoomId", "date"] }, { fields: ["UserId"] }] });

const Incident = sequelize.define("Incident", {
  type: { type: DataTypes.STRING(40), allowNull: false },
  date: { type: DataTypes.STRING(10), allowNull: false },
  estado: { type: DataTypes.ENUM("abierta", "en curso", "resuelta"), allowNull: false, defaultValue: "abierta" },
  description: { type: DataTypes.TEXT, allowNull: false },
  comment: { type: DataTypes.TEXT, allowNull: false, defaultValue: "" },
  photo: { type: DataTypes.TEXT }
});

const Schedule = sequelize.define("Schedule", {
  day: { type: DataTypes.INTEGER, primaryKey: true },  // 0 = domingo ... 6 = sábado
  name: { type: DataTypes.STRING(12), allowNull: false },
  open: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  from: { type: DataTypes.STRING(5), allowNull: false, defaultValue: "" },
  to: { type: DataTypes.STRING(5), allowNull: false, defaultValue: "" }
}, { timestamps: false });

const Closure = sequelize.define("Closure", {
  date: { type: DataTypes.STRING(10), primaryKey: true },
  reason: { type: DataTypes.STRING(120), allowNull: false }
}, { timestamps: false });

const ContactMessage = sequelize.define("ContactMessage", {
  name: { type: DataTypes.STRING(120), allowNull: false },
  email: { type: DataTypes.STRING(120), allowNull: false },
  subject: { type: DataTypes.STRING(60), allowNull: false },
  message: { type: DataTypes.TEXT, allowNull: false }
});

// Relaciones
User.hasMany(Reservation, { onDelete: "SET NULL" });
Reservation.belongsTo(User);
Room.hasMany(Reservation, { onDelete: "CASCADE" });
Reservation.belongsTo(Room);
User.hasMany(Incident, { onDelete: "SET NULL" });
Incident.belongsTo(User);
Room.hasMany(Incident, { onDelete: "SET NULL" });
Incident.belongsTo(Room);

/* Conversión al JSON que usa el front-end (no enviamos nunca el hash de la contraseña) */
const out = {
  user: (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active }),
  room: (r) => ({
    id: r.id, name: r.name, floor: r.floor, capacity: r.capacity, equipment: r.equipment,
    desc: r.description, active: r.active, special: r.special, img: r.img || null
  }),
  reservation: (b) => {
    const o = { id: b.id, user: b.UserId, room: b.RoomId, date: b.date, from: b.fromH, to: b.toH,
      people: b.people, status: b.status, special: b.special, reason: b.reason };
    if (b.User) o.userName = b.User.name;
    return o;
  },
  incident: (i, withPhoto) => {
    const o = { id: i.id, user: i.UserId, room: i.RoomId, type: i.type, date: i.date, estado: i.estado,
      desc: i.description, comment: i.comment, hasPhoto: !!i.photo };
    if (i.User) o.userName = i.User.name;
    if (withPhoto && i.photo) o.photo = i.photo;
    return o;
  },
  schedule: (s) => ({ day: s.day, name: s.name, open: s.open, from: s.from, to: s.to })
};

module.exports = { sequelize, Sequelize, User, Room, Reservation, Incident, Schedule, Closure, ContactMessage, out };
