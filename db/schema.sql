-- GesJet → esquema nuevo (PostgreSQL)
-- Inferido desde los formularios web de ScriptCase el 2026-12-02.
-- Los comentarios "legacy:" indican de qué app/campo sale cada dato. Las tablas legacy
-- reales no se vieron: nombres de tabla deducidos de las apps, columnas = name de los inputs.

create table tenant (
  id    serial primary key,
  nombre text not null unique              -- legacy: "Base" del login 
);

-- ── Catálogos ──────────────────────────────────────────────────────────────
create table zona (                        -- legacy: zona_geografica (46 valores)
  id serial primary key, tenant_id int not null references tenant, nombre text not null
);
create table marca (                       -- legacy: marca / gg_marca / motor_marca_id (60 valores)
  id serial primary key, tenant_id int not null references tenant, nombre text not null
);
create type tipo_servicio as enum (        -- legacy: tipo / tipo_mantenimiento / tipo_servicio
  'ASIST. TECNICA','ASISTENCIA','CONTRATO','CORRECTIVO','ENT. MATERIALES','GARANTIA',
  'INSTALACION','MANTENIMIENTO','OTROS','P. EN SERVICIO','PREVENTIVO','RECLAMO',
  'RET. MATERIALES','VISITA'               -- legacy tenía INSTALACION duplicado
);
create type estado_tarea as enum (
  'AGENDADO','FACTURADO','PENDIENTE','POSTERGADO','PROGRAMADO','RE-AGENDADO',
  'REALIZADO','SUSPENDIDO','TERMINADO'
);
create type periodicidad as enum ('MENSUAL','TRIMESTRAL','SEMESTRAL','ANUAL');

-- ── Usuarios / técnicos ───────────────────────────────────────────────────
create table usuario (                     -- legacy: sec_users + sec_users_groups (22 usuarios)
  id serial primary key,
  tenant_id int not null references tenant,
  login text not null unique,
  nombre text, email text,
  rol text not null check (rol in ('GERENCIA','OPERADOR','TECNICOS','EMERGENCIA')),
  activo boolean not null default true,
  password_hash text                       -- no se migra: reset obligatorio en el corte
);
create table tecnico (                     -- legacy: form_rrhh_funcionarios_principal_<base> (13)
  id serial primary key,
  tenant_id int not null references tenant,
  usuario_id int references usuario,
  nombre text not null,                    -- nombre_completo (en planilla se usa sigla: CES, FG…)
  sigla text,
  ci text, direccion text, mail text, celular text,
  sucursal text,                           -- legacy: empresa/sucursal (solo ASU)
  activo boolean not null default true
);

-- ── Clientes, sitios, equipos ─────────────────────────────────────────────
create table cliente (                     -- legacy: form_clientes_<base> (569)
  id serial primary key,
  tenant_id int not null references tenant,
  legacy_cod int,                          -- "N° Cliente" en GesJet
  nombre text not null,                    -- nombre_cliente(50)
  ruc text, direccion text, referencia_direccion text,   -- refc1_direccion
  email text, telefono text, telefono_otro text, contacto text,
  con_contrato boolean,                    -- cod_categoria: Con/Sin contrato
  tipo_contrato periodicidad,
  ini_contrato date, fin_contrato date,
  observacion text,
  activo boolean not null default true
);

