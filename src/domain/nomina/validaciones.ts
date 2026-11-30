import { validarFechaISO } from '../../utils/date';
import { NominaDomainError } from './errors';

export function asegurarFechaValida(fecha: string, contexto = 'fecha'): void {
  if (!validarFechaISO(fecha)) {
    throw new NominaDomainError(
      'FECHA_INVALIDA',
      `La ${contexto} "${fecha}" no tiene un formato válido (AAAA-MM-DD).`,
    );
  }
}

export function asegurarFechaEnSemana(
  fecha: string,
  semanaInicio: string,
  semanaFin: string,
): void {
  asegurarFechaValida(fecha, 'fecha de registro');
  asegurarFechaValida(semanaInicio, 'fecha de inicio de semana');
  asegurarFechaValida(semanaFin, 'fecha de fin de semana');

  if (semanaInicio > semanaFin) {
    throw new NominaDomainError(
      'FECHA_INVALIDA',
      'La fecha de inicio de la semana no puede ser posterior a la fecha de fin.',
    );
  }

  if (fecha < semanaInicio || fecha > semanaFin) {
    throw new NominaDomainError(
      'FECHA_FUERA_DE_SEMANA',
      `La fecha ${fecha} está fuera de la semana de la nómina (${semanaInicio} a ${semanaFin}).`,
    );
  }
}

export function validarEnteroNoNegativo(valor: number, etiqueta: string): void {
  if (!Number.isInteger(valor) || valor < 0) {
    throw new NominaDomainError(
      'IMPORTE_INVALIDO',
      `El campo "${etiqueta}" debe ser un número entero mayor o igual a cero.`,
    );
  }
}

export function validarCarnetUnico(
  carnet: string,
  existentes: Array<{ id: number; carnet: string }>,
  excluirId?: number,
): void {
  const normalizado = carnet.trim().toLowerCase();
  if (!normalizado) {
    throw new NominaDomainError('CARNET_DUPLICADO', 'El carnet de identidad es obligatorio.');
  }
  const duplicado = existentes.find(
    (item) => item.id !== excluirId && item.carnet.trim().toLowerCase() === normalizado,
  );
  if (duplicado) {
    throw new NominaDomainError(
      'CARNET_DUPLICADO',
      `Ya existe un trabajador registrado con el carnet "${carnet.trim()}".`,
    );
  }
}

export function validarNombreUnico(
  nombre: string,
  existentes: Array<{ id: number; nombre: string }>,
  entidad: string,
  excluirId?: number,
): void {
  const normalizado = nombre.trim().toLowerCase();
  if (!normalizado) {
    throw new NominaDomainError(
      'NOMBRE_DUPLICADO',
      `El nombre de ${entidad} es obligatorio.`,
    );
  }
  const duplicado = existentes.find(
    (item) => item.id !== excluirId && item.nombre.trim().toLowerCase() === normalizado,
  );
  if (duplicado) {
    throw new NominaDomainError(
      'NOMBRE_DUPLICADO',
      `Ya existe un registro de ${entidad} con el nombre "${nombre.trim()}".`,
    );
  }
}

export function resolverTarifaVigente(params: {
  tarifaObraCentavos?: number | null;
  tarifaVarianteCentavos?: number | null;
  tarifaActividadCentavos: number;
}): number {
  if (params.tarifaObraCentavos !== undefined && params.tarifaObraCentavos !== null) {
    if (!Number.isInteger(params.tarifaObraCentavos) || params.tarifaObraCentavos < 0) {
      throw new NominaDomainError('TARIFA_INVALIDA', 'La tarifa por obra no es válida.');
    }
    return params.tarifaObraCentavos;
  }

  if (
    params.tarifaVarianteCentavos !== undefined &&
    params.tarifaVarianteCentavos !== null
  ) {
    if (
      !Number.isInteger(params.tarifaVarianteCentavos) ||
      params.tarifaVarianteCentavos < 0
    ) {
      throw new NominaDomainError('TARIFA_INVALIDA', 'La tarifa de variante no es válida.');
    }
    return params.tarifaVarianteCentavos;
  }

  if (
    !Number.isInteger(params.tarifaActividadCentavos) ||
    params.tarifaActividadCentavos < 0
  ) {
    throw new NominaDomainError('TARIFA_INVALIDA', 'La tarifa base de actividad no es válida.');
  }

  return params.tarifaActividadCentavos;
}
