import { getDatabase } from '../db/driverFactory';
import {
  calcularDetalleNomina,
  NominaDomainError,
  type AsignacionVigenciaInput,
  type AsistenciaDiaInput,
} from '../domain/nomina';
import type {
  Ajuste,
  EstadoAsistencia,
  ModoPago,
  Nomina,
  NominaDetalle,
  NominaDetalleProduccion,
  ProduccionDetalle,
  RolUsuario,
  TipoAjuste,
  UnidadMedida,
} from '../types';

export interface LineaDestajoNomina {
  id: number;
  fecha: string;
  actividad_nombre: string;
  variante_nombre: string | null;
  unidad: UnidadMedida;
  cantidad_milesimas: number;
  tarifa_centavos: number;
  importe_centavos: number;
}

export interface TrabajadorNominaVista {
  trabajador_id: number;
  trabajador_nombre: string;
  trabajador_carnet: string;
  cargo_nombre: string;
  modo_pago: ModoPago;
  dias_efectivos_milesimas: number;
  salario_diario_aplicado_centavos: number;
  importe_jornal_centavos: number;
  importe_destajo_centavos: number;
  bonos_centavos: number;
  descuentos_centavos: number;
  adelantos_centavos: number;
  total_centavos: number;
  lineas_produccion: LineaDestajoNomina[];
  ajustes: Ajuste[];
  advertencias: string[];
}

export interface VistaNominaCompleta {
  nomina: Nomina | null;
  obra_id: number;
  obra_nombre: string;
  semana_inicio: string;
  semana_fin: string;
  estado: 'abierta' | 'cerrada' | 'sin_generar';
  total_centavos: number;
  cerrada_por_nombre: string | null;
  reabierta_por_nombre: string | null;
  trabajadores: TrabajadorNominaVista[];
  errores_calculo: string[];
}

export async function listarNominas(obraId?: number): Promise<
  Array<Nomina & { obra_nombre: string }>
> {
  const db = await getDatabase();
  const where = obraId ? 'WHERE n.obra_id = ?' : '';
  const params = obraId ? [obraId] : [];
  return db.query<Nomina & { obra_nombre: string }>(
    `SELECT n.*, o.nombre AS obra_nombre
     FROM nominas n
     JOIN obras o ON o.id = n.obra_id
     ${where}
     ORDER BY n.semana_inicio DESC, o.nombre ASC`,
    params,
  );
}

export async function asegurarNominaAbierta(
  obraId: number,
  semanaInicio: string,
  semanaFin: string,
): Promise<Nomina> {
  const db = await getDatabase();
  const existentes = await db.query<Nomina>(
    `SELECT * FROM nominas WHERE obra_id = ? AND semana_inicio = ?`,
    [obraId, semanaInicio],
  );
  if (existentes.length > 0) {
    return existentes[0];
  }

  const res = await db.execute(
    `INSERT INTO nominas (obra_id, semana_inicio, semana_fin, estado, total_centavos, creado_en)
     VALUES (?, ?, ?, 'abierta', 0, ?)`,
    [obraId, semanaInicio, semanaFin, new Date().toISOString()],
  );
  const rows = await db.query<Nomina>(`SELECT * FROM nominas WHERE id = ?`, [
    Number(res.lastInsertRowId ?? 0),
  ]);
  return rows[0];
}