create table equipo (                      -- legacy: form_equipos_<base> ("Puesta en Servicio GG")
  id serial primary key,                   -- reg
  tenant_id int not null references tenant,
  cliente_id int not null references cliente,
  ubicacion text,                          -- referencia ("Ubicacion Equipo")
  direccion text,
  zona_id int references zona,
  lat numeric(9,6), lng numeric(9,6),      -- lat / longt (hoy texto)
  tecnico_id int references tecnico,
  responsable text, mail text, telefono text, carpeta text,
  puesta_en_servicio date, venc_garantia date,
  marca_id int references marca,
  tipo_cabina text check (tipo_cabina in ('CAB. ORIGINAL','CAB. TESA','ABIERTO')),  -- tipo_gg_1
  combustible text check (combustible in ('Diesel','Gas')),
  potencia text, serial text, anio_fabricacion int, horas_uso int,
  -- motor / alternador / tableros: en legacy son columnas sueltas; acá jsonb para no fijar 40 columnas
  motor jsonb,        -- {marca_id, tipo, serie, numero}
  alternador jsonb,   -- {marca, tipo, serie, fabricacion}
  tableros jsonb,     -- {control:{tipo,placa,nota}, ats:{tipo,capacidad}, tension_nominal, reg_tension}
  filtros jsonb,      -- {aceite:{sdmo,compra,cant}, combustible:{…}, agua, aire, by_pass, trampa_agua, refrigerante}
  instalacion jsonb,  -- {l_instalacion, t_combustible, gg_ats, red_ats, ats_carga, pat}
  valores_ref jsonb,  -- {r_s,s_t,t_r,r_n,s_n,t_n,ra_a,s_a,t_a,frecuencia,t_partida,…}
  pruebas jsonb,      -- {agua,aceite,combustible,arranque_remoto,sobrecarga,emergencia}
  periodicidad periodicidad,               -- usado por los mapas "Sitios Anual/Mensual/…"
  nota text,
  activo boolean not null default true
  -- legacy derivados (se calculan desde planilla, no se guardan): fecha_intervension, horometro,
  -- dato_bateria, fecha_asistencia/preventivo/correctivo/visita/garantia
);

create table componente_gg (               -- legacy: form_gg_componentes (79): kit de filtros por modelo
  id serial primary key,
  tenant_id int not null references tenant,
  gg text, motor text, marca_id int references marca,
  filtros jsonb                            -- {aceite|combustible|aire|pre_combustible|agua|by_pass: {sdmo, compra, cantidad}}
);

-- ── Planilla (núcleo) ─────────────────────────────────────────────────────
create table checklist_item (              -- reemplaza sc_field_0..58
  id serial primary key,
  tenant_id int not null references tenant,
  seccion text not null,
  codigo text not null,                    -- '2.4'
  texto text not null,
  tipo text not null default 'check' check (tipo in ('check','radio','numero','texto')),
  unidad text,                             -- V, Amp, °C, Amp.h
  opciones text[],
  orden int not null,
  activo boolean not null default true,
  legacy_campo text                        -- 'sc_field_11' (para la migración)
);

create table planilla (                    -- legacy: form_planilla_mantenimiento_de_equipos_<base>_new
  id serial primary key,                   -- reg
  client_uuid uuid unique,                 -- idempotencia de envíos offline
  legacy_reg int,                          -- "Reg" en GesJet (planillas importadas)
  tenant_id int not null references tenant,
  tipo_formulario text not null check (tipo_formulario in ('VERIFICACION','SERVICIO')),
  gg_proveido text not null check (gg_proveido in ('PROPIO','TERCEROS')),
  tipo_servicio tipo_servicio,             -- tipo_mantenimiento
  formulario text,                         -- nro de formulario papel
  ot text,
  numero_anual text,                       -- numero_sec ("Reg anual")
  tecnico_id int references tecnico,
  cliente_id int not null references cliente,
  equipo_id int references equipo,         -- referencia; null si GG de terceros
  equipo_terceros jsonb,                   -- *_terc: {gg:{marca,tipo,serie}, motor:{…}, alternador:{…}}
  zona_id int references zona,
  contacto text, mail text, telefono text,
  fecha date not null,
  hora_ini time, hora_fin time,
  horometro numeric,
  nivel_diesel text, nivel_gas text,       -- nivel_combustible_a / nivel_combustible
  carga_combustible_l numeric,             -- carga + carga_combustible
  segundo_tanque text check (segundo_tanque in ('LLENO','VACIO')),
  bateria_anio int,                        -- dato_bateria (usado por el informe "por Batería")
  mediciones jsonb,  -- con/sin carga: {con_carga:{min,rs,ts,rs2,hz,r,s,t,n}, sin_carga:{…}}
  tiempos jsonb,     -- {partida, entrada_servicio, salida_servicio, parada} en seg
  observacion text, observaciones text, notas_generales text,
  firmante_tecnico text, firmante_cliente text,   -- firmante_a / firmante_b
  firma_estado text,                       -- ver_firma / ver_firma1 (informe "volver a firmar")
  emergencia boolean not null default false,      -- informe "solo Emergencia"
  creado_por int references usuario,
  creado_en timestamptz not null default now()
);

