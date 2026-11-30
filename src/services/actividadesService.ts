import { getDatabase } from '../db/driverFactory';
import { NominaDomainError, validarNombreUnico } from '../domain/nomina';
import type {
  Actividad,
  ActividadConVariantes,
  ActividadVariante,
  RolUsuario,
  UnidadMedida,
} from '../types';

export async function listarActividadesConVariantes(
  soloActivas = false,
): Promise<ActividadConVariantes[]> {
  const db = await getDatabase();
  const whereAct = soloActivas ? 'WHERE activo = 1' : '';
  const whereVar = soloActivas ? 'WHERE activo = 1' : '';

  const actividades = await db.query<Actividad>(
    `SELECT * FROM actividades ${whereAct} ORDER BY activo DESC, nombre ASC`,
  );
  const variantes = await db.query<ActividadVariante>(
    `SELECT * FROM actividad_variantes ${whereVar} ORDER BY activo DESC, nombre ASC`,
  );

  const mapVar = new Map<number, ActividadVariante[]>();
  for (const v of variantes) {
    const list = mapVar.get(v.actividad_id) ?? [];
    list.push(v);
    mapVar.set(v.actividad_id, list);
  }

  return actividades.map((a) => ({
    ...a,
    variantes: mapVar.get(a.id) ?? [],
  }));
}

export async function crearActividad(datos: {
  nombre: string;
  unidad: UnidadMedida;
  tarifa_base_centavos: number;
  activo?: boolean;
}): Promise<number> {
  const nombre = datos.nombre.trim();
  if (!nombre) {
    throw new Error('El nombre de la actividad es obligatorio.');
  }
  if (!Number.isInteger(datos.tarifa_base_centavos) || datos.tarifa_base_centavos < 0) {
    throw new Error('La tarifa base debe ser mayor o igual a cero.');
  }

  const db = await getDatabase();
  const existentes = await db.query<{ id: number; nombre: string }>(
    `SELECT id, nombre FROM actividades`,
  );
  validarNombreUnico(nombre, existentes, 'actividad');

  const res = await db.execute(
    `INSERT INTO actividades (nombre, unidad, tarifa_base_centavos, activo, creado_en)
     VALUES (?, ?, ?, ?, ?)`,
    [
      nombre,
      datos.unidad,
      datos.tarifa_base_centavos,
      datos.activo === false ? 0 : 1,
      new Date().toISOString(),
    ],
  );
  return Number(res.lastInsertRowId ?? 0);
}

export async function actualizarActividad(
  id: number,
  datos: {
    nombre: string;
    unidad: UnidadMedida;
    tarifa_base_centavos: number;
    activo: boolean;
  },
): Promise<void> {
  const nombre = datos.nombre.trim();
  if (!nombre) {
    throw new Error('El nombre de la actividad es obligatorio.');
  }
  if (!Number.isInteger(datos.tarifa_base_centavos) || datos.tarifa_base_centavos < 0) {
    throw new Error('La tarifa base debe ser mayor o igual a cero.');
  }

  const db = await getDatabase();
  const existentes = await db.query<{ id: number; nombre: string }>(
    `SELECT id, nombre FROM actividades`,
  );
  validarNombreUnico(nombre, existentes, 'actividad', id);

  await db.execute(
    `UPDATE actividades
     SET nombre = ?, unidad = ?, tarifa_base_centavos = ?, activo = ?
     WHERE id = ?`,
    [nombre, datos.unidad, datos.tarifa_base_centavos, datos.activo ? 1 : 0, id],
  );
}

export async function eliminarActividadDefinitivo(
  id: number,
  rolActor: RolUsuario,
): Promise<void> {
  if (rolActor !== 'contratista') {
    throw new NominaDomainError(
      'PERMISO_DENEGADO',
      'Solo el Contratista puede eliminar actividades definitivamente.',
    );
  }
  const db = await getDatabase();
  try {
    await db.execute(`DELETE FROM actividades WHERE id = ?`, [id]);
  } catch {
    throw new Error(
      'No se puede eliminar la actividad porque tiene producción o tarifas de obra registradas. Puede desactivarla.',
    );
  }
}

export async function crearVariante(datos: {
  actividad_id: number;
  nombre: string;
  tarifa_base_centavos: number;
  activo?: boolean;
}): Promise<number> {
  const nombre = datos.nombre.trim();
  if (!nombre) {
    throw new Error('El nombre de la variante es obligatorio.');
  }
  if (!Number.isInteger(datos.tarifa_base_centavos) || datos.tarifa_base_centavos < 0) {
    throw new Error('La tarifa base de la variante debe ser mayor o igual a cero.');
  }

  const db = await getDatabase();
  const existentes = await db.query<{ id: number; nombre: string }>(
    `SELECT id, nombre FROM actividad_variantes WHERE actividad_id = ?`,
    [datos.actividad_id],
  );
  validarNombreUnico(nombre, existentes, 'variante');

  const res = await db.execute(
    `INSERT INTO actividad_variantes (actividad_id, nombre, tarifa_base_centavos, activo, creado_en)
     VALUES (?, ?, ?, ?, ?)`,
    [
      datos.actividad_id,
      nombre,
      datos.tarifa_base_centavos,
      datos.activo === false ? 0 : 1,
      new Date().toISOString(),
    ],
  );
  return Number(res.lastInsertRowId ?? 0);
}

export async function actualizarVariante(
  id: number,
  actividadId: number,
  datos: {
    nombre: string;
    tarifa_base_centavos: number;
    activo: boolean;
  },
): Promise<void> {
  const nombre = datos.nombre.trim();
  if (!nombre) {
    throw new Error('El nombre de la variante es obligatorio.');
  }
  if (!Number.isInteger(datos.tarifa_base_centavos) || datos.tarifa_base_centavos < 0) {
    throw new Error('La tarifa base de la variante debe ser mayor o igual a cero.');
  }

  const db = await getDatabase();
  const existentes = await db.query<{ id: number; nombre: string }>(
    `SELECT id, nombre FROM actividad_variantes WHERE actividad_id = ?`,
    [actividadId],
  );
  validarNombreUnico(nombre, existentes, 'variante', id);

  await db.execute(
    `UPDATE actividad_variantes
     SET nombre = ?, tarifa_base_centavos = ?, activo = ?
     WHERE id = ?`,
    [nombre, datos.tarifa_base_centavos, datos.activo ? 1 : 0, id],
  );
}

export async function eliminarVarianteDefinitivo(
  id: number,
  rolActor: RolUsuario,
): Promise<void> {
  if (rolActor !== 'contratista') {
    throw new NominaDomainError(
      'PERMISO_DENEGADO',
      'Solo el Contratista puede eliminar variantes definitivamente.',
    );
  }
  const db = await getDatabase();
  try {
    await db.execute(`DELETE FROM actividad_variantes WHERE id = ?`, [id]);
  } catch {
    throw new Error(
      'No se puede eliminar esta variante porque tiene producción o tarifas de obra vinculadas. Puede desactivarla.',
    );
  }
}