export async function obtenerVistaNomina(
  obraId: number,
  semanaInicio: string,
  semanaFin: string,
): Promise<VistaNominaCompleta> {
  const db = await getDatabase();
  const obraRows = await db.query<{ nombre: string }>(
    `SELECT nombre FROM obras WHERE id = ?`,
    [obraId],
  );
  const obraNombre = obraRows[0]?.nombre ?? 'Obra';

  const nominaRows = await db.query<Nomina>(
    `SELECT * FROM nominas WHERE obra_id = ? AND semana_inicio = ?`,
    [obraId, semanaInicio],
  );
  const nomina = nominaRows[0] ?? null;

  let cerradaPorNombre: string | null = null;
  let reabiertaPorNombre: string | null = null;
  if (nomina?.cerrada_por) {
    const u = await db.query<{ nombre: string }>(
      `SELECT nombre FROM usuarios WHERE id = ?`,
      [nomina.cerrada_por],
    );
    cerradaPorNombre = u[0]?.nombre ?? null;
  }
  if (nomina?.reabierta_por) {
    const u = await db.query<{ nombre: string }>(
      `SELECT nombre FROM usuarios WHERE id = ?`,
      [nomina.reabierta_por],
    );
    reabiertaPorNombre = u[0]?.nombre ?? null;
  }

  // Si la nómina está CERRADA, se lee estrictamente desde las tablas congeladas
  if (nomina && nomina.estado === 'cerrada') {
    const detalles = await db.query<
      NominaDetalle & { trabajador_nombre: string; trabajador_carnet: string }
    >(
      `SELECT d.*, t.nombre AS trabajador_nombre, t.carnet AS trabajador_carnet
       FROM nomina_detalle d
       JOIN trabajadores t ON t.id = d.trabajador_id
       WHERE d.nomina_id = ?
       ORDER BY t.nombre ASC`,
      [nomina.id],
    );

    const ajustes = await db.query<Ajuste>(
      `SELECT * FROM ajustes WHERE nomina_id = ? ORDER BY creado_en ASC`,
      [nomina.id],
    );

    const trabajadoresVista: TrabajadorNominaVista[] = [];

    for (const det of detalles) {
      const prodCongelada = await db.query<NominaDetalleProduccion>(
        `SELECT * FROM nomina_detalle_produccion
         WHERE nomina_detalle_id = ?
         ORDER BY fecha ASC, id ASC`,
        [det.id],
      );

      const asigRows = await db.query<{ modo_pago: ModoPago; cargo_nombre: string }>(
        `SELECT a.modo_pago, c.nombre AS cargo_nombre
         FROM asignaciones a
         JOIN cargos c ON c.id = a.cargo_id
         WHERE a.trabajador_id = ? AND a.obra_id = ?
           AND a.fecha_inicio <= ?
           AND (a.fecha_fin IS NULL OR a.fecha_fin >= ?)
         ORDER BY a.fecha_inicio DESC
         LIMIT 1`,
        [det.trabajador_id, obraId, semanaFin, semanaInicio],
      );

      const modoPago = asigRows[0]?.modo_pago ?? 'jornal';
      const advertencias: string[] = [];
      if (modoPago === 'jornal' && prodCongelada.length > 0) {
        advertencias.push(
          'Este trabajador cobra por día; la producción registrada no se sumó a su nómina.',
        );
      }

      trabajadoresVista.push({
        trabajador_id: det.trabajador_id,
        trabajador_nombre: det.trabajador_nombre,
        trabajador_carnet: det.trabajador_carnet,
        cargo_nombre: asigRows[0]?.cargo_nombre ?? 'Asignado',
        modo_pago: modoPago,
        dias_efectivos_milesimas: det.dias_efectivos_milesimas,
        salario_diario_aplicado_centavos: det.salario_diario_aplicado_centavos,
        importe_jornal_centavos: det.importe_jornal_centavos,
        importe_destajo_centavos: det.importe_destajo_centavos,
        bonos_centavos: det.bonos_centavos,
        descuentos_centavos: det.descuentos_centavos,
        adelantos_centavos: det.adelantos_centavos,
        total_centavos: det.total_centavos,
        lineas_produccion: prodCongelada.map((p) => ({
          id: p.id,
          fecha: p.fecha,
          actividad_nombre: p.actividad_nombre,
          variante_nombre: p.variante_nombre,
          unidad: p.unidad,
          cantidad_milesimas: p.cantidad_milesimas,
          tarifa_centavos: p.tarifa_centavos,
          importe_centavos: p.importe_centavos,
        })),
        ajustes: ajustes.filter((a) => a.trabajador_id === det.trabajador_id),
        advertencias,
      });
    }

    return {
      nomina,
      obra_id: obraId,
      obra_nombre: obraNombre,
      semana_inicio: semanaInicio,
      semana_fin: semanaFin,
      estado: 'cerrada',
      total_centavos: nomina.total_centavos,
      cerrada_por_nombre: cerradaPorNombre,
      reabierta_por_nombre: reabiertaPorNombre,
      trabajadores: trabajadoresVista,
      errores_calculo: [],
    };
  }

  // Nómina abierta o aún no generada: calcular dinámicamente usando src/domain/nomina
  const asignaciones = await db.query<{
    trabajador_id: number;
    trabajador_nombre: string;
    trabajador_carnet: string;
    cargo_nombre: string;
    salario_diario_centavos: number;
    modo_pago: ModoPago;
    fecha_inicio: string;
    fecha_fin: string | null;
  }>(
    `SELECT
       a.trabajador_id,
       t.nombre AS trabajador_nombre,
       t.carnet AS trabajador_carnet,
       c.nombre AS cargo_nombre,
       a.salario_diario_centavos,
       a.modo_pago,
       a.fecha_inicio,
       a.fecha_fin
     FROM asignaciones a
     JOIN trabajadores t ON t.id = a.trabajador_id
     JOIN cargos c ON c.id = a.cargo_id
     WHERE a.obra_id = ?
       AND a.fecha_inicio <= ?
       AND (a.fecha_fin IS NULL OR a.fecha_fin >= ?)
     ORDER BY t.nombre ASC, a.fecha_inicio DESC`,
    [obraId, semanaFin, semanaInicio],
  );

  const asistencias = await db.query<{
    trabajador_id: number;
    fecha: string;
    estado: EstadoAsistencia;
  }>(
    `SELECT trabajador_id, fecha, estado
     FROM asistencia
     WHERE obra_id = ? AND fecha >= ? AND fecha <= ?`,
    [obraId, semanaInicio, semanaFin],
  );

  const producciones = await db.query<ProduccionDetalle>(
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
     WHERE p.obra_id = ? AND p.fecha >= ? AND p.fecha <= ?
     ORDER BY p.fecha ASC, p.id ASC`,
    [obraId, semanaInicio, semanaFin],
  );

  const ajustes = nomina
    ? await db.query<Ajuste>(
        `SELECT * FROM ajustes WHERE nomina_id = ? ORDER BY creado_en ASC`,
        [nomina.id],
      )
    : [];

  // Reunir IDs únicos de trabajadores presentes en asignaciones, asistencia, producción o ajustes
  const trabajadorIds = new Set<number>();
  for (const a of asignaciones) trabajadorIds.add(a.trabajador_id);
  for (const asis of asistencias) trabajadorIds.add(asis.trabajador_id);
  for (const prod of producciones) trabajadorIds.add(prod.trabajador_id);
  for (const aj of ajustes) trabajadorIds.add(aj.trabajador_id);

  const erroresCalculo: string[] = [];
  const trabajadoresVista: TrabajadorNominaVista[] = [];

  if (trabajadorIds.size > 0) {
    const idsList = Array.from(trabajadorIds);
    const placeholders = idsList.map(() => '?').join(',');
    const trabRows = await db.query<{ id: number; nombre: string; carnet: string }>(
      `SELECT id, nombre, carnet FROM trabajadores WHERE id IN (${placeholders}) ORDER BY nombre ASC`,
      idsList,
    );

    for (const trab of trabRows) {
      const asigsTrab = asignaciones.filter((a) => a.trabajador_id === trab.id);
      const principalAsig = asigsTrab[0];
      const modoPago: ModoPago = principalAsig?.modo_pago ?? 'jornal';
      const salarioBase = principalAsig?.salario_diario_centavos ?? 0;

      const asisTrab: AsistenciaDiaInput[] = asistencias
        .filter((a) => a.trabajador_id === trab.id)
        .map((a) => ({ fecha: a.fecha, estado: a.estado }));

      const asigVigencias: AsignacionVigenciaInput[] = asigsTrab.map((a) => ({
        obraId,
        modoPago: a.modo_pago,
        salarioDiarioCentavos: a.salario_diario_centavos,
        fechaInicio: a.fecha_inicio,
        fechaFin: a.fecha_fin,
      }));

      const prodTrab = producciones.filter((p) => p.trabajador_id === trab.id);
      const ajustesTrab = ajustes.filter((a) => a.trabajador_id === trab.id);

      const bonosCentavos = ajustesTrab
        .filter((a) => a.tipo === 'bono')
        .reduce((acc, a) => acc + a.monto_centavos, 0);
      const descuentosCentavos = ajustesTrab
        .filter((a) => a.tipo === 'descuento')
        .reduce((acc, a) => acc + a.monto_centavos, 0);
      const adelantosCentavos = ajustesTrab
        .filter((a) => a.tipo === 'adelanto')
        .reduce((acc, a) => acc + a.monto_centavos, 0);

      try {
        const calculo = calcularDetalleNomina({
          modoPago,
          diasEfectivosMilesimas: 0,
          salarioDiarioCentavos: salarioBase,
          asistenciasPorDia: asisTrab,
          asignacionesPorDia: asigVigencias,
          obraId,
          produccion: prodTrab.map((p) => ({
            id: p.id,
            fecha: p.fecha,
            cantidadMilesimas: p.cantidad_milesimas,
            tarifaCentavos: p.tarifa_centavos,
            actividadNombre: p.actividad_nombre,
            varianteNombre: p.variante_nombre,
          })),
          bonosCentavos,
          descuentosCentavos,
          adelantosCentavos,
          semanaInicio,
          semanaFin,
        });

        trabajadoresVista.push({
          trabajador_id: trab.id,
          trabajador_nombre: trab.nombre,
          trabajador_carnet: trab.carnet,
          cargo_nombre: principalAsig?.cargo_nombre ?? 'Sin cargo',
          modo_pago: modoPago,
          dias_efectivos_milesimas: calculo.diasEfectivosMilesimas,
          salario_diario_aplicado_centavos: calculo.salarioDiarioAplicadoCentavos,
          importe_jornal_centavos: calculo.importeJornalCentavos,
          importe_destajo_centavos: calculo.importeDestajoCentavos,
          bonos_centavos: calculo.bonosCentavos,
          descuentos_centavos: calculo.descuentosCentavos,
          adelantos_centavos: calculo.adelantosCentavos,
          total_centavos: calculo.totalCentavos,
          lineas_produccion: prodTrab.map((p) => ({
            id: p.id,
            fecha: p.fecha,
            actividad_nombre: p.actividad_nombre,
            variante_nombre: p.variante_nombre,
            unidad: p.unidad,
            cantidad_milesimas: p.cantidad_milesimas,
            tarifa_centavos: p.tarifa_centavos,
            importe_centavos: p.importe_centavos,
          })),
          ajustes: ajustesTrab,
          advertencias: calculo.advertencias,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error de cálculo';
        erroresCalculo.push(`${trab.nombre}: ${msg}`);
        trabajadoresVista.push({
          trabajador_id: trab.id,
          trabajador_nombre: trab.nombre,
          trabajador_carnet: trab.carnet,
          cargo_nombre: principalAsig?.cargo_nombre ?? 'Sin cargo',
          modo_pago: modoPago,
          dias_efectivos_milesimas: 0,
          salario_diario_aplicado_centavos: salarioBase,
          importe_jornal_centavos: 0,
          importe_destajo_centavos: 0,
          bonos_centavos: bonosCentavos,
          descuentos_centavos: descuentosCentavos,
          adelantos_centavos: adelantosCentavos,
          total_centavos: 0,
          lineas_produccion: prodTrab.map((p) => ({
            id: p.id,
            fecha: p.fecha,
            actividad_nombre: p.actividad_nombre,
            variante_nombre: p.variante_nombre,
            unidad: p.unidad,
            cantidad_milesimas: p.cantidad_milesimas,
            tarifa_centavos: p.tarifa_centavos,
            importe_centavos: p.importe_centavos,
          })),
          ajustes: ajustesTrab,
          advertencias: [msg],
        });
      }
    }
  }

  const totalCentavos = trabajadoresVista.reduce((sum, t) => sum + t.total_centavos, 0);

  return {
    nomina,
    obra_id: obraId,
    obra_nombre: obraNombre,
    semana_inicio: semanaInicio,
    semana_fin: semanaFin,
    estado: nomina ? nomina.estado : 'sin_generar',
    total_centavos: totalCentavos,
    cerrada_por_nombre: cerradaPorNombre,
    reabierta_por_nombre: reabiertaPorNombre,
    trabajadores: trabajadoresVista,
    errores_calculo: erroresCalculo,
  };
}

export async function agregarAjusteNomina(datos: {
  obra_id: number;
  semana_inicio: string;
  semana_fin: string;
  trabajador_id: number;
  tipo: TipoAjuste;
  monto_centavos: number;
  motivo: string;
  creado_por: number;
}): Promise<number> {
  if (!Number.isInteger(datos.monto_centavos) || datos.monto_centavos <= 0) {
    throw new Error('El monto del ajuste debe ser mayor que cero.');
  }
  if (!datos.motivo.trim()) {
    throw new Error('Debe indicar el motivo del ajuste.');
  }

  const nomina = await asegurarNominaAbierta(
    datos.obra_id,
    datos.semana_inicio,
    datos.semana_fin,
  );
  if (nomina.estado === 'cerrada') {
    throw new NominaDomainError(
      'NOMINA_CERRADA',
      'No se pueden agregar ajustes a una nómina cerrada.',
    );
  }

  const db = await getDatabase();
  const res = await db.execute(
    `INSERT INTO ajustes (nomina_id, trabajador_id, tipo, monto_centavos, motivo, creado_por, creado_en)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      nomina.id,
      datos.trabajador_id,
      datos.tipo,
      datos.monto_centavos,
      datos.motivo.trim(),
      datos.creado_por,
      new Date().toISOString(),
    ],
  );
  return Number(res.lastInsertRowId ?? 0);
}

