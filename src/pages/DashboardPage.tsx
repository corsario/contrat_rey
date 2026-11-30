import { ArrowRight, Calendar, DatabaseBackup, Hammer, HardHat, ReceiptText, Users } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { RutaApp } from '../components/AppShell';
import { FeedbackBanner, type MensajeEstado } from '../components/FeedbackBanner';
import { obtenerResumenDashboard, type ResumenDashboard } from '../services/dashboardService';
import { debeMostrarRecordatorioRespaldo } from '../services/respaldoService';
import { formatFechaCorta, getRangoSemanaISO, sumarDiasISO } from '../utils/date';
import { formatCUP } from '../utils/money';
import { formatCantidad } from '../utils/quantity';

interface DashboardPageProps {
  onIrARuta: (ruta: RutaApp, contexto?: { obraId?: number; semanaInicio?: string }) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onIrARuta }) => {
  const [semana, setSemana] = useState(() => getRangoSemanaISO());
  const [resumen, setResumen] = useState<ResumenDashboard | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<MensajeEstado | null>(null);
  const [mostrarAvisoRespaldo, setMostrarAvisoRespaldo] = useState(false);

  const cargar = async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await obtenerResumenDashboard(semana.semanaInicio, semana.semanaFin);
      setResumen(data);
      setMostrarAvisoRespaldo(debeMostrarRecordatorioRespaldo());
    } catch (err) {
      setError({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo cargar el panel inicial.',
      });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, [semana.semanaInicio, semana.semanaFin]);

  const moverSemana = (deltaDias: number) => {
    const nuevoInicio = sumarDiasISO(semana.semanaInicio, deltaDias);
    setSemana(getRangoSemanaISO(nuevoInicio));
  };

  return (
    <div className="space-y-6">
      {/* Selector de semana */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Resumen de la semana</h2>
          <p className="text-sm text-slate-600">
            Del {formatFechaCorta(semana.semanaInicio)} al {formatFechaCorta(semana.semanaFin)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => moverSemana(-7)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Semana anterior
          </button>
          <button
            type="button"
            onClick={() => setSemana(getRangoSemanaISO())}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Calendar className="h-3.5 w-3.5" />
            Hoy
          </button>
          <button
            type="button"
            onClick={() => moverSemana(7)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Siguiente
          </button>
        </div>
      </div>

      <FeedbackBanner mensaje={error} onCerrar={() => setError(null)} />

      {mostrarAvisoRespaldo && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <DatabaseBackup className="mt-0.5 h-5 w-5 text-amber-700 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-amber-900">
                Recordatorio de respaldo periódico
              </p>
              <p className="text-xs text-amber-800">
                Ha transcurrido el intervalo configurado sin exportar una copia de seguridad.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onIrARuta('respaldo')}
            className="min-h-[40px] rounded-lg bg-amber-700 px-3.5 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap shrink-0"
          >
            Ir a Respaldo
          </button>
        </div>
      )}

      {/* Tarjetas KPI de 4 columnas */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Trabajadores activos</span>
            <Users className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {cargando ? '...' : resumen?.trabajadoresActivos ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Plantilla habilitada</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Obras activas</span>
            <HardHat className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {cargando ? '...' : resumen?.obrasActivas ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Frentes en ejecución</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total a pagar semana</span>
            <ReceiptText className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-700 tabular-nums">
            {cargando ? '...' : formatCUP(resumen?.totalSemanaCentavos ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Jornal {formatCUP(resumen?.totalJornalSemanaCentavos ?? 0)} · Destajo{' '}
            {formatCUP(resumen?.totalDestajoSemanaCentavos ?? 0)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Nóminas pendientes</span>
            <Hammer className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {cargando ? '...' : resumen?.nominasPendientes.length ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Abiertas o sin cerrar esta semana</p>
        </div>
      </div>

      {/* Accesos rápidos de campo */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onIrARuta('asistencia')}
          className="flex min-h-[52px] items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-colors"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">Pasar asistencia</p>
            <p className="text-xs text-slate-500">Cuadrícula semanal por obra</p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onIrARuta('produccion')}
          className="flex min-h-[52px] items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-colors"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">Anotar producción</p>
            <p className="text-xs text-slate-500">Ladrillos, repello y destajo diario</p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onIrARuta('nomina')}
          className="flex min-h-[52px] items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-colors"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">Revisar nóminas</p>
            <p className="text-xs text-slate-500">Ajustes, cierre y exportación</p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </button>
      </div>

      {/* Dos bloques principales: Nóminas pendientes y Producción de la semana */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Nóminas pendientes de cierre
            </h3>
            <span className="text-xs text-slate-500">Semana seleccionada</span>
          </div>

          <div className="mt-4">
            {cargando ? (
              <p className="text-sm text-slate-500">Cargando...</p>
            ) : !resumen || resumen.nominasPendientes.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center">
                <p className="text-sm text-slate-600">
                  No hay nóminas pendientes para esta semana.
                </p>
                <button
                  type="button"
                  onClick={() => onIrARuta('obras_equipo')}
                  className="mt-3 min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Gestionar obras y asignaciones
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {resumen.nominasPendientes.map((np) => (
                  <div
                    key={np.obra_id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {np.obra_nombre}
                      </p>
                      <p className="text-xs text-slate-500">
                        {np.estado === 'abierta' ? 'Nómina abierta' : 'Sin cerrar'} ·{' '}
                        <span className="tabular-nums font-medium text-slate-700">
                          {formatCUP(np.total_estimado_centavos)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onIrARuta('nomina', {
                          obraId: np.obra_id,
                          semanaInicio: semana.semanaInicio,
                        })
                      }
                      className="min-h-[40px] rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                    >
                      Abrir nómina
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Producción de la semana
            </h3>
            <span className="text-xs text-slate-500">Top actividades por importe</span>
          </div>

          <div className="mt-4">
            {cargando ? (
              <p className="text-sm text-slate-500">Cargando...</p>
            ) : !resumen || resumen.topActividadesSemana.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center">
                <p className="text-sm text-slate-600">
                  Aún no hay producción registrada en esta semana.
                </p>
                <button
                  type="button"
                  onClick={() => onIrARuta('produccion')}
                  className="mt-3 min-h-[40px] rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Registrar primera producción
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {resumen.topActividadesSemana.map((act) => (
                  <div
                    key={act.actividad_id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {act.actividad_nombre}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {formatCantidad(act.cantidad_milesimas, act.unidad)} ejecutados
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatCUP(act.importe_centavos)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
