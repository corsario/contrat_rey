import { getDatabase } from '../db/driverFactory';
import {
  asegurarFechaValida,
  calcularImporteLineaCentavos,
  NominaDomainError,
} from '../domain/nomina';
import type { ProduccionDetalle, RolUsuario } from '../types';
import { getRangoSemanaISO } from '../utils/date';
import { resolverTarifaParaObra } from './tarifasObraService';

async function verificarSemanaAbiertaParaProduccion(
  obraId: number,
  fecha: string,
): Promise<void> {
  const db = await getDatabase();
  const { semanaInicio } = getRangoSemanaISO(fecha);
  const nominas = await db.query<{ id: number; estado: string }>(
    `SELECT id, estado FROM nominas WHERE obra_id = ? AND semana_inicio = ?`,
    [obraId, semanaInicio],
  );
  if (nominas.length > 0 && nominas[0].estado === 'cerrada') {
    throw new Error(
      'No se puede registrar ni editar producción porque la nómina de esta obra y semana está cerrada.',
    );
  }
}

export async function listarProduccionPorRango(filtros: {
  obraId?: number;
  trabajadorId?: number;
  fechaInicio: string;
  fechaFin: string;
}): Promise<ProduccionDetalle[]> {
  const db = await getDatabase();
  const condiciones: string[] = ['p.fecha >= ?', 'p.fecha <= ?'];
  const params: Array<string | number> = [filtros.fechaInicio, filtros.fechaFin];

  if (filtros.obraId) {
    condiciones.push('p.obra_id = ?');
    params.push(filtros.obraId);
  }
  if (filtros.trabajadorId) {
    condiciones.push('p.trabajador_id = ?');
    params.push(filtros.trabajadorId);
  }

  return db.query<ProduccionDetalle>(
    `SELECT
       p.*,
       o.nombre AS obra_nombre,
       t.nombre AS trabajador_nombre,
       a.nombre AS actividad_nombre,
       v.nombre AS variante_nombre,
       a.unidad AS unidad
     FROM produccion p
     JOIN obras o ON o.id = p.obra_id
     JOIN trabajadores t ON t.id = p.trabajador_id
     JOIN actividades a ON a.id = p.actividad_id
     LEFT JOIN actividad_variantes v ON v.id = p.variante_id
     WHERE ${condiciones.join(' AND ')}
     ORDER BY p.fecha DESC, p.id DESC`,
    params,
  );
}

