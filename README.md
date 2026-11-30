# StudyRoom

Aplicación web para **reservar las salas de estudio de la biblioteca del campus**.
Proyecto final de **Sistemas Web I**, Grado en Ingeniería de Sistemas de Información, Universidad CEU San Pablo, curso 2026/27.

## Miembros del proyecto

| Nombre | Parte principal |
|---|---|
| Aitor Alava | Back-end: API de reservas y reglas de negocio |
| Pedro Jalvo | Base de datos (Sequelize) y datos de ejemplo |
| Manuel Tabasco | Front-end: adaptación de la P3 a la API y tiempo real |
| Javier Fernández del Vallado | Login, registro, sesiones y gestión de usuarios |
| Javier García-Bermejo | Tests, Docker, documentación y presentación |

## Información breve

StudyRoom deja a los estudiantes ver qué salas están libres **en tiempo real**, reservar franjas de 1 o 2 horas, pedir reservas especiales y avisar de incidencias.
El personal de la biblioteca (rol **gestor**) gestiona las salas, aprueba o rechaza las reservas especiales y atiende las incidencias.
El **administrador** gestiona los usuarios, el horario del edificio y los días de cierre, y consulta las estadísticas de uso.

Partimos del prototipo de la práctica 3 (HTML + CSS + JS propios, datos en `localStorage`) y le hemos añadido el back-end:

- **Node.js + Express 5** con la estructura de `express-generator` (`app.js`, `bin/www`, `routes/`, `views/`, `public/`).
- **Vistas EJS** con cabecera y pie comunes (`views/partials`) y páginas protegidas por rol en el servidor.
- **API REST** en `/api` con los métodos HTTP adecuados (GET, POST, PUT, PATCH, DELETE) y códigos de estado (200, 201, 204, 400, 401, 403, 404, 409, 422, 500).
- **Base de datos SQLite con Sequelize** (usuarios, salas, reservas, incidencias, horarios, cierres, mensajes de contacto y sesiones).
- **Login y registro** con `express-session` y contraseñas cifradas con `bcryptjs`.
- **Tiempo real con Socket.IO**: la disponibilidad se actualiza sola en todas las pantallas abiertas, el gestor recibe al momento las solicitudes nuevas y el alumno recibe un aviso cuando le aprueban o rechazan una reserva. En la cabecera se ve cuánta gente está conectada.
- **Validación en el cliente y en el servidor** de todos los formularios.
- **Errores**: manejador central en Express, mensajes claros al usuario (toasts y errores por campo) y logs con **morgan** y **winston**.
- **Tests** con **Mocha + Chai** (28 pruebas de la API).
- Extras: diseño **responsive**, **accesibilidad**, **Docker**.

La documentación está en la carpeta [`docs/`](docs): documento inicial, documento de diseño, manual de uso y la presentación, cada uno en PDF. Las entregas de las partes 1, 2 y 3 están en [`docs/entregas-anteriores/`](docs/entregas-anteriores).

## Estructura del repositorio

```
.
├── README.md
├── docker-compose.yml
├── docs/                      Documentación en PDF y entregas anteriores
└── src/                       Proyecto Node.js
    ├── app.js                 Configuración de Express (middlewares, sesiones, rutas, errores)
    ├── bin/www                Arranque del servidor HTTP + Socket.IO
    ├── models/index.js        Modelos Sequelize y relaciones
    ├── routes/index.js        Páginas (vistas EJS) y protección por rol
    ├── routes/api/*.js        API REST (auth, state, rooms, reservations, incidents, users, schedule, stats, contact)
    ├── middleware/auth.js     Usuario de la sesión, requireRole, pageFor
    ├── lib/                   Reglas de reservas, validadores, errores, tiempo real, logger, fechas
    ├── seeders/seed.js        Datos de ejemplo
    ├── views/                 Plantillas EJS
    ├── public/                CSS y JS del cliente (de la P3, adaptados a la API)
    ├── test/                  Tests con Mocha + Chai + supertest
    └── Dockerfile
```

## Requisitos

- **Node.js 20 o superior** (probado con Node 22 LTS) y npm.
- No hace falta instalar ninguna base de datos: SQLite es un fichero que se crea solo.
- Opcional: Docker Desktop para la ejecución con contenedores.

## Ejecución en local

```bash
cd src
npm install
cp .env.example .env      # y cambia SESSION_SECRET
npm start                  # o "npm run dev" para que se reinicie al guardar
```

