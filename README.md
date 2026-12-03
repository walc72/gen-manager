# GesJet (nuevo)

MVP de reemplazo del GesJet en ScriptCase: maestros (clientes, equipos, técnicos), Planilla de GG con checklist configurable, firmas y fotos, uso **sin señal** (PWA + cola de envíos) y vista imprimible a PDF.

## Correr

```
npm install
npm run build && npm start     # http://localhost:3000
```

La primera vez crea `data/pg` (Postgres embebido, PGlite) aplicando `db/schema.sql`, que incluye el checklist actual. Para empezar de cero, borrar la carpeta `data/`.

Chequeos: `node lib/planilla.check.ts`, `node lib/clave.check.ts`, `node lib/csv.check.ts`

## Usuarios y acceso

Todo pide sesión salvo `/login`. El primer usuario (o recuperar una contraseña) se hace por consola, **con la app detenida**:

```
node scripts/usuario.ts <login> GERENCIA "Nombre Apellido"
```

Después GERENCIA crea el resto en **Usuarios** (mismo login = cambiar rol o contraseña; también se desactivan desde ahí).

| Rol | Puede |
|---|---|
| GERENCIA | todo, incluidos los usuarios |
| OPERADOR | cargar clientes, equipos y técnicos; planillas |
| TECNICOS, EMERGENCIA | cargar y consultar planillas; ver los maestros |

- Contraseñas con scrypt (`lib/clave.ts`). Las de GesJet no se migran: cada uno recibe una nueva.
- La sesión es un cookie firmado que dura 30 días (el técnico puede pasar días sin señal). El secreto sale de `AUTH_SECRET` o se genera en `data/secret`; cambiarlo cierra todas las sesiones.
- Un usuario desactivado pierde el acceso enseguida: cada página y cada API lo verifica contra la base.
- Si la sesión vence con planillas en cola, quedan guardadas en el dispositivo y el aviso pide volver a ingresar.
- Cada planilla nueva guarda quién la cargó (`creado_por`).

## Importar datos de GesJet

1. En GesJet, exportar a CSV (Exportar → CSV, "Todo el período"; en Planillas marcar "Añadir etiqueta") y dejar los archivos en `import/`:
   - `grid_sitio_equipos_<base>.csv` (Informe Puesta en Servicio GG): equipos y clientes
   - `grid_planilla_mantenimiento_de_equipos_<base>….csv` (Informe Planilla de verificación GG export): historial
   - `grid_gg_componentes.csv` (Informe GG COMPONENTES)
   - `gesjet_clientes.csv` (Informe de Clientes). GesJet **no** puede exportar esta grilla: tiene el detalle de equipos anidado y el zip que genera sale vacío (404). El CSV se armó en el navegador leyendo la grilla paginada de a 100 (columnas `cod_categoria;cod_cliente;activo;tipo_contrato;ini_contrato;fin_contrato;nombre_cliente;telefono;email;direccion;refc1_direccion;observacion`). Esa grilla no trae RUC ni contacto.
2. **Con la app detenida**, correr `node scripts/importar.ts`.

Se puede volver a correr sin duplicar: los clientes se identifican por "N° Cliente" (los homónimos con distinto número quedan separados), los equipos por cliente + ubicación y las planillas por "Reg".

Qué queda afuera: el export de planillas trae solo la cabecera (fecha, cliente, equipo, técnico, horómetro, combustible), sin checklist, mediciones, fotos ni firmas. Las fechas imposibles (año 0000) y los valores basura ("0" como tipo o combustible) se importan vacíos. Los sitios que aparecen en planillas pero ya no en el listado de equipos se crean como equipos inactivos, para no perder el historial.

Chequeo del parser: `node lib/csv.check.ts`

## Cómo funciona lo offline

- `public/sw.js`: el service worker guarda la última versión de cada pantalla (primero intenta la red y, si falla, usa el caché). Solo se registra en `npm start`, no en dev.
- `/api/catalogo`: clientes, equipos, técnicos y checklist. El formulario lo guarda en `localStorage`.
- `lib/outbox.ts`: si no hay red, la planilla queda en cola en el dispositivo y se reenvía al volver la conexión o cada 30 s. `client_uuid` evita duplicados.
- El borrador del formulario se guarda solo mientras se completa.

## Límites conocidos (a propósito)

- **Una sola base.** El tenant sigue fijo en 1 (`lib/db.ts`). Separar por empresa hace falta recién cuando se migre otra base de GesJet.
- **Login sin bloqueo por intentos** (solo una demora fija). Antes de exponerlo a internet: HTTPS y bloqueo por intentos fallidos.
- **PGlite** corre en un solo proceso. Para producción con más carga se usa `pg` contra un Postgres real; el SQL es el mismo.
- **PDF desde el navegador** (Imprimir → Guardar como PDF). Generarlo en el servidor hace falta recién para mandarlo por mail automáticamente.
- **La cola offline vive en localStorage** (~5 MB); las fotos se comprimen a 1280 px. Si se cargan muchas fotos sin señal, conviene pasar a IndexedDB.