export async function actualizarAjusteNomina(
  ajusteId: number,
  datos: {
    tipo: TipoAjuste;
    monto_centavos: number;
    motivo: string;
  },
): Promise<void> {
  if (!Number.isInteger(datos.monto_centavos) || datos.monto_centavos <= 0) {
    throw new Error('El monto del ajuste debe ser mayor que cero.');
  }
  if (!datos.motivo.trim()) {
    throw new Error('Debe indicar el motivo del ajuste.');
  }

  const db = await getDatabase();
  const rows = await db.query<{ estado: string }>(
    `SELECT n.estado
     FROM ajustes a
     JOIN nominas n ON n.id = a.nomina_id
     WHERE a.id = ?`,
    [ajusteId],
  );
  if (rows.length === 0) {
    throw new Error('Ajuste no encontrado.');
  }
  if (rows[0].estado === 'cerrada') {
    throw new NominaDomainError(
      'NOMINA_CERRADA',
      'No se puede editar un ajuste de una nómina cerrada.',
    );
  }

  await db.execute(
    `UPDATE ajustes SET tipo = ?, monto_centavos = ?, motivo = ? WHERE id = ?`,
    [datos.tipo, datos.monto_centavos, datos.motivo.trim(), ajusteId],
  );
}

export async function eliminarAjusteNomina(ajusteId: number): Promise<void> {
  const db = await getDatabase();
  const rows = await db.query<{ estado: string }>(
    `SELECT n.estado
     FROM ajustes a
     JOIN nominas n ON n.id = a.nomina_id
     WHERE a.id = ?`,
    [ajusteId],
  );
  if (rows.length === 0) return;
  if (rows[0].estado === 'cerrada') {
    throw new NominaDomainError(
      'NOMINA_CERRADA',
      'No se puede eliminar un ajuste de una nómina cerrada.',
    );
  }
  await db.execute(`DELETE FROM ajustes WHERE id = ?`, [ajusteId]);
}