export async function registrarProduccion(datos: {
  obra_id: number;
  trabajador_id: number;
  actividad_id: number;
  variante_id: number | null;
  fecha: string;
  cantidad_milesimas: number;
  observaciones?: string | null;
  creado_por: number;
}): Promise<number> {
  asegurarFechaValida(datos.fecha, 'fecha de producción');
  await verificarSemanaAbiertaParaProduccion(datos.obra_id, datos.fecha);

  const { tarifaCentavos } = await resolverTarifaParaObra(
    datos.obra_id,
    datos.actividad_id,
    datos.variante_id,
  );

  const importeCentavos = calcularImporteLineaCentavos({
    cantidadMilesimas: datos.cantidad_milesimas,
    tarifaCentavos,
  });

  const db = await getDatabase();
  const res = await db.execute(
    `INSERT INTO produccion (
       obra_id, trabajador_id, actividad_id, variante_id, fecha,
       cantidad_milesimas, tarifa_centavos, importe_centavos,
       nomina_id, observaciones, creado_por, creado_en
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
    [
      datos.obra_id,
      datos.trabajador_id,
      datos.actividad_id,
      datos.variante_id,
      datos.fecha,
      datos.cantidad_milesimas,
      tarifaCentavos,
      importeCentavos,
      datos.observaciones?.trim() || null,
      datos.creado_por,
      new Date().toISOString(),
    ],
  );
  return Number(res.lastInsertRowId ?? 0);
}

export async function actualizarProduccion(
  id: number,
  datos: {
    cantidad_milesimas: number;
    observaciones?: string | null;
  },
): Promise<void> {
  const db = await getDatabase();
  const rows = await db.query<{
    id: number;
    obra_id: number;
    fecha: string;
    tarifa_centavos: number;
    nomina_id: number | null;
  }>(`SELECT id, obra_id, fecha, tarifa_centavos, nomina_id FROM produccion WHERE id = ?`, [id]);

  if (rows.length === 0) {
    throw new Error('Registro de producción no encontrado.');
  }

  const actual = rows[0];
  if (actual.nomina_id !== null) {
    throw new Error(
      'Esta línea de producción ya pertenece a una nómina cerrada y no se puede editar.',
    );
  }
  await verificarSemanaAbiertaParaProduccion(actual.obra_id, actual.fecha);

  const nuevoImporte = calcularImporteLineaCentavos({
    cantidadMilesimas: datos.cantidad_milesimas,
    tarifaCentavos: actual.tarifa_centavos,
  });

  await db.execute(
    `UPDATE produccion SET cantidad_milesimas = ?, importe_centavos = ?, observaciones = ? WHERE id = ?`,
    [datos.cantidad_milesimas, nuevoImporte, datos.observaciones?.trim() || null, id],
  );
}

export async function eliminarProduccionDefinitivo(
  id: number,
  rolActor: RolUsuario,
): Promise<void> {
  if (rolActor !== 'contratista') {
    throw new NominaDomainError(
      'PERMISO_DENEGADO',
      'Solo el Contratista puede eliminar líneas de producción definitivamente.',
    );
  }
  const db = await getDatabase();
  const rows = await db.query<{
    obra_id: number;
    fecha: string;
    nomina_id: number | null;
  }>(`SELECT obra_id, fecha, nomina_id FROM produccion WHERE id = ?`, [id]);

  if (rows.length === 0) return;
  if (rows[0].nomina_id !== null) {
    throw new Error(
      'No se puede eliminar una línea de producción vinculada a una nómina cerrada. Debe reabrir la nómina primero.',
    );
  }
  await verificarSemanaAbiertaParaProduccion(rows[0].obra_id, rows[0].fecha);
  await db.execute(`DELETE FROM produccion WHERE id = ?`, [id]);
}

export async function obtenerAcumuladoDiario(params: {
  obraId: number;
  trabajadorId: number;
  actividadId: number;
  varianteId: number | null;
  fecha: string;
}): Promise<{ cantidadMilesimas: number; importeCentavos: number; turnos: number }> {
  const db = await getDatabase();
  const rows =
    params.varianteId === null
      ? await db.query<{
          total_cant: number | null;
          total_imp: number | null;
          turnos: number;
        }>(
          `SELECT
             SUM(cantidad_milesimas) AS total_cant,
             SUM(importe_centavos) AS total_imp,
             COUNT(*) AS turnos
           FROM produccion
           WHERE obra_id = ? AND trabajador_id = ? AND actividad_id = ?
             AND variante_id IS NULL AND fecha = ?`,
          [params.obraId, params.trabajadorId, params.actividadId, params.fecha],
        )
      : await db.query<{
          total_cant: number | null;
          total_imp: number | null;
          turnos: number;
        }>(
          `SELECT
             SUM(cantidad_milesimas) AS total_cant,
             SUM(importe_centavos) AS total_imp,
             COUNT(*) AS turnos
           FROM produccion
           WHERE obra_id = ? AND trabajador_id = ? AND actividad_id = ?
             AND variante_id = ? AND fecha = ?`,
          [
            params.obraId,
            params.trabajadorId,
            params.actividadId,
            params.varianteId,
            params.fecha,
          ],
        );

  const row = rows[0];
  return {
    cantidadMilesimas: Number(row?.total_cant ?? 0),
    importeCentavos: Number(row?.total_imp ?? 0),
    turnos: Number(row?.turnos ?? 0),
  };
}
