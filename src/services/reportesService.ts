import { getDatabase } from '../db/driverFactory';
import type { UnidadMedida } from '../types';
import {
  obtenerVistaNomina,
  type LineaDestajoNomina,
  type TrabajadorNominaVista,
} from './nominaService';

export interface FilaHistorialPagos {
  nomina_id: number;
  semana_inicio: string;
  semana_fin: string;
  estado: 'abierta' | 'cerrada';
  obra_id: number;
  obra_nombre: string;
  trabajador_id: number;
  trabajador_nombre: string;
  dias_efectivos_milesimas: number;
  importe_jornal_centavos: number;
  importe_destajo_centavos: number;
  bonos_centavos: number;
  descuentos_centavos: number;
  adelantos_centavos: number;
  total_centavos: number;
}

export interface FilaTotalesPorObra {
  obra_id: number;
  obra_nombre: string;
  nominas_cerradas: number;
  importe_jornal_centavos: number;
  importe_destajo_centavos: number;
  bonos_centavos: number;
  descuentos_centavos: number;
  adelantos_centavos: number;
  total_centavos: number;
}

export interface FilaTotalesPorCargo {
  cargo_nombre: string;
  trabajadores_distintos: number;
  importe_jornal_centavos: number;
  importe_destajo_centavos: number;
  total_centavos: number;
}

export interface FilaProduccionPorActividad {
  actividad_id: number;
  actividad_nombre: string;
  variante_id: number | null;
  variante_nombre: string | null;
  unidad: UnidadMedida;
  lineas: number;
  cantidad_milesimas: number;
  importe_centavos: number;
}

export interface ReciboIndividualTrabajador {
  obra_nombre: string;
  semana_inicio: string;
  semana_fin: string;
  estado_nomina: string;
  trabajador: TrabajadorNominaVista;
}

export async function reporteNominaSemanalObra(
  obraId: number,
  semanaInicio: string,
  semanaFin: string,
) {
  return obtenerVistaNomina(obraId, semanaInicio, semanaFin);
}

export async function reporteReciboIndividualTrabajador(
  obraId: number,
  semanaInicio: string,
  semanaFin: string,
  trabajadorId: number,
): Promise<ReciboIndividualTrabajador | null> {
  const vista = await obtenerVistaNomina(obraId, semanaInicio, semanaFin);
  const trab = vista.trabajadores.find((t) => t.trabajador_id === trabajadorId);
  if (!trab) return null;
  return {
    obra_nombre: vista.obra_nombre,
    semana_inicio: vista.semana_inicio,
    semana_fin: vista.semana_fin,
    estado_nomina: vista.estado,
    trabajador: trab,
  };
}

export async function reporteHistorialPagos(filtros: {
  fechaInicio: string;
  fechaFin: string;
  obraId?: number;
  trabajadorId?: number;
}): Promise<FilaHistorialPagos[]> {
  const db = await getDatabase();
  const conds: string[] = ['n.semana_inicio >= ?', 'n.semana_fin <= ?'];
  const params: Array<string | number> = [filtros.fechaInicio, filtros.fechaFin];

  if (filtros.obraId) {
    conds.push('n.obra_id = ?');
    params.push(filtros.obraId);
  }
  if (filtros.trabajadorId) {
    conds.push('d.trabajador_id = ?');
    params.push(filtros.trabajadorId);
  }

  return db.query<FilaHistorialPagos>(
    `SELECT
       n.id AS nomina_id,
       n.semana_inicio,
       n.semana_fin,
       n.estado,
       n.obra_id,
       o.nombre AS obra_nombre,
       d.trabajador_id,
       t.nombre AS trabajador_nombre,
       d.dias_efectivos_milesimas,
       d.importe_jornal_centavos,
       d.importe_destajo_centavos,
       d.bonos_centavos,
       d.descuentos_centavos,
       d.adelantos_centavos,
       d.total_centavos
     FROM nomina_detalle d
     JOIN nominas n ON n.id = d.nomina_id
     JOIN obras o ON o.id = n.obra_id
     JOIN trabajadores t ON t.id = d.trabajador_id
     WHERE ${conds.join(' AND ')}
     ORDER BY n.semana_inicio DESC, o.nombre ASC, t.nombre ASC`,
    params,
  );
}