Abre <http://localhost:3000>.
La primera vez que arranca, si la base de datos está vacía, se cargan los datos de ejemplo automáticamente.
Para volver a dejarlos como al principio: `npm run seed`.

### Cuentas de prueba

Todas con la contraseña **`demo1234`** (en el login hay botones para entrar con un clic):

| Rol | Correo |
|---|---|
| Estudiante | `estudiante@ceu.es` |
| Gestor (bibliotecario) | `gestor@ceu.es` |
| Administrador | `admin@ceu.es` |

También se puede crear una cuenta de estudiante en `/registro` (con un correo `@ceu.es`).

**Para ver el tiempo real**: abre dos navegadores (o uno normal y otro en incógnito), entra con el estudiante en uno y con el gestor en otro. Haz una reserva en la Sala 2.01 (requiere aprobación): al gestor le aparece la solicitud al instante y, al aprobarla, el alumno recibe el aviso.

### Tests

```bash
cd src
npm test
```

Usan una base de datos temporal aparte, así que no tocan los datos de desarrollo.

## Despliegue

### Con Docker

```bash
docker compose up --build
```

Abre <http://localhost:3000>. La base de datos y los logs se guardan en volúmenes de Docker (`studyroom-data` y `studyroom-logs`), así que no se pierden al parar o recrear el contenedor.
Para producción define una `SESSION_SECRET` propia: `SESSION_SECRET=mi-secreto docker compose up --build`.

### En la nube (preparado, no desplegado)

El `Dockerfile` sirve tal cual para servicios como **Render** o **Railway**:

1. Crear un *Web Service* a partir del repositorio, con *Root Directory* `src` y entorno Docker.
2. Variables de entorno: `SESSION_SECRET` (aleatoria) y `NODE_ENV=production`.
3. Añadir un disco persistente montado en `/app/data`; si no, la base de datos se borra en cada despliegue.

No lo hemos dejado desplegado porque los planes gratuitos no tienen disco persistente (SQLite perdería los datos) y se duermen tras unos minutos sin uso, lo que corta las conexiones de Socket.IO. Está explicado en el documento inicial.

## Variables de entorno

| Variable | Por defecto | Para qué sirve |
|---|---|---|
| `PORT` | `3000` | Puerto del servidor |
| `NODE_ENV` | `development` | `production` activa la cookie *secure* y los logs reducidos |
| `SESSION_SECRET` | (de ejemplo) | Firma de la cookie de sesión. **Cámbiala** |
| `DB_FILE` | `src/data/studyroom.sqlite` | Ruta del fichero SQLite |
| `TZ` | `Europe/Madrid` | Zona horaria de las franjas de reserva |
| `LOG_LEVEL` | `info` | Nivel de log de winston |
| `COOKIE_SECURE` | — | `false` para probar `production` sin HTTPS |

## Resumen de la API

| Método | Ruta | Quién | Qué hace |
|---|---|---|---|
| POST | `/api/auth/register` | invitado | Registro de estudiante |
| POST | `/api/auth/login` · `/api/auth/logout` | todos | Inicio / cierre de sesión |
| GET | `/api/auth/me` | todos | Usuario de la sesión |
| GET | `/api/state` | todos | Datos para la interfaz (según el rol) |
| GET | `/api/rooms` · `/api/rooms/:id` | todos | Salas |
| POST · PUT · DELETE | `/api/rooms[/:id]` | gestor | Alta, edición y baja de salas |
| POST | `/api/reservations` | estudiante | Reservar o solicitar reserva especial |
| PATCH | `/api/reservations/:id` | estudiante / gestor | Cancelar · aprobar / rechazar |
| POST | `/api/incidents` | estudiante | Reportar incidencia (con foto opcional) |
| GET · PATCH | `/api/incidents/:id` | gestor | Ver / actualizar incidencia |
| GET · POST · PATCH · DELETE | `/api/users[/:id]` | admin | Gestión de usuarios |
| POST | `/api/users/:id/password` | admin | Generar contraseña temporal |
| GET · PUT | `/api/schedule` | admin (PUT) | Horario semanal |
| POST · DELETE | `/api/closures[/:fecha]` | admin | Días de cierre |
| GET | `/api/stats?from&to` | admin | Estadísticas de uso |
| POST | `/api/contact` | todos | Formulario de contacto |

Eventos de Socket.IO (servidor → cliente): `changed` (algo ha cambiado, el cliente vuelve a pedir los datos), `notify` (aviso para un usuario o un rol) y `online` (número de personas conectadas).
