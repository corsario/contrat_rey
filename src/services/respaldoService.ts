import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { getDatabase } from '../db/driverFactory';
import { CURRENT_SCHEMA_VERSION } from '../db/migrations';
import { hoyISO } from '../utils/date';

export const TABLAS_RESPALDO = [
  'usuarios',
  'trabajadores',
  'cargos',
  'obras',
  'asignaciones',
  'asistencia',
  'nominas',
  'ajustes',
  'nomina_detalle',
  'actividades',
  'actividad_variantes',
  'tarifas_obra',
  'produccion',
  'nomina_detalle_produccion',
] as const;

export type NombreTablaRespaldo = (typeof TABLAS_RESPALDO)[number];

export interface ArchivoRespaldoV1 {
  app: 'ObraPago';
  formato_version: 1;
  schema_version: number;
  exportado_en: string;
  tablas: Record<NombreTablaRespaldo, Array<Record<string, unknown>>>;
}

const REMINDER_KEY = 'obrapago_respaldo_recordatorio_v1';

export interface ConfigRecordatorioRespaldo {
  activado: boolean;
  cadaDias: number;
  ultimoRespaldoEn: string | null;
}

export function obtenerConfigRecordatorio(): ConfigRecordatorioRespaldo {
  try {
    const raw = localStorage.getItem(REMINDER_KEY);
    if (!raw) {
      return { activado: false, cadaDias: 7, ultimoRespaldoEn: null };
    }
    const parsed = JSON.parse(raw) as Partial<ConfigRecordatorioRespaldo>;
    return {
      activado: Boolean(parsed.activado),
      cadaDias: typeof parsed.cadaDias === 'number' && parsed.cadaDias > 0 ? parsed.cadaDias : 7,
      ultimoRespaldoEn: parsed.ultimoRespaldoEn ?? null,
    };
  } catch {
    return { activado: false, cadaDias: 7, ultimoRespaldoEn: null };
  }
}

export function guardarConfigRecordatorio(cfg: ConfigRecordatorioRespaldo): void {
  localStorage.setItem(REMINDER_KEY, JSON.stringify(cfg));
}

export function debeMostrarRecordatorioRespaldo(): boolean {
  const cfg = obtenerConfigRecordatorio();
  if (!cfg.activado) return false;
  if (!cfg.ultimoRespaldoEn) return true;
  const ultimo = new Date(cfg.ultimoRespaldoEn).getTime();
  if (Number.isNaN(ultimo)) return true;
  const diffDias = (Date.now() - ultimo) / (1000 * 60 * 60 * 24);
  return diffDias >= cfg.cadaDias;
}

export async function generarObjetoRespaldo(): Promise<ArchivoRespaldoV1> {
  const db = await getDatabase();
  const tablas = {} as Record<NombreTablaRespaldo, Array<Record<string, unknown>>>;

  for (const tabla of TABLAS_RESPALDO) {
    tablas[tabla] = await db.query<Record<string, unknown>>(
      `SELECT * FROM ${tabla} ORDER BY id ASC`,
    );
  }

  return {
    app: 'ObraPago',
    formato_version: 1,
    schema_version: CURRENT_SCHEMA_VERSION,
    exportado_en: new Date().toISOString(),
    tablas,
  };
}