export async function reporteTotalesPorObraYCargo(filtros: {
  fechaInicio: string;
  fechaFin: string;
}): Promise<{
  porObra: FilaTotalesPorObra[];
  porCargo: FilaTotalesPorCargo[];
}> {
  const db = await getDatabase();

  const porObra = await db.query<FilaTotalesPorObra>(
    `SELECT
       o.id AS obra_id,
       o.nombre AS obra_nombre,
       COUNT(DISTINCT n.id) AS nominas_cerradas,
       COALESCE(SUM(d.importe_jornal_centavos), 0) AS importe_jornal_centavos,
       COALESCE(SUM(d.importe_destajo_centavos), 0) AS importe_destajo_centavos,
       COALESCE(SUM(d.bonos_centavos), 0) AS bonos_centavos,
       COALESCE(SUM(d.descuentos_centavos), 0) AS descuentos_centavos,
       COALESCE(SUM(d.adelantos_centavos), 0) AS adelantos_centavos,
       COALESCE(SUM(d.total_centavos), 0) AS total_centavos
     FROM nominas n
     JOIN obras o ON o.id = n.obra_id
     JOIN nomina_detalle d ON d.nomina_id = n.id
     WHERE n.estado = 'cerrada'
       AND n.semana_inicio >= ?
       AND n.semana_fin <= ?
     GROUP BY o.id, o.nombre
     ORDER BY total_centavos DESC`,
    [filtros.fechaInicio, filtros.fechaFin],
  );

  const porCargo = await db.query<FilaTotalesPorCargo>(
    `SELECT
       COALESCE(
         (
           SELECT c.nombre
           FROM asignaciones a
           JOIN cargos c ON c.id = a.cargo_id
           WHERE a.trabajador_id = d.trabajador_id
             AND a.obra_id = n.obra_id
             AND a.fecha_inicio <= n.semana_fin
             AND (a.fecha_fin IS NULL OR a.fecha_fin >= n.semana_inicio)
           ORDER BY a.fecha_inicio DESC
           LIMIT 1
         ),
         'Sin cargo'
       ) AS cargo_nombre,
       COUNT(DISTINCT d.trabajador_id) AS trabajadores_distintos,
       COALESCE(SUM(d.importe_jornal_centavos), 0) AS importe_jornal_centavos,
       COALESCE(SUM(d.importe_destajo_centavos), 0) AS importe_destajo_centavos,
       COALESCE(SUM(d.total_centavos), 0) AS total_centavos
     FROM nomina_detalle d
     JOIN nominas n ON n.id = d.nomina_id
     WHERE n.estado = 'cerrada'
       AND n.semana_inicio >= ?
       AND n.semana_fin <= ?
     GROUP BY cargo_nombre
     ORDER BY total_centavos DESC`,
    [filtros.fechaInicio, filtros.fechaFin],
  );

  return { porObra, porCargo };
}

export async function reporteProduccionPorActividad(filtros: {
  fechaInicio: string;
  fechaFin: string;
  obraId?: number;
}): Promise<FilaProduccionPorActividad[]> {
  const db = await getDatabase();
  const conds: string[] = ['p.fecha >= ?', 'p.fecha <= ?'];
  const params: Array<string | number> = [filtros.fechaInicio, filtros.fechaFin];

  if (filtros.obraId) {
    conds.push('p.obra_id = ?');
    params.push(filtros.obraId);
  }

  return db.query<FilaProduccionPorActividad>(
    `SELECT
       a.id AS actividad_id,
       a.nombre AS actividad_nombre,
       v.id AS variante_id,
       v.nombre AS variante_nombre,
       a.unidad AS unidad,
       COUNT(*) AS lineas,
       SUM(p.cantidad_milesimas) AS cantidad_milesimas,
       SUM(p.importe_centavos) AS importe_centavos
     FROM produccion p
     JOIN actividades a ON a.id = p.actividad_id
     LEFT JOIN actividad_variantes v ON v.id = p.variante_id
     WHERE ${conds.join(' AND ')}
     GROUP BY a.id, a.nombre, v.id, v.nombre, a.unidad
     ORDER BY importe_centavos DESC, a.nombre ASC, v.nombre ASC`,
    params,
  );
}

export type { LineaDestajoNomina };
