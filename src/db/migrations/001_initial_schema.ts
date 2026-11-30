import type { DatabaseDriver, Migration } from '../types';

export const migration001InitialSchema: Migration = {
  version: 1,
  nombre: '001_initial_schema',
  async up(db: DatabaseDriver): Promise<void> {
    const statements: Array<{ sql: string }> = [
      {
        sql: `CREATE TABLE IF NOT EXISTS usuarios (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          usuario TEXT NOT NULL UNIQUE,
          nombre TEXT NOT NULL,
          rol TEXT NOT NULL CHECK (rol IN ('contratista', 'jefe_obra')),
          hash_contrasena TEXT NOT NULL,
          debe_cambiar_contrasena INTEGER NOT NULL DEFAULT 0,
          activo INTEGER NOT NULL DEFAULT 1,
          creado_en TEXT NOT NULL
        );`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS trabajadores (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          nombre TEXT NOT NULL,
          carnet TEXT NOT NULL UNIQUE,
          telefono TEXT,
          activo INTEGER NOT NULL DEFAULT 1,
          creado_en TEXT NOT NULL
        );`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS cargos (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          nombre TEXT NOT NULL UNIQUE,
          salario_diario_base_centavos INTEGER NOT NULL DEFAULT 0 CHECK (salario_diario_base_centavos >= 0),
          activo INTEGER NOT NULL DEFAULT 1,
          creado_en TEXT NOT NULL
        );`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS obras (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          nombre TEXT NOT NULL,
          ubicacion TEXT,
          activa INTEGER NOT NULL DEFAULT 1,
          creado_en TEXT NOT NULL
        );`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS asignaciones (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          trabajador_id INTEGER NOT NULL REFERENCES trabajadores(id),
          obra_id INTEGER NOT NULL REFERENCES obras(id),
          cargo_id INTEGER NOT NULL REFERENCES cargos(id),
          salario_diario_centavos INTEGER NOT NULL CHECK (salario_diario_centavos >= 0),
          modo_pago TEXT NOT NULL DEFAULT 'jornal' CHECK (modo_pago IN ('jornal', 'destajo', 'mixto')),
          fecha_inicio TEXT NOT NULL,
          fecha_fin TEXT,
          activa INTEGER NOT NULL DEFAULT 1,
          creado_en TEXT NOT NULL,
          UNIQUE (trabajador_id, obra_id, fecha_inicio)
        );`,
      },
      {
        sql: `CREATE INDEX IF NOT EXISTS idx_asignaciones_obra_activa
          ON asignaciones (obra_id, activa);`,
      },
      {
        sql: `CREATE INDEX IF NOT EXISTS idx_asignaciones_trabajador_activa
          ON asignaciones (trabajador_id, activa);`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS asistencia (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          trabajador_id INTEGER NOT NULL REFERENCES trabajadores(id),
          obra_id INTEGER NOT NULL REFERENCES obras(id),
          fecha TEXT NOT NULL,
          estado TEXT NOT NULL CHECK (estado IN ('presente', 'ausente', 'medio_dia', 'permiso')),
          observaciones TEXT,
          creado_en TEXT NOT NULL,
          UNIQUE (trabajador_id, obra_id, fecha)
        );`,
      },
      {
        sql: `CREATE INDEX IF NOT EXISTS idx_asistencia_obra_fecha
          ON asistencia (obra_id, fecha);`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS nominas (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          obra_id INTEGER NOT NULL REFERENCES obras(id),
          semana_inicio TEXT NOT NULL,
          semana_fin TEXT NOT NULL,
          estado TEXT NOT NULL CHECK (estado IN ('abierta', 'cerrada')),
          total_centavos INTEGER NOT NULL DEFAULT 0,
          cerrada_por INTEGER REFERENCES usuarios(id),
          cerrada_en TEXT,
          reabierta_por INTEGER REFERENCES usuarios(id),
          reabierta_en TEXT,
          creado_en TEXT NOT NULL,
          UNIQUE (obra_id, semana_inicio)
        );`,
      },
      {
        sql: `CREATE INDEX IF NOT EXISTS idx_nominas_estado
          ON nominas (estado);`,
      },
      {
        sql: `CREATE INDEX IF NOT EXISTS idx_nominas_semana
          ON nominas (semana_inicio);`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS ajustes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          nomina_id INTEGER NOT NULL REFERENCES nominas(id) ON DELETE CASCADE,
          trabajador_id INTEGER NOT NULL REFERENCES trabajadores(id),
          tipo TEXT NOT NULL CHECK (tipo IN ('bono', 'descuento', 'adelanto')),
          monto_centavos INTEGER NOT NULL CHECK (monto_centavos > 0),
          motivo TEXT NOT NULL,
          creado_por INTEGER NOT NULL REFERENCES usuarios(id),
          creado_en TEXT NOT NULL
        );`,
      },
      {
        sql: `CREATE INDEX IF NOT EXISTS idx_ajustes_nomina
          ON ajustes (nomina_id);`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS nomina_detalle (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          nomina_id INTEGER NOT NULL REFERENCES nominas(id) ON DELETE CASCADE,
          trabajador_id INTEGER NOT NULL REFERENCES trabajadores(id),
          dias_efectivos_milesimas INTEGER NOT NULL DEFAULT 0,
          salario_diario_aplicado_centavos INTEGER NOT NULL DEFAULT 0,
          importe_jornal_centavos INTEGER NOT NULL DEFAULT 0,
          importe_destajo_centavos INTEGER NOT NULL DEFAULT 0,
          bonos_centavos INTEGER NOT NULL DEFAULT 0,
          descuentos_centavos INTEGER NOT NULL DEFAULT 0,
          adelantos_centavos INTEGER NOT NULL DEFAULT 0,
          total_centavos INTEGER NOT NULL DEFAULT 0,
          creado_en TEXT NOT NULL,
          UNIQUE (nomina_id, trabajador_id)
        );`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS actividades (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          nombre TEXT NOT NULL UNIQUE,
          unidad TEXT NOT NULL CHECK (unidad IN ('unidad', 'm2', 'm3', 'ml', 'global')),
          tarifa_base_centavos INTEGER NOT NULL DEFAULT 0 CHECK (tarifa_base_centavos >= 0),
          activo INTEGER NOT NULL DEFAULT 1,
          creado_en TEXT NOT NULL
        );`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS actividad_variantes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          actividad_id INTEGER NOT NULL REFERENCES actividades(id) ON DELETE CASCADE,
          nombre TEXT NOT NULL,
          tarifa_base_centavos INTEGER NOT NULL DEFAULT 0 CHECK (tarifa_base_centavos >= 0),
          activo INTEGER NOT NULL DEFAULT 1,
          creado_en TEXT NOT NULL,
          UNIQUE (actividad_id, nombre)
        );`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS tarifas_obra (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          obra_id INTEGER NOT NULL REFERENCES obras(id) ON DELETE CASCADE,
          actividad_id INTEGER NOT NULL REFERENCES actividades(id),
          variante_id INTEGER REFERENCES actividad_variantes(id),
          tarifa_centavos INTEGER NOT NULL CHECK (tarifa_centavos >= 0),
          creado_en TEXT NOT NULL,
          UNIQUE (obra_id, actividad_id, variante_id)
        );`,
      },
      {
        sql: `CREATE UNIQUE INDEX IF NOT EXISTS idx_tarifas_obra_sin_variante
          ON tarifas_obra (obra_id, actividad_id)
          WHERE variante_id IS NULL;`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS produccion (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          obra_id INTEGER NOT NULL REFERENCES obras(id),
          trabajador_id INTEGER NOT NULL REFERENCES trabajadores(id),
          actividad_id INTEGER NOT NULL REFERENCES actividades(id),
          variante_id INTEGER REFERENCES actividad_variantes(id),
          fecha TEXT NOT NULL,
          cantidad_milesimas INTEGER NOT NULL CHECK (cantidad_milesimas > 0),
          tarifa_centavos INTEGER NOT NULL CHECK (tarifa_centavos >= 0),
          importe_centavos INTEGER NOT NULL CHECK (importe_centavos >= 0),
          nomina_id INTEGER REFERENCES nominas(id),
          observaciones TEXT,
          creado_por INTEGER NOT NULL REFERENCES usuarios(id),
          creado_en TEXT NOT NULL
        );`,
      },
      {
        sql: `CREATE INDEX IF NOT EXISTS idx_produccion_obra_fecha
          ON produccion (obra_id, fecha);`,
      },
      {
        sql: `CREATE INDEX IF NOT EXISTS idx_produccion_trabajador_fecha
          ON produccion (trabajador_id, fecha);`,
      },
      {
        sql: `CREATE INDEX IF NOT EXISTS idx_produccion_nomina
          ON produccion (nomina_id);`,
      },
      {
        sql: `CREATE TABLE IF NOT EXISTS nomina_detalle_produccion (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          nomina_detalle_id INTEGER NOT NULL REFERENCES nomina_detalle(id) ON DELETE CASCADE,
          fecha TEXT NOT NULL,
          actividad_nombre TEXT NOT NULL,
          variante_nombre TEXT,
          unidad TEXT NOT NULL,
          cantidad_milesimas INTEGER NOT NULL,
          tarifa_centavos INTEGER NOT NULL,
          importe_centavos INTEGER NOT NULL,
          creado_en TEXT NOT NULL
        );`,
      },
    ];

    for (const stmt of statements) {
      await db.execute(stmt.sql);
    }
  },
};
