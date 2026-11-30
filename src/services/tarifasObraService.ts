import { getDatabase } from '../db/driverFactory';
import { NominaDomainError, resolverTarifaVigente } from '../domain/nomina';
import type { RolUsuario, TarifaObraDetalle } from '../types';

export async function listarTarifasObra(obraId?: number): Promise<TarifaObraDetalle[]> {
  const db = await getDatabase();
  const where = obraId ? 'WHERE t.obra_id = ?' : '';
  const params = obraId ? [obraId] : [];
  return db.query<TarifaObraDetalle>(
    `SELECT
       t.*,
       o.nombre AS obra_nombre,
       a.nombre AS actividad_nombre,
       v.nombre AS variante_nombre,
       a.unidad AS unidad
     FROM tarifas_obra t
     JOIN obras o ON o.id = t.obra_id
     JOIN actividades a ON a.id = t.actividad_id
     LEFT JOIN actividad_variantes v ON v.id = t.variante_id
     ${where}
     ORDER BY o.nombre ASC, a.nombre ASC, v.nombre ASC`,
    params,
  );
}

export async function guardarTarifaObra(datos: {
  obra_id: number;
  actividad_id: number;
  variante_id: number | null;
  tarifa_centavos: number;
}): Promise<void> {
  if (!Number.isInteger(datos.tarifa_centavos) || datos.tarifa_centavos < 0) {
    throw new Error('La tarifa por obra debe ser mayor o igual a cero.');
  }

  const db = await getDatabase();
  const ahora = new Date().toISOString();

  if (datos.variante_id === null) {
    const existing = await db.query<{ id: number }>(
      `SELECT id FROM tarifas_obra
       WHERE obra_id = ? AND actividad_id = ? AND variante_id IS NULL`,
      [datos.obra_id, datos.actividad_id],
    );
    if (existing.length > 0) {
      await db.execute(
        `UPDATE tarifas_obra SET tarifa_centavos = ? WHERE id = ?`,
        [datos.tarifa_centavos, existing[0].id],
      );
    } else {
      await db.execute(
        `INSERT INTO tarifas_obra (obra_id, actividad_id, variante_id, tarifa_centavos, creado_en)
         VALUES (?, ?, NULL, ?, ?)`,
        [datos.obra_id, datos.actividad_id, datos.tarifa_centavos, ahora],
      );
    }
  } else {
    const existing = await db.query<{ id: number }>(
      `SELECT id FROM tarifas_obra
       WHERE obra_id = ? AND actividad_id = ? AND variante_id = ?`,
      [datos.obra_id, datos.actividad_id, datos.variante_id],
    );
    if (existing.length > 0) {
      await db.execute(
        `UPDATE tarifas_obra SET tarifa_centavos = ? WHERE id = ?`,
        [datos.tarifa_centavos, existing[0].id],
      );
    } else {
      await db.execute(
        `INSERT INTO tarifas_obra (obra_id, actividad_id, variante_id, tarifa_centavos, creado_en)
         VALUES (?, ?, ?, ?, ?)`,
        [datos.obra_id, datos.actividad_id, datos.variante_id, datos.tarifa_centavos, ahora],
      );
    }
  }
}

export async function eliminarTarifaObraDefinitivo(
  id: number,
  rolActor: RolUsuario,
): Promise<void> {
  if (rolActor !== 'contratista') {
    throw new NominaDomainError(
      'PERMISO_DENEGADO',
      'Solo el Contratista puede eliminar tarifas por obra definitivamente.',
    );
  }
  const db = await getDatabase();
  await db.execute(`DELETE FROM tarifas_obra WHERE id = ?`, [id]);
}

/**
 * Precedencia obligatoria:
 * 1. tarifas_obra
 * 2. actividad_variantes.tarifa_base_centavos
 * 3. actividades.tarifa_base_centavos
 */
export async function resolverTarifaParaObra(
  obraId: number,
  actividadId: number,
  varianteId: number | null,
): Promise<{
  tarifaCentavos: number;
  origen: 'tarifa_obra' | 'tarifa_variante' | 'tarifa_actividad';
}> {
  const db = await getDatabase();

  const tarifaObraRows =
    varianteId === null
      ? await db.query<{ tarifa_centavos: number }>(
          `SELECT tarifa_centavos FROM tarifas_obra
           WHERE obra_id = ? AND actividad_id = ? AND variante_id IS NULL`,
          [obraId, actividadId],
        )
      : await db.query<{ tarifa_centavos: number }>(
          `SELECT tarifa_centavos FROM tarifas_obra
           WHERE obra_id = ? AND actividad_id = ? AND variante_id = ?`,
          [obraId, actividadId, varianteId],
        );

  const actRows = await db.query<{ tarifa_base_centavos: number }>(
    `SELECT tarifa_base_centavos FROM actividades WHERE id = ?`,
    [actividadId],
  );
  if (actRows.length === 0) {
    throw new Error('La actividad seleccionada no existe.');
  }

  let tarifaVariante: number | null = null;
  if (varianteId !== null) {
    const varRows = await db.query<{ tarifa_base_centavos: number }>(
      `SELECT tarifa_base_centavos FROM actividad_variantes WHERE id = ?`,
      [varianteId],
    );
    if (varRows.length === 0) {
      throw new Error('La variante seleccionada no existe.');
    }
    tarifaVariante = varRows[0].tarifa_base_centavos;
  }

  const tarifaObra = tarifaObraRows[0]?.tarifa_centavos ?? null;
  const tarifaActividad = actRows[0].tarifa_base_centavos;

  const tarifaCentavos = resolverTarifaVigente({
    tarifaObraCentavos: tarifaObra,
    tarifaVarianteCentavos: tarifaVariante,
    tarifaActividadCentavos: tarifaActividad,
  });

  const origen =
    tarifaObra !== null
      ? 'tarifa_obra'
      : tarifaVariante !== null
        ? 'tarifa_variante'
        : 'tarifa_actividad';

  return { tarifaCentavos, origen };
}
