import type { EstadoAsistencia, ModoPago } from '../../types';
import { NominaDomainError } from './errors';
import {
  asegurarFechaEnSemana,
  asegurarFechaValida,
  validarEnteroNoNegativo,
} from './validaciones';

export interface LineaProduccionInput {
  id?: number;
  fecha: string;
  cantidadMilesimas: number;
  tarifaCentavos: number;
  actividadNombre?: string;
  varianteNombre?: string | null;
}

export interface AsistenciaDiaInput {
  fecha: string;
  estado: EstadoAsistencia;
}

export interface AsignacionVigenciaInput {
  obraId: number;
  modoPago: ModoPago;
  salarioDiarioCentavos: number;
  fechaInicio: string;
  fechaFin: string | null;
}

export interface CalcularDetalleNominaInput {
  modoPago: ModoPago;
  diasEfectivosMilesimas: number;
  salarioDiarioCentavos: number;
  produccion: LineaProduccionInput[];
  bonosCentavos: number;
  descuentosCentavos: number;
  adelantosCentavos: number;
  semanaInicio: string;
  semanaFin: string;
  nominaCerrada?: boolean;
  /**
   * Opcional: si se proveen asistencias diarias y asignaciones vigentes,
   * el cálculo de jornal evalúa cada día contra la asignación vigente en esa fecha.
   */
  asistenciasPorDia?: AsistenciaDiaInput[];
  asignacionesPorDia?: AsignacionVigenciaInput[];
  obraId?: number;
}

export interface CalcularDetalleNominaOutput {
  diasEfectivosMilesimas: number;
  salarioDiarioAplicadoCentavos: number;
  importeJornalCentavos: number;
  importeDestajoCentavos: number;
  bonosCentavos: number;
  descuentosCentavos: number;
  adelantosCentavos: number;
  totalCentavos: number;
  advertencias: string[];
}

/**
 * Redondeo entero half-up de (cantidadMilesimas * tarifaCentavos) / 1000.
 * Usa BigInt para evitar cualquier deriva de punto flotante o desbordamiento.
 */
export function multiplicarMilesimasPorCentavosHalfUp(
  milesimas: number,
  centavos: number,
): number {
  const prod = BigInt(milesimas) * BigInt(centavos);
  if (prod >= 0n) {
    return Number((prod + 500n) / 1000n);
  }
  return -Number((-prod + 500n) / 1000n);
}

export function calcularImporteLineaCentavos(params: {
  cantidadMilesimas: number;
  tarifaCentavos: number;
}): number {
  const { cantidadMilesimas, tarifaCentavos } = params;

  if (!Number.isInteger(cantidadMilesimas) || cantidadMilesimas <= 0) {
    throw new NominaDomainError(
      'CANTIDAD_INVALIDA',
      'La cantidad de producción debe ser mayor que cero.',
    );
  }

  if (!Number.isInteger(tarifaCentavos) || tarifaCentavos < 0) {
    throw new NominaDomainError(
      'TARIFA_INVALIDA',
      'La tarifa por unidad de producción no puede ser negativa.',
    );
  }

  return multiplicarMilesimasPorCentavosHalfUp(cantidadMilesimas, tarifaCentavos);
}

export function estadoAsistenciaAMilesimas(estado: EstadoAsistencia): number {
  switch (estado) {
    case 'presente':
      return 1000;
    case 'medio_dia':
      return 500;
    case 'ausente':
    case 'permiso':
      return 0;
  }
}

export function calcularDiasEfectivosMilesimas(estados: EstadoAsistencia[]): number {
  let total = 0;
  for (const estado of estados) {
    total += estadoAsistenciaAMilesimas(estado);
  }
  return total;
}

function buscarAsignacionEnFecha(
  fecha: string,
  asignaciones: AsignacionVigenciaInput[],
  obraId?: number,
): AsignacionVigenciaInput | undefined {
  const candidatas = asignaciones
    .filter((a) => {
      if (obraId !== undefined && a.obraId !== obraId) return false;
      if (a.fechaInicio > fecha) return false;
      if (a.fechaFin !== null && a.fechaFin < fecha) return false;
      return true;
    })
    .sort((a, b) => (a.fechaInicio < b.fechaInicio ? 1 : -1));

  return candidatas[0];
}

