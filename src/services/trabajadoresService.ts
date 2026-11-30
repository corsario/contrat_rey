import { getDatabase } from '../db/driverFactory';
import { NominaDomainError, validarCarnetUnico } from '../domain/nomina';
import type { RolUsuario, Trabajador } from '../types';

export async function listarTrabajadores(soloActivos = false): Promise<Trabajador[]> {
  const db = await getDatabase();
  const where = soloActivos ? 'WHERE activo = 1' : '';
  return db.query<Trabajador>(
    `SELECT * FROM trabajadores ${where} ORDER BY activo DESC, nombre ASC`,
  );
}

export async function crearTrabajador(datos: {
  nombre: string;
  carnet: string;
  telefono?: string | null;
  activo?: boolean;
}): Promise<number> {
  const nombre = datos.nombre.trim();
  const carnet = datos.carnet.trim();
  if (!nombre) {
    throw new Error('El nombre del trabajador es obligatorio.');
  }
  if (!carnet) {
    throw new Error('El carnet de identidad es obligatorio.');
  }

  const db = await getDatabase();
  const existentes = await db.query<{ id: number; carnet: string }>(
    `SELECT id, carnet FROM trabajadores`,
  );
  validarCarnetUnico(carnet, existentes);

  const res = await db.execute(
    `INSERT INTO trabajadores (nombre, carnet, telefono, activo, creado_en)
     VALUES (?, ?, ?, ?, ?)`,
    [
      nombre,
      carnet,
      datos.telefono?.trim() || null,
      datos.activo === false ? 0 : 1,
      new Date().toISOString(),
    ],
  );
  return Number(res.lastInsertRowId ?? 0);
}

export async function actualizarTrabajador(
  id: number,
  datos: {
    nombre: string;
    carnet: string;
    telefono?: string | null;
    activo: boolean;
  },
): Promise<void> {
  const nombre = datos.nombre.trim();
  const carnet = datos.carnet.trim();
  if (!nombre) {
    throw new Error('El nombre del trabajador es obligatorio.');
  }
  if (!carnet) {
    throw new Error('El carnet de identidad es obligatorio.');
  }

  const db = await getDatabase();
  const existentes = await db.query<{ id: number; carnet: string }>(
    `SELECT id, carnet FROM trabajadores`,
  );
  validarCarnetUnico(carnet, existentes, id);

  await db.execute(
    `UPDATE trabajadores SET nombre = ?, carnet = ?, telefono = ?, activo = ? WHERE id = ?`,
    [nombre, carnet, datos.telefono?.trim() || null, datos.activo ? 1 : 0, id],
  );
}

export async function eliminarTrabajadorDefinitivo(
  id: number,
  rolActor: RolUsuario,
): Promise<void> {
  if (rolActor !== 'contratista') {
    throw new NominaDomainError(
      'PERMISO_DENEGADO',
      'Solo el Contratista puede eliminar trabajadores definitivamente.',
    );
  }
  const db = await getDatabase();
  try {
    await db.execute(`DELETE FROM trabajadores WHERE id = ?`, [id]);
  } catch {
    throw new Error(
      'No se puede eliminar definitivamente porque el trabajador tiene asignaciones, asistencia, producción o nóminas vinculadas. Puede marcarlo como inactivo.',
    );
  }
}
