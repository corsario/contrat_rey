import { getDatabase } from '../db/driverFactory';
import type { UnidadMedida } from '../types';
import { getRangoSemanaISO } from '../utils/date';
import { obtenerVistaNomina } from './nominaService';

export interface TopActividadSemana {
  actividad_id: number;
  actividad_nombre: string;
  unidad: UnidadMedida;
  cantidad_milesimas: number;
  importe_centavos: number;
}

export interface ResumenDashboard {
  trabajadoresActivos: number;
  obrasActivas: number;
  totalSemanaCentavos: number;
  totalJornalSemanaCentavos: number;
  totalDestajoSemanaCentavos: number;
  nominasPendientes: Array<{
    obra_id: number;
    obra_nombre: string;
    estado: 'abierta' | 'sin_generar';
    total_estimado_centavos: number;
  }>;
  topActividadesSemana: TopActividadSemana[];
  semanaInicio: string;
  semanaFin: string;
}

export async function obtenerResumenDashboard(
  semanaInicioParam?: string,
  semanaFinParam?: string,
): Promise<ResumenDashboard> {
  const rango =
    semanaInicioParam && semanaFinParam
      ? { semanaInicio: semanaInicioParam, semanaFin: semanaFinParam }
      : getRangoSemanaISO();

  const db = await getDatabase();

  const trabRes = await db.query<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM trabajadores WHERE activo = 1`,
  );
  const obrasRows = await db.query<{ id: number; nombre: string }>(
    `SELECT id, nombre FROM obras WHERE activa = 1 ORDER BY nombre ASC`,
  );

  let totalSemanaCentavos = 0;
  let totalJornalSemanaCentavos = 0;
  let totalDestajoSemanaCentavos = 0;
  const nominasPendientes: ResumenDashboard['nominasPendientes'] = [];

  for (const obra of obrasRows) {
    const vista = await obtenerVistaNomina(
      obra.id,
      rango.semanaInicio,
      rango.semanaFin,
    );
    totalSemanaCentavos += vista.total_centavos;
    for (const t of vista.trabajadores) {
      totalJornalSemanaCentavos += t.importe_jornal_centavos;
      totalDestajoSemanaCentavos += t.importe_destajo_centavos;
    }
    if (vista.estado !== 'cerrada' && vista.trabajadores.length > 0) {
      nominasPendientes.push({
        obra_id: obra.id,
        obra_nombre: obra.nombre,
        estado: vista.estado === 'abierta' ? 'abierta' : 'sin_generar',
        total_estimado_centavos: vista.total_centavos,
      });
    }
  }

  const topActividadesSemana = await db.query<TopActividadSemana>(
    `SELECT
       a.id AS actividad_id,
       a.nombre AS actividad_nombre,
       a.unidad AS unidad,
       SUM(p.cantidad_milesimas) AS cantidad_milesimas,
       SUM(p.importe_centavos) AS importe_centavos
     FROM produccion p
     JOIN actividades a ON a.id = p.actividad_id
     WHERE p.fecha >= ? AND p.fecha <= ?
     GROUP BY a.id, a.nombre, a.unidad
     ORDER BY importe_centavos DESC
     LIMIT 5`,
    [rango.semanaInicio, rango.semanaFin],
  );

  return {
    trabajadoresActivos: Number(trabRes[0]?.cnt ?? 0),
    obrasActivas: obrasRows.length,
    totalSemanaCentavos,
    totalJornalSemanaCentavos,
    totalDestajoSemanaCentavos,
    nominasPendientes,
    topActividadesSemana,
    semanaInicio: rango.semanaInicio,
    semanaFin: rango.semanaFin,
  };
}