create table planilla_respuesta (
  planilla_id int not null references planilla on delete cascade,
  item_id int not null references checklist_item,
  valor text,                              -- 'true' / opción / número
  primary key (planilla_id, item_id)
);

create table planilla_material (           -- legacy: cantidad..cantidad10 / unidad / descripcion (11 filas fijas)
  id serial primary key,
  planilla_id int not null references planilla on delete cascade,
  cantidad numeric, unidad text, descripcion text
);

create table adjunto (                     -- fotos, archivos y firmas de planilla / equipo / nota
  id serial primary key,
  tenant_id int not null references tenant,
  entidad text not null check (entidad in ('planilla','equipo','nota_ayuda')),
  entidad_id int not null,
  tipo text not null check (tipo in ('imagen','archivo','firma')),
  etiqueta text,                           -- placa_gg, placa_motor, foto_ats, firma_tecnico…
  storage_key text not null,
  creado_en timestamptz not null default now()
);

-- ── Agenda ────────────────────────────────────────────────────────────────
create table evento (                      -- legacy: calendario (CALENDARIO_9, grid_calendario_hoja_de_ruta*)
  id serial primary key,
  tenant_id int not null references tenant,
  inicio timestamptz not null,             -- start_date (+ fecha_agenda/hora_agenda de la planilla)
  fin timestamptz,
  tecnico_id int references tecnico,
  usuario_id int references usuario,
  cliente_id int references cliente,       -- es_cliente
  equipo_id int references equipo,
  planilla_id int references planilla,     -- id_origen
  tipo text check (tipo in ('SERVICIO','SOLICITUD','PENDIENTES','OTROS')),
  tipo_servicio tipo_servicio,
  estado estado_tarea not null default 'AGENDADO',
  mail_aviso text,                         -- mail_agenda
  nota text
);

create table nota_ayuda (                  -- legacy: form_gg_notas_ayuda (4)
  id serial primary key,
  tenant_id int not null references tenant,
  clasificacion text, orden int, nota text
);

create table audit_log (                   -- legacy: sc_log (grid_sc_log_dia)
  id bigserial primary key,
  tenant_id int, usuario_id int,
  entidad text, entidad_id int, accion text,
  datos jsonb, creado_en timestamptz not null default now()
);

