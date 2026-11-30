export type CodigoErrorNomina =
  | 'NOMINA_CERRADA'
  | 'TOTAL_NEGATIVO'
  | 'FECHA_INVALIDA'
  | 'FECHA_FUERA_DE_SEMANA'
  | 'CANTIDAD_INVALIDA'
  | 'TARIFA_INVALIDA'
  | 'IMPORTE_INVALIDO'
  | 'CARNET_DUPLICADO'
  | 'NOMBRE_DUPLICADO'
  | 'ASIGNACION_INEXISTENTE'
  | 'PERMISO_DENEGADO';

export class NominaDomainError extends Error {
  public readonly codigo: CodigoErrorNomina;

  constructor(codigo: CodigoErrorNomina, mensaje: string) {
    super(mensaje);
    this.name = 'NominaDomainError';
    this.codigo = codigo;
  }
}