export async function exportarRespaldoJSON(): Promise<void> {
  const respaldo = await generarObjetoRespaldo();
  const json = JSON.stringify(respaldo, null, 2);
  const nombreArchivo = `obrapago_respaldo_v1_${hoyISO()}.json`;

  if (Capacitor.isNativePlatform()) {
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const saved = await Filesystem.writeFile({
      path: nombreArchivo,
      data: btoa(binary),
      directory: Directory.Cache,
    });
    await Share.share({
      title: nombreArchivo,
      text: 'Respaldo completo de base de datos ObraPago',
      url: saved.uri,
      dialogTitle: 'Guardar o compartir respaldo',
    });
  } else {
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nombreArchivo;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const cfg = obtenerConfigRecordatorio();
  guardarConfigRecordatorio({ ...cfg, ultimoRespaldoEn: new Date().toISOString() });
}

export function validarArchivoRespaldo(rawText: string): ArchivoRespaldoV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('El archivo seleccionado no contiene JSON válido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Estructura de respaldo inválida.');
  }

  const obj = parsed as Partial<ArchivoRespaldoV1>;
  if (obj.app !== 'ObraPago' || obj.formato_version !== 1) {
    throw new Error('El archivo no corresponde a un respaldo compatible de ObraPago v1.');
  }

  if (
    typeof obj.schema_version !== 'number' ||
    obj.schema_version < 1 ||
    obj.schema_version > CURRENT_SCHEMA_VERSION
  ) {
    throw new Error(
      `Versión de esquema no soportada (${String(obj.schema_version)}). Se esperaba <= ${CURRENT_SCHEMA_VERSION}.`,
    );
  }

  if (!obj.tablas || typeof obj.tablas !== 'object') {
    throw new Error('El archivo de respaldo no contiene el bloque de tablas.');
  }

  for (const tabla of TABLAS_RESPALDO) {
    if (!Array.isArray(obj.tablas[tabla])) {
      throw new Error(`Falta la tabla obligatoria "${tabla}" en el respaldo.`);
    }
  }

  // Validación básica de integridad referencial antes de tocar la base actual
  const tablas = obj.tablas;
  const userIds = new Set(tablas.usuarios.map((r) => Number(r.id)));
  const trabIds = new Set(tablas.trabajadores.map((r) => Number(r.id)));
  const cargoIds = new Set(tablas.cargos.map((r) => Number(r.id)));
  const obraIds = new Set(tablas.obras.map((r) => Number(r.id)));
  const actIds = new Set(tablas.actividades.map((r) => Number(r.id)));
  const varIds = new Set(tablas.actividad_variantes.map((r) => Number(r.id)));
  const nominaIds = new Set(tablas.nominas.map((r) => Number(r.id)));
  const nominaDetIds = new Set(tablas.nomina_detalle.map((r) => Number(r.id)));

  if (tablas.usuarios.length === 0) {
    throw new Error('El respaldo debe contener al menos un usuario.');
  }

  for (const a of tablas.asignaciones) {
    if (
      !trabIds.has(Number(a.trabajador_id)) ||
      !obraIds.has(Number(a.obra_id)) ||
      !cargoIds.has(Number(a.cargo_id))
    ) {
      throw new Error('Integridad referencial inválida en asignaciones.');
    }
  }

  for (const p of tablas.produccion) {
    if (
      !obraIds.has(Number(p.obra_id)) ||
      !trabIds.has(Number(p.trabajador_id)) ||
      !actIds.has(Number(p.actividad_id)) ||
      !userIds.has(Number(p.creado_por))
    ) {
      throw new Error('Integridad referencial inválida en líneas de producción.');
    }
    if (p.variante_id !== null && p.variante_id !== undefined && !varIds.has(Number(p.variante_id))) {
      throw new Error('Integridad referencial inválida: variante inexistente en producción.');
    }
    if (p.nomina_id !== null && p.nomina_id !== undefined && !nominaIds.has(Number(p.nomina_id))) {
      throw new Error('Integridad referencial inválida: nómina inexistente en producción.');
    }
  }

  for (const nd of tablas.nomina_detalle) {
    if (!nominaIds.has(Number(nd.nomina_id)) || !trabIds.has(Number(nd.trabajador_id))) {
      throw new Error('Integridad referencial inválida en detalle de nómina.');
    }
  }

  for (const ndp of tablas.nomina_detalle_produccion) {
    if (!nominaDetIds.has(Number(ndp.nomina_detalle_id))) {
      throw new Error('Integridad referencial inválida en detalle de producción congelado.');
    }
  }

  return obj as ArchivoRespaldoV1;
}

export async function restaurarRespaldoJSON(respaldo: ArchivoRespaldoV1): Promise<void> {
  const db = await getDatabase();
  const ordenBorrado = [...TABLAS_RESPALDO].reverse();

  await db.runInTransaction(async () => {
    for (const tabla of ordenBorrado) {
      await db.execute(`DELETE FROM ${tabla}`);
    }

    for (const tabla of TABLAS_RESPALDO) {
      const filas = respaldo.tablas[tabla];
      for (const fila of filas) {
        const cols = Object.keys(fila);
        if (cols.length === 0) continue;
        const placeholders = cols.map(() => '?').join(', ');
        const valores = cols.map((c) => {
          const val = fila[c];
          if (val === undefined) return null;
          return val as string | number | null;
        });
        await db.execute(
          `INSERT INTO ${tabla} (${cols.join(', ')}) VALUES (${placeholders})`,
          valores,
        );
      }
    }
  });
}
