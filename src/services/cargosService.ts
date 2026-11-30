import { getDatabase } from '../db/driverFactory';
import { NominaDomainError, validarNombreUnico } from '../domain/nomina';
import type { Cargo, RolUsuario } from '../types';

export async function listarCargos(soloActivos = false): Promise<Cargo[]> {
  const db = await getDatabase();
  const where = soloActivos ? 'WHERE activo = 1' : '';
  return db.query<Cargo>(
    `SELECT * FROM cargos ${where} ORDER BY activo DESC, nombre ASC`,
  );
}

export async function crearCargo(datos: {
  nombre: string;
  salario_diario_base_centavos: number;
  activo?: boolean;
}): Promise<number> {
  const nombre = datos.nombre.trim();
  if (!nombre) {
    throw new Error('El nombre del cargo es obligatorio.');
  }
  if (
    !Number.isInteger(datos.salario_diario_base_centavos) ||
    datos.salario_diario_base_centavos < 0
  ) {
    throw new Error('El salario diario base debe ser mayor o igual a cero.');
  }

  const db = await getDatabase();
  const existentes = await db.query<{ id: number; nombre: string }>(
    `SELECT id, nombre FROM cargos`,
  );
  validarNombreUnico(nombre, existentes, 'cargo');

  const res = await db.execute(
    `INSERT INTO cargos (nombre, salario_diario_base_centavos, activo, creado_en)
     VALUES (?, ?, ?, ?)`,
    [
      nombre,
      datos.salario_diario_base_centavos,
      datos.activo === false ? 0 : 1,
      new Date().toISOString(),
    ],
  );
  return Number(res.lastInsertRowId ?? 0);
}

export async function actualizarCargo(
  id: number,
  datos: {
    nombre: string;
    salario_diario_base_centavos: number;
    activo: boolean;
  },
): Promise<void> {
  const nombre = datos.nombre.trim();
  if (!nombre) {
    throw new Error('El nombre del cargo es obligatorio.');
  }
  if (
    !Number.isInteger(datos.salario_diario_base_centavos) ||
    datos.salario_diario_base_centavos < 0
  ) {
    throw new Error('El salario diario base debe ser mayor o igual a cero.');
  }

  const db = await getDatabase();
  const existentes = await db.query<{ id: number; nombre: string }>(
    `SELECT id, nombre FROM cargos`,
  );
  validarNombreUnico(nombre, existentes, 'cargo', id);

  await db.execute(
    `UPDATE cargos SET nombre = ?, salario_diario_base_centavos = ?, activo = ? WHERE id = ?`,
    [nombre, datos.salario_diario_base_centavos, datos.activo ? 1 : 0, id],
  );
}

export async function eliminarCargoDefinitivo(
  id: number,
  rolActor: RolUsuario,
): Promise<void> {
  if (rolActor !== 'contratista') {
    throw new NominaDomainError(
      'PERMISO_DENEGADO',
      'Solo el Contratista puede eliminar cargos definitivamente.',
    );
  }
  const db = await getDatabase();
  try {
    await db.execute(`DELETE FROM cargos WHERE id = ?`, [id]);
  } catch {
    throw new Error(
      'No se puede eliminar este cargo porque está asignado a uno o más trabajadores. Puede desactivarlo.',
    );
  }
}
