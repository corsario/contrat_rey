import { getDatabase } from '../db/driverFactory';
import { asegurarFechaValida, NominaDomainError } from '../domain/nomina';
import type { AsignacionDetalle, ModoPago, RolUsuario } from '../types';

export async function listarAsignaciones(filtros?: {
  obraId?: number;
  trabajadorId?: number;
  soloActivas?: boolean;
}): Promise<AsignacionDetalle[]> {
  const db = await getDatabase();
  const condiciones: string[] = [];
  const params: Array<string | number> = [];

  if (filtros?.obraId) {
    condiciones.push('a.obra_id = ?');
    params.push(filtros.obraId);
  }
  if (filtros?.trabajadorId) {
    condiciones.push('a.trabajador_id = ?');
    params.push(filtros.trabajadorId);
  }
  if (filtros?.soloActivas) {
    condiciones.push('a.activa = 1');
  }

  const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
  return db.query<AsignacionDetalle>(
    `SELECT
       a.*,
       t.nombre AS trabajador_nombre,
       t.carnet AS trabajador_carnet,
       o.nombre AS obra_nombre,
       c.nombre AS cargo_nombre
     FROM asignaciones a
     JOIN trabajadores t ON t.id = a.trabajador_id
     JOIN obras o ON o.id = a.obra_id
     JOIN cargos c ON c.id = a.cargo_id
     ${where}
     ORDER BY a.activa DESC, t.nombre ASC, a.fecha_inicio DESC`,
    params,
  );
}

export async function crearAsignacion(datos: {
  trabajador_id: number;
  obra_id: number;
  cargo_id: number;
  salario_diario_centavos: number;
  modo_pago: ModoPago;
  fecha_inicio: string;
  fecha_fin?: string | null;
  activa?: boolean;
}): Promise<number> {
  asegurarFechaValida(datos.fecha_inicio, 'fecha de inicio');
  if (datos.fecha_fin) {
    asegurarFechaValida(datos.fecha_fin, 'fecha de fin');
    if (datos.fecha_fin < datos.fecha_inicio) {
      throw new Error('La fecha de fin no puede ser anterior a la fecha de inicio.');
    }
  }
  if (
    !Number.isInteger(datos.salario_diario_centavos) ||
    datos.salario_diario_centavos < 0
  ) {
    throw new Error('El salario diario debe ser mayor o igual a cero.');
  }

  const db = await getDatabase();
  const duplicada = await db.query<{ id: number }>(
    `SELECT id FROM asignaciones
     WHERE trabajador_id = ? AND obra_id = ? AND fecha_inicio = ?`,
    [datos.trabajador_id, datos.obra_id, datos.fecha_inicio],
  );
  if (duplicada.length > 0) {
    throw new Error(
      'Ya existe una asignación para ese trabajador, obra y fecha de inicio.',
    );
  }

  const res = await db.execute(
    `INSERT INTO asignaciones (
       trabajador_id, obra_id, cargo_id, salario_diario_centavos,
       modo_pago, fecha_inicio, fecha_fin, activa, creado_en
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      datos.trabajador_id,
      datos.obra_id,
      datos.cargo_id,
      datos.salario_diario_centavos,
      datos.modo_pago,
      datos.fecha_inicio,
      datos.fecha_fin || null,
      datos.activa === false ? 0 : 1,
      new Date().toISOString(),
    ],
  );
  return Number(res.lastInsertRowId ?? 0);
}

export async function actualizarAsignacion(
  id: number,
  datos: {
    cargo_id: number;
    salario_diario_centavos: number;
    modo_pago: ModoPago;
    fecha_inicio: string;
    fecha_fin?: string | null;
    activa: boolean;
  },
): Promise<void> {
  asegurarFechaValida(datos.fecha_inicio, 'fecha de inicio');
  if (datos.fecha_fin) {
    asegurarFechaValida(datos.fecha_fin, 'fecha de fin');
    if (datos.fecha_fin < datos.fecha_inicio) {
      throw new Error('La fecha de fin no puede ser anterior a la fecha de inicio.');
    }
  }
  if (
    !Number.isInteger(datos.salario_diario_centavos) ||
    datos.salario_diario_centavos < 0
  ) {
    throw new Error('El salario diario debe ser mayor o igual a cero.');
  }

  const db = await getDatabase();
  await db.execute(
    `UPDATE asignaciones
     SET cargo_id = ?, salario_diario_centavos = ?, modo_pago = ?,
         fecha_inicio = ?, fecha_fin = ?, activa = ?
     WHERE id = ?`,
    [
      datos.cargo_id,
      datos.salario_diario_centavos,
      datos.modo_pago,
      datos.fecha_inicio,
      datos.fecha_fin || null,
      datos.activa ? 1 : 0,
      id,
    ],
  );
}

export async function eliminarAsignacionDefinitivo(
  id: number,
  rolActor: RolUsuario,
): Promise<void> {
  if (rolActor !== 'contratista') {
    throw new NominaDomainError(
      'PERMISO_DENEGADO',
      'Solo el Contratista puede eliminar asignaciones definitivamente.',
    );
  }
  const db = await getDatabase();
  await db.execute(`DELETE FROM asignaciones WHERE id = ?`, [id]);
}

export async function obtenerAsignacionVigenteTrabajadorObra(
  trabajadorId: number,
  obraId: number,
  fecha: string,
): Promise<AsignacionDetalle | null> {
  const db = await getDatabase();
  const rows = await db.query<AsignacionDetalle>(
    `SELECT
       a.*,
       t.nombre AS trabajador_nombre,
       t.carnet AS trabajador_carnet,
       o.nombre AS obra_nombre,
       c.nombre AS cargo_nombre
     FROM asignaciones a
     JOIN trabajadores t ON t.id = a.trabajador_id
     JOIN obras o ON o.id = a.obra_id
     JOIN cargos c ON c.id = a.cargo_id
     WHERE a.trabajador_id = ? AND a.obra_id = ?
       AND a.fecha_inicio <= ?
       AND (a.fecha_fin IS NULL OR a.fecha_fin >= ?)
     ORDER BY a.activa DESC, a.fecha_inicio DESC
     LIMIT 1`,
    [trabajadorId, obraId, fecha, fecha],
  );
  return rows[0] ?? null;
}
