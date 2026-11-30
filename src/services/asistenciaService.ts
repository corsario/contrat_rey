import { getDatabase } from '../db/driverFactory';
import { asegurarFechaValida } from '../domain/nomina';
import type { Asistencia, EstadoAsistencia } from '../types';
import { getRangoSemanaISO } from '../utils/date';

export async function listarAsistenciaSemanaObra(
  obraId: number,
  semanaInicio: string,
  semanaFin: string,
): Promise<Asistencia[]> {
  const db = await getDatabase();
  return db.query<Asistencia>(
    `SELECT * FROM asistencia
     WHERE obra_id = ? AND fecha >= ? AND fecha <= ?
     ORDER BY fecha ASC, trabajador_id ASC`,
    [obraId, semanaInicio, semanaFin],
  );
}

async function verificarSemanaNoCerrada(obraId: number, fecha: string): Promise<void> {
  const db = await getDatabase();
  const { semanaInicio } = getRangoSemanaISO(fecha);
  const nominas = await db.query<{ estado: string }>(
    `SELECT estado FROM nominas WHERE obra_id = ? AND semana_inicio = ?`,
    [obraId, semanaInicio],
  );
  if (nominas.length > 0 && nominas[0].estado === 'cerrada') {
    throw new Error(
      'No se puede modificar la asistencia porque la nómina de esa obra y semana está cerrada.',
    );
  }
}

export async function guardarAsistencia(datos: {
  trabajador_id: number;
  obra_id: number;
  fecha: string;
  estado: EstadoAsistencia;
  observaciones?: string | null;
}): Promise<void> {
  asegurarFechaValida(datos.fecha, 'fecha de asistencia');
  await verificarSemanaNoCerrada(datos.obra_id, datos.fecha);

  const db = await getDatabase();
  const existente = await db.query<{ id: number }>(
    `SELECT id FROM asistencia WHERE trabajador_id = ? AND obra_id = ? AND fecha = ?`,
    [datos.trabajador_id, datos.obra_id, datos.fecha],
  );

  if (existente.length > 0) {
    await db.execute(
      `UPDATE asistencia SET estado = ?, observaciones = ? WHERE id = ?`,
      [datos.estado, datos.observaciones?.trim() || null, existente[0].id],
    );
  } else {
    await db.execute(
      `INSERT INTO asistencia (trabajador_id, obra_id, fecha, estado, observaciones, creado_en)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        datos.trabajador_id,
        datos.obra_id,
        datos.fecha,
        datos.estado,
        datos.observaciones?.trim() || null,
        new Date().toISOString(),
      ],
    );
  }
}

export async function guardarAsistenciaMasivaDia(datos: {
  obra_id: number;
  fecha: string;
  trabajadorIds: number[];
  estado: EstadoAsistencia;
}): Promise<void> {
  asegurarFechaValida(datos.fecha, 'fecha de asistencia');
  await verificarSemanaNoCerrada(datos.obra_id, datos.fecha);

  const db = await getDatabase();
  const ahora = new Date().toISOString();
  await db.runInTransaction(async () => {
    for (const trabajadorId of datos.trabajadorIds) {
      const existente = await db.query<{ id: number }>(
        `SELECT id FROM asistencia WHERE trabajador_id = ? AND obra_id = ? AND fecha = ?`,
        [trabajadorId, datos.obra_id, datos.fecha],
      );
      if (existente.length > 0) {
        await db.execute(
          `UPDATE asistencia SET estado = ? WHERE id = ?`,
          [datos.estado, existente[0].id],
        );
      } else {
        await db.execute(
          `INSERT INTO asistencia (trabajador_id, obra_id, fecha, estado, observaciones, creado_en)
           VALUES (?, ?, ?, ?, NULL, ?)`,
          [trabajadorId, datos.obra_id, datos.fecha, datos.estado, ahora],
        );
      }
    }
  });
}