export async function cerrarNomina(
  obraId: number,
  semanaInicio: string,
  semanaFin: string,
  usuarioId: number,
): Promise<number> {
  const nomina = await asegurarNominaAbierta(obraId, semanaInicio, semanaFin);
  if (nomina.estado === 'cerrada') {
    throw new NominaDomainError(
      'NOMINA_CERRADA',
      'Esta nómina ya se encuentra cerrada.',
    );
  }

  const vista = await obtenerVistaNomina(obraId, semanaInicio, semanaFin);
  if (vista.errores_calculo.length > 0) {
    throw new Error(
      `No se puede cerrar la nómina porque existen errores de cálculo:\n${vista.errores_calculo.join('\n')}`,
    );
  }
  if (vista.trabajadores.length === 0) {
    throw new Error(
      'No hay trabajadores asignados ni movimientos registrados para cerrar esta nómina.',
    );
  }

  const db = await getDatabase();
  const ahora = new Date().toISOString();

  await db.runInTransaction(async () => {
    // Limpiar posibles detalles previos si hubiera residuos
    await db.execute(`DELETE FROM nomina_detalle WHERE nomina_id = ?`, [nomina.id]);

    for (const trab of vista.trabajadores) {
      const detRes = await db.execute(
        `INSERT INTO nomina_detalle (
           nomina_id, trabajador_id, dias_efectivos_milesimas,
           salario_diario_aplicado_centavos, importe_jornal_centavos,
           importe_destajo_centavos, bonos_centavos, descuentos_centavos,
           adelantos_centavos, total_centavos, creado_en
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          nomina.id,
          trab.trabajador_id,
          trab.dias_efectivos_milesimas,
          trab.salario_diario_aplicado_centavos,
          trab.importe_jornal_centavos,
          trab.importe_destajo_centavos,
          trab.bonos_centavos,
          trab.descuentos_centavos,
          trab.adelantos_centavos,
          trab.total_centavos,
          ahora,
        ],
      );

      let nominaDetalleId = Number(detRes.lastInsertRowId ?? 0);
      if (!nominaDetalleId) {
        const dRow = await db.query<{ id: number }>(
          `SELECT id FROM nomina_detalle WHERE nomina_id = ? AND trabajador_id = ?`,
          [nomina.id, trab.trabajador_id],
        );
        nominaDetalleId = dRow[0].id;
      }

      // Congelar líneas de producción en nomina_detalle_produccion
      for (const linea of trab.lineas_produccion) {
        await db.execute(
          `INSERT INTO nomina_detalle_produccion (
             nomina_detalle_id, fecha, actividad_nombre, variante_nombre,
             unidad, cantidad_milesimas, tarifa_centavos, importe_centavos, creado_en
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            nominaDetalleId,
            linea.fecha,
            linea.actividad_nombre,
            linea.variante_nombre,
            linea.unidad,
            linea.cantidad_milesimas,
            linea.tarifa_centavos,
            linea.importe_centavos,
            ahora,
          ],
        );

        // Vincular produccion.nomina_id
        await db.execute(`UPDATE produccion SET nomina_id = ? WHERE id = ?`, [
          nomina.id,
          linea.id,
        ]);
      }
    }

    await db.execute(
      `UPDATE nominas
       SET estado = 'cerrada', total_centavos = ?, cerrada_por = ?, cerrada_en = ?
       WHERE id = ?`,
      [vista.total_centavos, usuarioId, ahora, nomina.id],
    );
  });

  return nomina.id;
}

export async function reabrirNomina(
  nominaId: number,
  usuarioId: number,
  rolActor: RolUsuario,
): Promise<void> {
  if (rolActor !== 'contratista') {
    throw new NominaDomainError(
      'PERMISO_DENEGADO',
      'Solo el Contratista puede reabrir una nómina cerrada.',
    );
  }

  const db = await getDatabase();
  const rows = await db.query<Nomina>(`SELECT * FROM nominas WHERE id = ?`, [nominaId]);
  if (rows.length === 0) {
    throw new Error('Nómina no encontrada.');
  }
  if (rows[0].estado !== 'cerrada') {
    throw new Error('La nómina ya se encuentra abierta.');
  }

  const ahora = new Date().toISOString();
  await db.runInTransaction(async () => {
    await db.execute(
      `UPDATE produccion SET nomina_id = NULL WHERE nomina_id = ?`,
      [nominaId],
    );
    await db.execute(`DELETE FROM nomina_detalle WHERE nomina_id = ?`, [nominaId]);
    await db.execute(
      `UPDATE nominas
       SET estado = 'abierta', reabierta_por = ?, reabierta_en = ?
       WHERE id = ?`,
      [usuarioId, ahora, nominaId],
    );
  });
}
