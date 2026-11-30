export type RolUsuario = 'contratista' | 'jefe_obra';

export type ModoPago = 'jornal' | 'destajo' | 'mixto';

export type EstadoAsistencia = 'presente' | 'ausente' | 'medio_dia' | 'permiso';

export type TipoAjuste = 'bono' | 'descuento' | 'adelanto';

export type EstadoNomina = 'abierta' | 'cerrada';

export type UnidadMedida = 'unidad' | 'm2' | 'm3' | 'ml' | 'global';

export interface Usuario {
  id: number;
  usuario: string;
  nombre: string;
  rol: RolUsuario;
  hash_contrasena: string;
  debe_cambiar_contrasena: number;
  activo: number;
  creado_en: string;
}

export interface UsuarioSesion {
  id: number;
  usuario: string;
  nombre: string;
  rol: RolUsuario;
  debe_cambiar_contrasena: boolean;
}

export interface Trabajador {
  id: number;
  nombre: string;
  carnet: string;
  telefono: string | null;
  activo: number;
  creado_en: string;
}

export interface Cargo {
  id: number;
  nombre: string;
  salario_diario_base_centavos: number;
  activo: number;
  creado_en: string;
}

export interface Obra {
  id: number;
  nombre: string;
  ubicacion: string | null;
  activa: number;
  creado_en: string;
}

export interface Asignacion {
  id: number;
  trabajador_id: number;
  obra_id: number;
  cargo_id: number;
  salario_diario_centavos: number;
  modo_pago: ModoPago;
  fecha_inicio: string;
  fecha_fin: string | null;
  activa: number;
  creado_en: string;
}

export interface AsignacionDetalle extends Asignacion {
  trabajador_nombre: string;
  trabajador_carnet: string;
  obra_nombre: string;
  cargo_nombre: string;
}

export interface Asistencia {
  id: number;
  trabajador_id: number;
  obra_id: number;
  fecha: string;
  estado: EstadoAsistencia;
  observaciones: string | null;
  creado_en: string;
}

export interface Ajuste {
  id: number;
  nomina_id: number;
  trabajador_id: number;
  tipo: TipoAjuste;
  monto_centavos: number;
  motivo: string;
  creado_por: number;
  creado_en: string;
}

export interface Nomina {
  id: number;
  obra_id: number;
  semana_inicio: string;
  semana_fin: string;
  estado: EstadoNomina;
  total_centavos: number;
  cerrada_por: number | null;
  cerrada_en: string | null;
  reabierta_por: number | null;
  reabierta_en: string | null;
  creado_en: string;
}

export interface NominaDetalle {
  id: number;
  nomina_id: number;
  trabajador_id: number;
  dias_efectivos_milesimas: number;
  salario_diario_aplicado_centavos: number;
  importe_jornal_centavos: number;
  importe_destajo_centavos: number;
  bonos_centavos: number;
  descuentos_centavos: number;
  adelantos_centavos: number;
  total_centavos: number;
  creado_en: string;
}

export interface Actividad {
  id: number;
  nombre: string;
  unidad: UnidadMedida;
  tarifa_base_centavos: number;
  activo: number;
  creado_en: string;
}

export interface ActividadVariante {
  id: number;
  actividad_id: number;
  nombre: string;
  tarifa_base_centavos: number;
  activo: number;
  creado_en: string;
}

export interface ActividadConVariantes extends Actividad {
  variantes: ActividadVariante[];
}

export interface TarifaObra {
  id: number;
  obra_id: number;
  actividad_id: number;
  variante_id: number | null;
  tarifa_centavos: number;
  creado_en: string;
}

export interface TarifaObraDetalle extends TarifaObra {
  obra_nombre: string;
  actividad_nombre: string;
  variante_nombre: string | null;
  unidad: UnidadMedida;
}

export interface Produccion {
  id: number;
  obra_id: number;
  trabajador_id: number;
  actividad_id: number;
  variante_id: number | null;
  fecha: string;
  cantidad_milesimas: number;
  tarifa_centavos: number;
  importe_centavos: number;
  nomina_id: number | null;
  observaciones: string | null;
  creado_por: number;
  creado_en: string;
}

export interface ProduccionDetalle extends Produccion {
  obra_nombre: string;
  trabajador_nombre: string;
  actividad_nombre: string;
  variante_nombre: string | null;
  unidad: UnidadMedida;
}

export interface NominaDetalleProduccion {
  id: number;
  nomina_detalle_id: number;
  fecha: string;
  actividad_nombre: string;
  variante_nombre: string | null;
  unidad: UnidadMedida;
  cantidad_milesimas: number;
  tarifa_centavos: number;
  importe_centavos: number;
  creado_en: string;
}
