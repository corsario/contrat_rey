import { Calendar, CheckSquare, MessageSquare, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { FeedbackBanner, type MensajeEstado } from '../components/FeedbackBanner';
import { calcularDiasEfectivosMilesimas } from '../domain/nomina';
import { listarAsignaciones } from '../services/asignacionesService';
import {
  guardarAsistencia,
  guardarAsistenciaMasivaDia,
  listarAsistenciaSemanaObra,
} from '../services/asistenciaService';
import { listarNominas } from '../services/nominaService';
import { listarObras } from '../services/obrasService';
import type { Asistencia, EstadoAsistencia, Obra } from '../types';
import {
  formatFechaCorta,
  getDiasSemana,
  getRangoSemanaISO,
  hoyISO,
  sumarDiasISO,
} from '../utils/date';
import { formatDias } from '../utils/quantity';

const CICLO_ESTADOS: EstadoAsistencia[] = ['presente', 'medio_dia', 'ausente', 'permiso'];

function etiquetaEstadoCorta(estado?: EstadoAsistencia): string {
  switch (estado) {
    case 'presente':
      return 'P';
    case 'medio_dia':
      return '1/2';
    case 'ausente':
      return 'A';
    case 'permiso':
      return 'L';
    default:
      return '—';
  }
}

function etiquetaEstadoLarga(estado: EstadoAsistencia): string {
  switch (estado) {
    case 'presente':
      return 'Presente (1 día)';
    case 'medio_dia':
      return 'Medio día (0,5)';
    case 'ausente':
      return 'Ausente (0)';
    case 'permiso':
      return 'Permiso (0)';
  }
}

function claseCeldaEstado(estado?: EstadoAsistencia): string {
  switch (estado) {
    case 'presente':
      return 'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold';
    case 'medio_dia':
      return 'border-amber-300 bg-amber-50 text-amber-900 font-semibold';
    case 'ausente':
      return 'border-red-300 bg-red-50 text-red-900 font-semibold';
    case 'permiso':
      return 'border-slate-300 bg-slate-100 text-slate-800 font-semibold';
    default:
      return 'border-slate-200 bg-white text-slate-400 hover:bg-slate-50';
  }
}

export const AsistenciaPage: React.FC = () => {
  const [obras, setObras] = useState<Obra[]>([]);
  const [obraId, setObraId] = useState<number>(0);
  const [semana, setSemana] = useState(() => getRangoSemanaISO());
  const [trabajadoresObra, setTrabajadoresObra] = useState<
    Array<{ id: number; nombre: string; cargo: string; modo: string }>
  >([]);
  const [asistencias, setAsistencias] = useState<Asistencia[]>([]);
  const [nominaCerrada, setNominaCerrada] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<MensajeEstado | null>(null);

  // Modal de edición detallada (estado + observaciones)
  const [celdaEditando, setCeldaEditando] = useState<{
    trabajadorId: number;
    trabajadorNombre: string;
    fecha: string;
    estado: EstadoAsistencia;
    observaciones: string;
  } | null>(null);

  const diasSemana = useMemo(() => getDiasSemana(semana.semanaInicio), [semana.semanaInicio]);

  const cargar = async () => {
    setCargando(true);
    try {
      const obs = await listarObras(true);
      setObras(obs);
      const idObra = obraId || obs[0]?.id || 0;
      if (!obraId && idObra) setObraId(idObra);

      if (!idObra) {
        setTrabajadoresObra([]);
        setAsistencias([]);
        setNominaCerrada(false);
        setCargando(false);
        return;
      }

      const [asigs, asis, nominas] = await Promise.all([
        listarAsignaciones({ obraId: idObra }),
        listarAsistenciaSemanaObra(idObra, semana.semanaInicio, semana.semanaFin),
        listarNominas(idObra),
      ]);

      const nom = nominas.find((n) => n.semana_inicio === semana.semanaInicio);
      setNominaCerrada(nom?.estado === 'cerrada');

      // Filtrar trabajadores con asignación vigente en algún día de la semana
      const mapTrab = new Map<number, { id: number; nombre: string; cargo: string; modo: string }>();
      for (const a of asigs) {
        if (
          a.fecha_inicio <= semana.semanaFin &&
          (a.fecha_fin === null || a.fecha_fin >= semana.semanaInicio)
        ) {
          if (!mapTrab.has(a.trabajador_id)) {
            mapTrab.set(a.trabajador_id, {
              id: a.trabajador_id,
              nombre: a.trabajador_nombre,
              cargo: a.cargo_nombre,
              modo: a.modo_pago,
            });
          }
        }
      }
      setTrabajadoresObra(Array.from(mapTrab.values()));
      setAsistencias(asis);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al cargar asistencia.',
      });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, [obraId, semana.semanaInicio]);

  const mapaAsistencia = useMemo(() => {
    const map = new Map<string, Asistencia>();
    for (const a of asistencias) {
      map.set(`${a.trabajador_id}_${a.fecha}`, a);
    }
    return map;
  }, [asistencias]);

  const alternarCeldaRapido = async (
    trabajadorId: number,
    fecha: string,
  ) => {
    if (nominaCerrada) {
      setMensaje({
        tipo: 'aviso',
        texto: 'La nómina de esta obra y semana está cerrada; no se puede editar la asistencia.',
      });
      return;
    }
    const actual = mapaAsistencia.get(`${trabajadorId}_${fecha}`);
    const idx = actual ? CICLO_ESTADOS.indexOf(actual.estado) : -1;
    const siguiente = CICLO_ESTADOS[(idx + 1) % CICLO_ESTADOS.length];
    try {
      await guardarAsistencia({
        trabajador_id: trabajadorId,
        obra_id: obraId,
        fecha,
        estado: siguiente,
        observaciones: actual?.observaciones ?? null,
      });
      await cargar();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo actualizar la asistencia.',
      });
    }
  };

  const marcarTodosPresentes = async (fecha: string) => {
    if (nominaCerrada || trabajadoresObra.length === 0) return;
    setMensaje(null);
    try {
      await guardarAsistenciaMasivaDia({
        obra_id: obraId,
        fecha,
        trabajadorIds: trabajadoresObra.map((t) => t.id),
        estado: 'presente',
      });
      setMensaje({
        tipo: 'exito',
        texto: `Todos marcados como Presente el ${formatFechaCorta(fecha)}.`,
      });
      await cargar();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al marcar asistencia masiva.',
      });
    }
  };

  const guardarDetalleModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!celdaEditando) return;
    try {
      await guardarAsistencia({
        trabajador_id: celdaEditando.trabajadorId,
        obra_id: obraId,
        fecha: celdaEditando.fecha,
        estado: celdaEditando.estado,
        observaciones: celdaEditando.observaciones,
      });
      setCeldaEditando(null);
      await cargar();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo guardar.',
      });
    }
  };

  const hoy = hoyISO();
  const diaRapido =
    diasSemana.find((d) => d.fecha === hoy)?.fecha ?? diasSemana[0]?.fecha;

  return (
    <div className="space-y-5">
      {/* Controles de obra y semana */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">Obra</label>
            <select
              value={obraId}
              onChange={(e) => setObraId(Number(e.target.value))}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              {obras.length === 0 && <option value={0}>Sin obras activas</option>}
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col justify-end">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Semana ({formatFechaCorta(semana.semanaInicio)} —{' '}
              {formatFechaCorta(semana.semanaFin)})
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSemana(getRangoSemanaISO(sumarDiasISO(semana.semanaInicio, -7)))
                }
                className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Anterior
              </button>
              <button
                type="button"
                onClick={() => setSemana(getRangoSemanaISO())}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Calendar className="h-3.5 w-3.5" />
                Hoy
              </button>
              <button
                type="button"
                onClick={() =>
                  setSemana(getRangoSemanaISO(sumarDiasISO(semana.semanaInicio, 7)))
                }
                className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Siguiente
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <p className="text-xs text-slate-600">
            Toque un día para alternar: <strong>P</strong> Presente · <strong>1/2</strong> Medio día ·{' '}
            <strong>A</strong> Ausente · <strong>L</strong> Permiso
          </p>
          {!nominaCerrada && trabajadoresObra.length > 0 && diaRapido && (
            <button
              type="button"
              onClick={() => marcarTodosPresentes(diaRapido)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Todos Presente ({formatFechaCorta(diaRapido)})
            </button>
          )}
        </div>
      </div>

      {nominaCerrada && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Nómina cerrada para esta obra y semana: la cuadrícula es de solo lectura.
        </div>
      )}

      <FeedbackBanner mensaje={mensaje} onCerrar={() => setMensaje(null)} />

      {/* Cuadrícula semanal */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {cargando ? (
          <div className="p-8 text-center text-sm text-slate-500">Cargando cuadrícula...</div>
        ) : trabajadoresObra.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No hay trabajadores asignados a esta obra en la semana seleccionada.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Trabajador</th>
                  {diasSemana.map((d) => (
                    <th key={d.fecha} className="py-3 px-1.5 text-center">
                      <div>{d.etiquetaCorta}</div>
                      <div className="font-mono text-[11px] font-normal text-slate-500">
                        {d.diaNumero}
                      </div>
                    </th>
                  ))}
                  <th className="py-3 px-3 text-right">Días ef.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trabajadoresObra.map((trab) => {
                  const estadosTrab: EstadoAsistencia[] = [];
                  for (const d of diasSemana) {
                    const reg = mapaAsistencia.get(`${trab.id}_${d.fecha}`);
                    if (reg) estadosTrab.push(reg.estado);
                  }
                  const diasEfectivos = calcularDiasEfectivosMilesimas(estadosTrab);

                  return (
                    <tr key={trab.id} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-4">
                        <p className="text-sm font-medium text-slate-900">{trab.nombre}</p>
                        <p className="text-xs text-slate-500">
                          {trab.cargo} · {trab.modo}
                        </p>
                      </td>
                      {diasSemana.map((d) => {
                        const reg = mapaAsistencia.get(`${trab.id}_${d.fecha}`);
                        return (
                          <td key={d.fecha} className="py-2 px-1 text-center">
                            <div className="flex flex-col items-center gap-1">
                              <button
                                type="button"
                                disabled={nominaCerrada}
                                onClick={() => alternarCeldaRapido(trab.id, d.fecha)}
                                className={`min-h-[44px] min-w-[48px] rounded-lg border text-xs transition-colors ${claseCeldaEstado(
                                  reg?.estado,
                                )}`}
                                title={
                                  reg
                                    ? `${etiquetaEstadoLarga(reg.estado)}${reg.observaciones ? ` — ${reg.observaciones}` : ''}`
                                    : 'Sin marcar (tocar para marcar Presente)'
                                }
                              >
                                {etiquetaEstadoCorta(reg?.estado)}
                              </button>
                              <button
                                type="button"
                                disabled={nominaCerrada}
                                onClick={() =>
                                  setCeldaEditando({
                                    trabajadorId: trab.id,
                                    trabajadorNombre: trab.nombre,
                                    fecha: d.fecha,
                                    estado: reg?.estado ?? 'presente',
                                    observaciones: reg?.observaciones ?? '',
                                  })
                                }
                                aria-label={`Nota de ${trab.nombre} el ${d.fecha}`}
                                className={`inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded ${
                                  reg?.observaciones
                                    ? 'text-blue-700 font-medium'
                                    : 'text-slate-400 hover:text-slate-600'
                                }`}
                              >
                                <MessageSquare className="h-3 w-3" />
                                {reg?.observaciones ? 'Nota' : '+'}
                              </button>
                            </div>
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {formatDias(diasEfectivos)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal para estado y observaciones */}
      {celdaEditando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={guardarDetalleModal}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Asistencia y observaciones
                </h3>
                <p className="text-xs text-slate-600">
                  {celdaEditando.trabajadorNombre} · {formatFechaCorta(celdaEditando.fecha)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCeldaEditando(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Estado del día
              </label>
              <div className="grid grid-cols-2 gap-2">
                {CICLO_ESTADOS.map((est) => (
                  <button
                    key={est}
                    type="button"
                    onClick={() => setCeldaEditando({ ...celdaEditando, estado: est })}
                    className={`min-h-[44px] rounded-lg border px-3 text-xs font-medium ${
                      celdaEditando.estado === est
                        ? 'border-blue-700 bg-blue-50 text-blue-900 font-semibold'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {etiquetaEstadoLarga(est)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Observaciones
              </label>
              <textarea
                rows={3}
                value={celdaEditando.observaciones}
                onChange={(e) =>
                  setCeldaEditando({ ...celdaEditando, observaciones: e.target.value })
                }
                placeholder="Motivo de permiso, llegada tarde u observación..."
                className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCeldaEditando(null)}
                className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
