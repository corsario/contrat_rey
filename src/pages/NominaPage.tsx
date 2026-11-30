import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Edit2,
  FileSpreadsheet,
  FileText,
  Lock,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FeedbackBanner, type MensajeEstado } from '../components/FeedbackBanner';
import { useAuth } from '../context/AuthContext';
import {
  exportarNominaSemanalExcel,
  exportarNominaSemanalPDF,
} from '../services/exportService';
import {
  actualizarAjusteNomina,
  agregarAjusteNomina,
  cerrarNomina,
  eliminarAjusteNomina,
  obtenerVistaNomina,
  reabrirNomina,
  type TrabajadorNominaVista,
  type VistaNominaCompleta,
} from '../services/nominaService';
import { listarObras } from '../services/obrasService';
import type { Ajuste, Obra, TipoAjuste } from '../types';
import {
  formatFechaCorta,
  formatFechaHora,
  getRangoSemanaISO,
  sumarDiasISO,
} from '../utils/date';
import { centavosToInput, formatCUP, pesosToCentavos } from '../utils/money';
import { formatCantidad, formatDias } from '../utils/quantity';

interface NominaPageProps {
  obraInicialId?: number;
  semanaInicial?: string;
}

export const NominaPage: React.FC<NominaPageProps> = ({
  obraInicialId,
  semanaInicial,
}) => {
  const { usuario, esContratista } = useAuth();
  const [obras, setObras] = useState<Obra[]>([]);
  const [obraId, setObraId] = useState<number>(obraInicialId ?? 0);
  const [semana, setSemana] = useState(() =>
    getRangoSemanaISO(semanaInicial),
  );
  const [vista, setVista] = useState<VistaNominaCompleta | null>(null);
  const [expandidos, setExpandidos] = useState<Record<number, boolean>>({});
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<MensajeEstado | null>(null);

  // Modal de ajuste
  const [formAjuste, setFormAjuste] = useState<{
    ajusteId?: number;
    trabajadorId: number;
    trabajadorNombre: string;
    tipo: TipoAjuste;
    montoPesos: string;
    motivo: string;
  } | null>(null);

  const [confirmCerrar, setConfirmCerrar] = useState(false);
  const [confirmReabrir, setConfirmReabrir] = useState(false);
  const [procesandoAccion, setProcesandoAccion] = useState(false);

  const cargar = async () => {
    setCargando(true);
    try {
      const obs = await listarObras();
      setObras(obs);
      const idObra = obraId || obraInicialId || obs[0]?.id || 0;
      if (!obraId && idObra) setObraId(idObra);

      if (!idObra) {
        setVista(null);
        setCargando(false);
        return;
      }

      const data = await obtenerVistaNomina(
        idObra,
        semana.semanaInicio,
        semana.semanaFin,
      );
      setVista(data);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al generar la vista de nómina.',
      });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, [obraId, semana.semanaInicio]);

  const toggleExpandir = (trabId: number) => {
    setExpandidos((prev) => ({ ...prev, [trabId]: !prev[trabId] }));
  };

  const handleGuardarAjuste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAjuste || !usuario || !obraId) return;
    setMensaje(null);
    try {
      const montoCentavos = pesosToCentavos(formAjuste.montoPesos);
      if (formAjuste.ajusteId) {
        await actualizarAjusteNomina(formAjuste.ajusteId, {
          tipo: formAjuste.tipo,
          monto_centavos: montoCentavos,
          motivo: formAjuste.motivo,
        });
        setMensaje({ tipo: 'exito', texto: 'Ajuste actualizado correctamente.' });
      } else {
        await agregarAjusteNomina({
          obra_id: obraId,
          semana_inicio: semana.semanaInicio,
          semana_fin: semana.semanaFin,
          trabajador_id: formAjuste.trabajadorId,
          tipo: formAjuste.tipo,
          monto_centavos: montoCentavos,
          motivo: formAjuste.motivo,
          creado_por: usuario.id,
        });
        setMensaje({ tipo: 'exito', texto: 'Ajuste agregado a la nómina abierta.' });
      }
      setFormAjuste(null);
      await cargar();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo guardar el ajuste.',
      });
    }
  };

  const handleEliminarAjuste = async (ajuste: Ajuste) => {
    setMensaje(null);
    try {
      await eliminarAjusteNomina(ajuste.id);
      setMensaje({ tipo: 'exito', texto: 'Ajuste eliminado.' });
      await cargar();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo eliminar el ajuste.',
      });
    }
  };

  const handleCerrarNomina = async () => {
    if (!usuario || !obraId) return;
    setProcesandoAccion(true);
    setMensaje(null);
    try {
      await cerrarNomina(obraId, semana.semanaInicio, semana.semanaFin, usuario.id);
      setConfirmCerrar(false);
      setMensaje({
        tipo: 'exito',
        texto:
          'Nómina cerrada. Los salarios, líneas de producción y tarifas han quedado congelados.',
      });
      await cargar();
    } catch (err) {
      setConfirmCerrar(false);
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo cerrar la nómina.',
      });
    } finally {
      setProcesandoAccion(false);
    }
  };

  const handleReabrirNomina = async () => {
    if (!usuario || !vista?.nomina) return;
    setProcesandoAccion(true);
    setMensaje(null);
    try {
      await reabrirNomina(vista.nomina.id, usuario.id, usuario.rol);
      setConfirmReabrir(false);
      setMensaje({
        tipo: 'aviso',
        texto:
          'Nómina reabierta. Las líneas de producción quedaron desvinculadas para permitir correcciones antes de volver a cerrar.',
      });
      await cargar();
    } catch (err) {
      setConfirmReabrir(false);
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo reabrir la nómina.',
      });
    } finally {
      setProcesandoAccion(false);
    }
  };

  const exportarPDF = async () => {
    if (!vista) return;
    try {
      await exportarNominaSemanalPDF(vista);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al exportar PDF.',
      });
    }
  };

  const exportarExcel = async () => {
    if (!vista) return;
    try {
      await exportarNominaSemanalExcel(vista);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al exportar Excel.',
      });
    }
  };

  const estaCerrada = vista?.estado === 'cerrada';

  const etiquetaTipoAjuste = (tipo: TipoAjuste) => {
    if (tipo === 'bono') return 'Bono (+)';
    if (tipo === 'descuento') return 'Descuento (-)';
    return 'Adelanto (-)';
  };

  const sumJornal =
    vista?.trabajadores.reduce((s, t) => s + t.importe_jornal_centavos, 0) ?? 0;
  const sumDestajo =
    vista?.trabajadores.reduce((s, t) => s + t.importe_destajo_centavos, 0) ?? 0;
  const sumAjustes =
    vista?.trabajadores.reduce(
      (s, t) => s + t.bonos_centavos - t.descuentos_centavos - t.adelantos_centavos,
      0,
    ) ?? 0;

  return (
    <div className="space-y-5">
      {/* Cabecera de selección */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">Obra</label>
            <select
              value={obraId}
              onChange={(e) => setObraId(Number(e.target.value))}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              {obras.length === 0 && <option value={0}>Sin obras</option>}
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Semana ({formatFechaCorta(semana.semanaInicio)} —{' '}
              {formatFechaCorta(semana.semanaFin)})
            </label>
            <div className="mt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSemana(getRangoSemanaISO(sumarDiasISO(semana.semanaInicio, -7)))
                }
                className="min-h-[44px] flex-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Anterior
              </button>
              <button
                type="button"
                onClick={() => setSemana(getRangoSemanaISO())}
                className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Actual
              </button>
              <button
                type="button"
                onClick={() =>
                  setSemana(getRangoSemanaISO(sumarDiasISO(semana.semanaInicio, 7)))
                }
                className="min-h-[44px] flex-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Siguiente
              </button>
            </div>
          </div>
        </div>

        {/* Estado y botones de acción */}
        {vista && (
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                Estado:{' '}
                {estaCerrada ? (
                  <span className="text-emerald-700">Cerrada (inmutable)</span>
                ) : vista.estado === 'abierta' ? (
                  <span className="text-amber-700">Abierta</span>
                ) : (
                  <span className="text-slate-700">Vista previa abierta</span>
                )}
              </span>
              {vista.nomina?.cerrada_en && (
                <span className="block mt-0.5">
                  Cerrada por {vista.cerrada_por_nombre ?? 'Usuario'} el{' '}
                  {formatFechaHora(vista.nomina.cerrada_en)}
                </span>
              )}
              {vista.nomina?.reabierta_en && !estaCerrada && (
                <span className="block mt-0.5 text-amber-800">
                  Reabierta por {vista.reabierta_por_nombre ?? 'Contratista'} el{' '}
                  {formatFechaHora(vista.nomina.reabierta_en)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportarPDF}
                disabled={vista.trabajadores.length === 0}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={exportarExcel}
                disabled={vista.trabajadores.length === 0}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel
              </button>

              {!estaCerrada ? (
                <button
                  type="button"
                  disabled={vista.trabajadores.length === 0 || vista.errores_calculo.length > 0}
                  onClick={() => setConfirmCerrar(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Cerrar nómina
                </button>
              ) : (
                esContratista && (
                  <button
                    type="button"
                    onClick={() => setConfirmReabrir(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    Reabrir nómina
                  </button>
                )
              )}
            </div>
          </div>
        )}
      </div>

      <FeedbackBanner mensaje={mensaje} onCerrar={() => setMensaje(null)} />

      {vista && vista.errores_calculo.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-900 space-y-1">
          <p className="font-semibold">Errores de validación detectados:</p>
          {vista.errores_calculo.map((err, i) => (
            <p key={i}>- {err}</p>
          ))}
        </div>
      )}

      {/* Resumen de totales */}
      {vista && vista.trabajadores.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Total Jornal</p>
            <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
              {formatCUP(sumJornal)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Total Destajo</p>
            <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
              {formatCUP(sumDestajo)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Ajustes netos</p>
            <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
              {formatCUP(sumAjustes)}
            </p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
            <p className="text-xs font-medium text-blue-800">Total Neto a Pagar</p>
            <p className="mt-1 text-lg font-bold text-blue-700 tabular-nums">
              {formatCUP(vista.total_centavos)}
            </p>
          </div>
        </div>
      )}

      {/* Filas expandibles por trabajador */}
      <div className="space-y-3">
        {cargando ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Calculando nómina...
          </div>
        ) : !vista || vista.trabajadores.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No hay trabajadores asignados ni movimientos registrados en esta obra y semana.
          </div>
        ) : (
          vista.trabajadores.map((t: TrabajadorNominaVista) => {
            const abierto = Boolean(expandidos[t.trabajador_id]);
            const ajustesNeto =
              t.bonos_centavos - t.descuentos_centavos - t.adelantos_centavos;
            return (
              <div
                key={t.trabajador_id}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleExpandir(t.trabajador_id)}
                  className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {t.trabajador_nombre}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                      {t.cargo_nombre} · {t.modo_pago} · Jornal{' '}
                      {formatCUP(t.importe_jornal_centavos)} · Destajo{' '}
                      {formatCUP(t.importe_destajo_centavos)} · Ajustes{' '}
                      {formatCUP(ajustesNeto)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-base font-bold text-slate-900 tabular-nums">
                      {formatCUP(t.total_centavos)}
                    </span>
                    {abierto ? (
                      <ChevronUp className="h-5 w-5 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-slate-400" />
                    )}
                  </div>
                </button>

                {abierto && (
                  <div className="border-t border-slate-200 bg-slate-50/60 p-4 space-y-5">
                    {t.advertencias.map((adv, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                        <span>{adv}</span>
                      </div>
                    ))}

                    {/* Bloque Jornal */}
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-semibold text-slate-700">
                          Bloque Jornal
                        </h4>
                        <span className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatCUP(t.importe_jornal_centavos)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
                        Días efectivos: <strong>{formatDias(t.dias_efectivos_milesimas)}</strong> ·
                        Salario diario aplicado:{' '}
                        <strong>{formatCUP(t.salario_diario_aplicado_centavos)}</strong>
                        {t.modo_pago === 'destajo'
                          ? ' (Modo destajo puro: la asistencia no genera importe de jornal)'
                          : ''}
                      </p>
                    </div>

                    {/* Bloque Destajo */}
                    <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-semibold text-slate-700">
                          Bloque Destajo ({t.lineas_produccion.length} línea/s)
                        </h4>
                        <span className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatCUP(t.importe_destajo_centavos)}
                        </span>
                      </div>

                      {t.lineas_produccion.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Sin líneas de producción registradas en esta semana.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-100 text-slate-500">
                                <th className="py-1.5 pr-2">Fecha</th>
                                <th className="py-1.5 pr-2">Actividad</th>
                                <th className="py-1.5 pr-2 text-right">Cantidad</th>
                                <th className="py-1.5 pr-2 text-right">Tarifa</th>
                                <th className="py-1.5 text-right">Importe</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {t.lineas_produccion.map((l) => (
                                <tr key={l.id}>
                                  <td className="py-1.5 pr-2 font-mono text-slate-500">
                                    {formatFechaCorta(l.fecha)}
                                  </td>
                                  <td className="py-1.5 pr-2 text-slate-800">
                                    {l.actividad_nombre}
                                    {l.variante_nombre ? ` — ${l.variante_nombre}` : ''}
                                  </td>
                                  <td className="py-1.5 pr-2 text-right font-mono tabular-nums">
                                    {formatCantidad(l.cantidad_milesimas, l.unidad)}
                                  </td>
                                  <td className="py-1.5 pr-2 text-right font-mono tabular-nums">
                                    {formatCUP(l.tarifa_centavos)}
                                  </td>
                                  <td className="py-1.5 text-right font-semibold tabular-nums">
                                    {formatCUP(l.importe_centavos)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Bloque Ajustes */}
                    <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-semibold text-slate-700">
                          Ajustes (Bonos, Descuentos, Adelantos)
                        </h4>
                        {!estaCerrada && (
                          <button
                            type="button"
                            onClick={() =>
                              setFormAjuste({
                                trabajadorId: t.trabajador_id,
                                trabajadorNombre: t.trabajador_nombre,
                                tipo: 'bono',
                                montoPesos: '',
                                motivo: '',
                              })
                            }
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Agregar ajuste
                          </button>
                        )}
                      </div>

                      {t.ajustes.length === 0 ? (
                        <p className="text-xs text-slate-500">Sin ajustes aplicados.</p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {t.ajustes.map((aj) => (
                            <div
                              key={aj.id}
                              className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                            >
                              <div>
                                <span
                                  className={`font-semibold ${
                                    aj.tipo === 'bono'
                                      ? 'text-emerald-700'
                                      : 'text-red-700'
                                  }`}
                                >
                                  {etiquetaTipoAjuste(aj.tipo)}
                                </span>{' '}
                                · <span className="text-slate-700">{aj.motivo}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {aj.tipo === 'bono' ? '+' : '-'}
                                  {formatCUP(aj.monto_centavos)}
                                </span>
                                {!estaCerrada && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setFormAjuste({
                                          ajusteId: aj.id,
                                          trabajadorId: t.trabajador_id,
                                          trabajadorNombre: t.trabajador_nombre,
                                          tipo: aj.tipo,
                                          montoPesos: centavosToInput(aj.monto_centavos),
                                          motivo: aj.motivo,
                                        })
                                      }
                                      aria-label="Editar ajuste"
                                      className="rounded p-1 text-slate-500 hover:bg-slate-100"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleEliminarAjuste(aj)}
                                      aria-label="Eliminar ajuste"
                                      className="rounded p-1 text-red-600 hover:bg-red-50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Modal ajuste */}
      {formAjuste && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleGuardarAjuste}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {formAjuste.ajusteId ? 'Editar ajuste' : 'Nuevo ajuste de nómina'}
              </h3>
              <p className="text-xs text-slate-600">{formAjuste.trabajadorNombre}</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Tipo</label>
              <select
                value={formAjuste.tipo}
                onChange={(e) =>
                  setFormAjuste({ ...formAjuste, tipo: e.target.value as TipoAjuste })
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="bono">Bono (suma)</option>
                <option value="descuento">Descuento (resta)</option>
                <option value="adelanto">Adelanto (resta)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Monto (CUP)</label>
              <input
                type="text"
                inputMode="decimal"
                value={formAjuste.montoPesos}
                onChange={(e) =>
                  setFormAjuste({ ...formAjuste, montoPesos: e.target.value })
                }
                placeholder="Ej. 500.00"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm font-mono tabular-nums"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Motivo</label>
              <input
                type="text"
                value={formAjuste.motivo}
                onChange={(e) =>
                  setFormAjuste({ ...formAjuste, motivo: e.target.value })
                }
                placeholder="Ej. Bono por cumplimiento de meta semanal"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormAjuste(null)}
                className="min-h-[42px] rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Guardar ajuste
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        abierto={confirmCerrar}
        titulo="Cerrar nómina semanal"
        mensaje={`¿Desea cerrar la nómina de ${vista?.obra_nombre ?? ''} por un total de ${formatCUP(vista?.total_centavos ?? 0)}?\n\nAl cerrar, los importes, salarios diarios y líneas de producción quedarán congelados e inmutables.`}
        etiquetaConfirmar="Cerrar nómina"
        procesando={procesandoAccion}
        onConfirmar={handleCerrarNomina}
        onCancelar={() => setConfirmCerrar(false)}
      />

      <ConfirmDialog
        abierto={confirmReabrir}
        titulo="Reabrir nómina cerrada"
        mensaje="Al reabrir esta nómina, quedará registrada su auditoría de reapertura y se desvincularán temporalmente las líneas de producción para permitir correcciones. ¿Desea continuar?"
        etiquetaConfirmar="Reabrir nómina"
        peligroso
        procesando={procesandoAccion}
        onConfirmar={handleReabrirNomina}
        onCancelar={() => setConfirmReabrir(false)}
      />
    </div>
  );
};
