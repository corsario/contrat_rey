import { getDatabase } from '../db/driverFactory';
import { NominaDomainError } from '../domain/nomina';
import type { Obra, RolUsuario } from '../types';

export async function listarObras(soloActivas = false): Promise<Obra[]> {
  const db = await getDatabase();
  const where = soloActivas ? 'WHERE activa = 1' : '';
  return db.query<Obra>(
    `SELECT * FROM obras ${where} ORDER BY activa DESC, nombre ASC`,
  );
}

export async function crearObra(datos: {
  nombre: string;
  ubicacion?: string | null;
  activa?: boolean;
}): Promise<number> {
  const nombre = datos.nombre.trim();
  if (!nombre) {
    throw new Error('El nombre de la obra es obligatorio.');
  }

  const db = await getDatabase();
  const res = await db.execute(
    `INSERT INTO obras (nombre, ubicacion, activa, creado_en)
     VALUES (?, ?, ?, ?)`,
    [
      nombre,
      datos.ubicacion?.trim() || null,
      datos.activa === false ? 0 : 1,
      new Date().toISOString(),
    ],
  );
  return Number(res.lastInsertRowId ?? 0);
}

export async function actualizarObra(
  id: number,
  datos: {
    nombre: string;
    ubicacion?: string | null;
    activa: boolean;
  },
): Promise<void> {
  const nombre = datos.nombre.trim();
  if (!nombre) {
    throw new Error('El nombre de la obra es obligatorio.');
  }

  const db = await getDatabase();
  await db.execute(
    `UPDATE obras SET nombre = ?, ubicacion = ?, activa = ? WHERE id = ?`,
    [nombre, datos.ubicacion?.trim() || null, datos.activa ? 1 : 0, id],
  );
}

export async function eliminarObraDefinitivo(
  id: number,
  rolActor: RolUsuario,
): Promise<void> {
  if (rolActor !== 'contratista') {
    throw new NominaDomainError(
      'PERMISO_DENEGADO',
      'Solo el Contratista puede eliminar obras definitivamente.',
    );
  }
  const db = await getDatabase();
  try {
    await db.execute(`DELETE FROM obras WHERE id = ?`, [id]);
  } catch {
    throw new Error(
      'No se puede eliminar la obra porque tiene asignaciones, asistencia, producción o nóminas vinculadas. Puede marcarla como inactiva.',
    );
  }
}