-- ── Seed: checklist actual (legacy sc_field_*) ─────────────────────────────
-- tenant 1 = la base migrada. Los "Marcar o Desmarcar todos" (sc_field_0,7,19,24,31,39,46,52) son UI, no datos.
insert into tenant (id, nombre) values (1, 'EMPRESA');
select setval('tenant_id_seq', 1);
insert into checklist_item (tenant_id, seccion, codigo, texto, tipo, unidad, opciones, orden, legacy_campo) values
 (1,'Ensayos / Simulación','1.1','Baja de presión de aceite','check',null,null,11,'sc_field_1'),
 (1,'Ensayos / Simulación','1.2','Alta temperatura del agua','check',null,null,12,'sc_field_2'),
 (1,'Ensayos / Simulación','1.3','Sobrecarga','check',null,null,13,'sc_field_3'),
 (1,'Ensayos / Simulación','1.4','Parada de emergencia','check',null,null,14,'sc_field_4'),
 (1,'Ensayos / Simulación','1.5','Ensayos','radio',null,'{Manual,Auto,Test}',15,'sc_field_5'),
 (1,'Sistema eléctrico','2.1','Ajuste de conexiones','check',null,null,21,'sc_field_8'),
 (1,'Sistema eléctrico','2.2','Limpieza tablero','check',null,null,22,'sc_field_9'),
 (1,'Sistema eléctrico','2.3','Limpieza y reapriete de bornes de batería','check',null,null,23,'sc_field_10'),
 (1,'Sistema eléctrico','2.4','Consumo cargador de batería en AUTO','numero','Amp',null,24,'sc_field_11'),
 (1,'Sistema eléctrico','2.5','Verificar funcionamiento del alternador','numero','V',null,25,'sc_field_12'),
 (1,'Sistema eléctrico','2.6','Cargador de batería: tensión de salida','numero','V',null,26,'sc_field_13'),
 (1,'Sistema eléctrico','2.7','Batería: capacidad','numero','Amp.h',null,27,'sc_field_15'),
 (1,'Sistema eléctrico','2.8','Batería: datos de compra (mes/año)','texto',null,null,28,'sc_field_17'),
 (1,'Sistema de lubricación','3.1','Verificación de cárter','check',null,null,31,'sc_field_20'),
 (1,'Sistema de lubricación','3.2','Verificación presión de aceite','check',null,null,32,'sc_field_21'),
 (1,'Sistema de lubricación','3.3','Control de pérdidas','check',null,null,33,'sc_field_22'),
 (1,'Sistema de lubricación','3.4','Reapriete conexiones de manguera','check',null,null,34,'sc_field_23'),
 (1,'Sistema refrigeración','4.1','Verificación de nivel de agua','check',null,null,41,'sc_field_25'),
 (1,'Sistema refrigeración','4.2','Control de pérdidas','check',null,null,42,'sc_field_26'),
 (1,'Sistema refrigeración','4.3','Verificación flujo de aire en el radiador','check',null,null,43,'sc_field_27'),
 (1,'Sistema refrigeración','4.4','Verificación funcionamiento del pre-calentador','check',null,null,44,'sc_field_28'),
 (1,'Sistema refrigeración','4.5','Reapriete de manguera y conexiones','check',null,null,45,'sc_field_29'),
 (1,'Sistema refrigeración','4.6','Temperatura de funcionamiento','numero','°C',null,46,'sc_field_30'),
 (1,'Sistema combustible','5.1','Reapriete de abrazaderas','check',null,null,51,'sc_field_32'),
 (1,'Sistema combustible','5.2','Verificación del control de nivel de tanque','check',null,null,52,'sc_field_33'),
 (1,'Sistema combustible','5.3','Drenar agua filtro de combustible','check',null,null,53,'sc_field_34'),
 (1,'Sistema combustible','5.4','Verificación articulación solenoide de partida','check',null,null,54,'sc_field_35'),
 (1,'Sistema combustible','5.5','Control de pérdidas','check',null,null,55,'sc_field_36'),
 (1,'Sistema aire','6.1','Limpieza del filtro de aire','check',null,null,61,'sc_field_40'),
 (1,'Sistema aire','6.2','Reapriete de soportes y conexiones','check',null,null,62,'sc_field_41'),
 (1,'Mantenimiento correctivo','7.1','Cambio de aceite motor','check',null,null,71,'sc_field_47'),
 (1,'Mantenimiento correctivo','7.2','Cambio de filtro de aceite','check',null,null,72,'sc_field_48'),
 (1,'Mantenimiento correctivo','7.3','Cambio de filtro BY-PASS','check',null,null,73,'sc_field_49'),
 (1,'Mantenimiento correctivo','7.4','Cambio de pre-filtro de combustible','check',null,null,74,'sc_field_50'),
 (1,'Mantenimiento correctivo','7.5','Cambio de filtro de combustible','check',null,null,75,'sc_field_51'),
 (1,'Pruebas','8.1','Cambio de filtro de aceite','check',null,null,81,'sc_field_53'),
 (1,'Pruebas','8.2','Filtro de aire','check',null,null,82,'sc_field_54'),
 (1,'Pruebas','8.3','Cambio de filtro de agua','check',null,null,83,'sc_field_55'),
 (1,'Pruebas','8.4','Cambio de líquido refrigerante','check',null,null,84,'sc_field_56'),
 (1,'Pruebas','8.5','Limpieza de tanque','check',null,null,85,'sc_field_57'),
 (1,'Pruebas','8.6','Cambio de batería','check',null,null,86,'sc_field_58');
-- Nota: en legacy los ítems 2.4–2.8 y 4.6 son checkbox + campo de valor aparte
-- (hora, alternador, sc_field_14, sc_field_16, sc_field_18, presion, temperatura).
-- La migración debe volcar ese valor en planilla_respuesta.valor.

-- Claves de GesJet para que el importador sea re-ejecutable (scripts/importar.ts)
create unique index cliente_legacy on cliente (tenant_id, legacy_cod);
create unique index planilla_legacy on planilla (tenant_id, legacy_reg);