export function calcularDetalleNomina(
  input: CalcularDetalleNominaInput,
): CalcularDetalleNominaOutput {
  if (input.nominaCerrada) {
    throw new NominaDomainError(
      'NOMINA_CERRADA',
      'La nómina está cerrada y no se puede modificar ni recalcular.',
    );
  }

  asegurarFechaValida(input.semanaInicio, 'fecha de inicio de semana');
  asegurarFechaValida(input.semanaFin, 'fecha de fin de semana');
  if (input.semanaInicio > input.semanaFin) {
    throw new NominaDomainError(
      'FECHA_INVALIDA',
      'La fecha de inicio de semana no puede ser posterior a la fecha de fin.',
    );
  }

  validarEnteroNoNegativo(input.diasEfectivosMilesimas, 'días efectivos');
  validarEnteroNoNegativo(input.salarioDiarioCentavos, 'salario diario');
  validarEnteroNoNegativo(input.bonosCentavos, 'bonos');
  validarEnteroNoNegativo(input.descuentosCentavos, 'descuentos');
  validarEnteroNoNegativo(input.adelantosCentavos, 'adelantos');

  const advertencias: string[] = [];

  // Validar todas las líneas de producción sin importar el modo de pago
  let sumaDestajoValidadoCentavos = 0;
  for (const linea of input.produccion) {
    asegurarFechaEnSemana(linea.fecha, input.semanaInicio, input.semanaFin);
    const importeLinea = calcularImporteLineaCentavos({
      cantidadMilesimas: linea.cantidadMilesimas,
      tarifaCentavos: linea.tarifaCentavos,
    });
    sumaDestajoValidadoCentavos += importeLinea;
  }

  let diasEfectivosMilesimas = input.diasEfectivosMilesimas;
  let importeJornalCentavos = 0;
  let salarioDiarioAplicadoCentavos = input.salarioDiarioCentavos;

  if (
    input.asistenciasPorDia &&
    input.asistenciasPorDia.length > 0 &&
    input.asignacionesPorDia &&
    input.asignacionesPorDia.length > 0
  ) {
    let diasCalc = 0;
    let jornalCalc = 0;
    let ultimoSalarioVisto = input.salarioDiarioCentavos;

    for (const asistencia of input.asistenciasPorDia) {
      asegurarFechaEnSemana(asistencia.fecha, input.semanaInicio, input.semanaFin);
      const milesimasDia = estadoAsistenciaAMilesimas(asistencia.estado);
      diasCalc += milesimasDia;

      if (milesimasDia > 0) {
        const asigVigente = buscarAsignacionEnFecha(
          asistencia.fecha,
          input.asignacionesPorDia,
          input.obraId,
        );
        if (asigVigente) {
          validarEnteroNoNegativo(asigVigente.salarioDiarioCentavos, 'salario diario de asignación');
          ultimoSalarioVisto = asigVigente.salarioDiarioCentavos;
          if (asigVigente.modoPago === 'jornal' || asigVigente.modoPago === 'mixto') {
            jornalCalc += multiplicarMilesimasPorCentavosHalfUp(
              milesimasDia,
              asigVigente.salarioDiarioCentavos,
            );
          }
        } else if (input.modoPago === 'jornal' || input.modoPago === 'mixto') {
          jornalCalc += multiplicarMilesimasPorCentavosHalfUp(
            milesimasDia,
            input.salarioDiarioCentavos,
          );
        }
      }
    }

    diasEfectivosMilesimas = diasCalc;
    importeJornalCentavos = jornalCalc;
    salarioDiarioAplicadoCentavos = ultimoSalarioVisto;
  } else {
    if (input.modoPago === 'jornal' || input.modoPago === 'mixto') {
      importeJornalCentavos = multiplicarMilesimasPorCentavosHalfUp(
        diasEfectivosMilesimas,
        input.salarioDiarioCentavos,
      );
    } else {
      importeJornalCentavos = 0;
    }
  }

  let importeDestajoCentavos = 0;
  if (input.modoPago === 'destajo' || input.modoPago === 'mixto') {
    importeDestajoCentavos = sumaDestajoValidadoCentavos;
  } else if (input.modoPago === 'jornal') {
    importeDestajoCentavos = 0;
    if (input.produccion.length > 0) {
      advertencias.push(
        'Este trabajador cobra por día; la producción registrada no se sumará a su nómina.',
      );
    }
  }

  const totalCentavos =
    importeJornalCentavos +
    importeDestajoCentavos +
    input.bonosCentavos -
    input.descuentosCentavos -
    input.adelantosCentavos;

  if (totalCentavos < 0) {
    throw new NominaDomainError(
      'TOTAL_NEGATIVO',
      'El total neto de la nómina no puede ser negativo. Revise los descuentos y adelantos.',
    );
  }

  return {
    diasEfectivosMilesimas,
    salarioDiarioAplicadoCentavos,
    importeJornalCentavos,
    importeDestajoCentavos,
    bonosCentavos: input.bonosCentavos,
    descuentosCentavos: input.descuentosCentavos,
    adelantosCentavos: input.adelantosCentavos,
    totalCentavos,
    advertencias,
  };
}
