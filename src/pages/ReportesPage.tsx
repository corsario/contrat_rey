import { FileSpreadsheet, FileText } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { FeedbackBanner, type MensajeEstado } from '../components/FeedbackBanner';
import {
  exportarNominaSemanalExcel,
  exportarNominaSemanalPDF,
  exportarReciboIndividualExcel,
  exportarReciboIndividualPDF,
  exportarTablaGenericaExcel,
  exportarTablaGenericaPDF,
} from '../services/exportService';
import type { VistaNominaCompleta } from '../services/nominaService';
import { listarObras } from '../services/obrasService';
import {
  reporteHistorialPagos,
  reporteNominaSemanalObra,
  reporteProduccionPorActividad,
  reporteReciboIndividualTrabajador,
  reporteTotalesPorObraYCargo,
  type FilaHistorialPagos,
  type FilaProduccionPorActividad,
  type FilaTotalesPorCargo,
  type FilaTotalesPorObra,
  type ReciboIndividualTrabajador,
} from '../services/reportesService';
import { listarTrabajadores } from '../services/trabajadoresService';
import type { Obra, Trabajador } from '../types';
import { formatFechaCorta, getRangoSemanaISO, sumarDiasISO } from '../utils/date';
import { formatCUP, formatNumeroCUP } from '../utils/money';
import { formatCantidad, formatDias } from '../utils/quantity';

type TipoReporte =
  | 'nomina_obra'
  | 'recibo_individual'
  | 'historial'
  | 'totales_obra_cargo'
  | 'produccion_actividad';

export const ReportesPage: React.FC = () => {
  const [tipo, setTipo] = useState<TipoReporte>('nomina_obra');
  const [obras, setObras] = useState<Obra[]>([]);
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);

  const semanaActual = getRangoSemanaISO();
  const [obraId, setObraId] = useState<number>(0);
  const [trabajadorId, setTrabajadorId] = useState<number>(0);
  const [fechaInicio, setFechaInicio] = useState<string>(
    sumarDiasISO(semanaActual.semanaInicio, -21),
  );
  const [fechaFin, setFechaFin] = useState<string>(semanaActual.semanaFin);
  const [semanaInicioNomina, setSemanaInicioNomina] = useState<string>(
    semanaActual.semanaInicio,
  );
  const [semanaFinNomina, setSemanaFinNomina] = useState<string>(
    semanaActual.semanaFin,
  );

  const [vistaNomina, setVistaNomina] = useState<VistaNominaCompleta | null>(null);
  const [recibo, setRecibo] = useState<ReciboIndividualTrabajador | null>(null);
  const [historial, setHistorial] = useState<FilaHistorialPagos[]>([]);
  const [totalesObra, setTotalesObra] = useState<FilaTotalesPorObra[]>([]);
  const [totalesCargo, setTotalesCargo] = useState<FilaTotalesPorCargo[]>([]);
  const [prodActividad, setProdActividad] = useState<FilaProduccionPorActividad[]>([]);

  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState<MensajeEstado | null>(null);

  useEffect(() => {
    (async () => {
      const [obs, trabs] = await Promise.all([listarObras(), listarTrabajadores()]);
      setObras(obs);
      setTrabajadores(trabs);
      if (obs.length > 0) setObraId(obs[0].id);
      if (trabs.length > 0) setTrabajadorId(trabs[0].id);
    })();
  }, []);

  const consultar = async () => {
    setCargando(true);
    setMensaje(null);
    try {
      if (tipo === 'nomina_obra') {
        if (!obraId) {
          setVistaNomina(null);
        } else {
          const v = await reporteNominaSemanalObra(
            obraId,
            semanaInicioNomina,
            semanaFinNomina,
          );
          setVistaNomina(v);
        }
      } else if (tipo === 'recibo_individual') {
        if (!obraId || !trabajadorId) {
          setRecibo(null);
        } else {
          const r = await reporteReciboIndividualTrabajador(
            obraId,
            semanaInicioNomina,
            semanaFinNomina,
            trabajadorId,
          );
          setRecibo(r);
        }
      } else if (tipo === 'historial') {
        const rows = await reporteHistorialPagos({
          fechaInicio,
          fechaFin,
          obraId: obraId || undefined,
          trabajadorId: trabajadorId || undefined,
        });
        setHistorial(rows);
      } else if (tipo === 'totales_obra_cargo') {
        const res = await reporteTotalesPorObraYCargo({ fechaInicio, fechaFin });
        setTotalesObra(res.porObra);
        setTotalesCargo(res.porCargo);
      } else if (tipo === 'produccion_actividad') {
        const rows = await reporteProduccionPorActividad({
          fechaInicio,
          fechaFin,
          obraId: obraId || undefined,
        });
        setProdActividad(rows);
      }
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al generar el reporte.',
      });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void consultar();
  }, [tipo, obraId, trabajadorId, fechaInicio, fechaFin, semanaInicioNomina]);

  const exportarActual = async (formato: 'pdf' | 'xlsx') => {
    setMensaje(null);
    try {
      if (tipo === 'nomina_obra' && vistaNomina) {
        if (formato === 'pdf') await exportarNominaSemanalPDF(vistaNomina);
        else await exportarNominaSemanalExcel(vistaNomina);
      } else if (tipo === 'recibo_individual' && recibo) {
        if (formato === 'pdf') await exportarReciboIndividualPDF(recibo);
        else await exportarReciboIndividualExcel(recibo);
      } else if (tipo === 'historial') {
        const suma = historial.reduce((s, r) => s + r.total_centavos, 0);
        const columnas = [
          'Semana',
          'Obra',
          'Trabajador',
          'Jornal CUP',
          'Destajo CUP',
          'Total CUP',
        ];
        const filas = historial.map((h) => [
          `${formatFechaCorta(h.semana_inicio)} - ${formatFechaCorta(h.semana_fin)}`,
          h.obra_nombre,
          h.trabajador_nombre,
          formatNumeroCUP(h.importe_jornal_centavos),
          formatNumeroCUP(h.importe_destajo_centavos),
          formatNumeroCUP(h.total_centavos),
        ]);
        if (formato === 'pdf') {
          await exportarTablaGenericaPDF({
            titulo: 'Historial de Pagos Cerrados',
            alcance: obraId
              ? obras.find((o) => o.id === obraId)?.nombre ?? 'Obra'
              : 'Todas las obras',
            periodo: `${formatFechaCorta(fechaInicio)} al ${formatFechaCorta(fechaFin)}`,
            nombreArchivo: `historial_pagos_${fechaInicio}.pdf`,
            columnas,
            filas,
            pie: ['TOTAL', '', '', '', '', formatCUP(suma)],
          });
        } else {
          await exportarTablaGenericaExcel({
            titulo: 'Historial de Pagos Cerrados',
            alcance: 'General',
            periodo: `${formatFechaCorta(fechaInicio)} al ${formatFechaCorta(fechaFin)}`,
            nombreArchivo: `historial_pagos_${fechaInicio}.xlsx`,
            nombreHoja: 'Historial',
            columnas,
            filas,
            totalLabel: 'TOTAL HISTORIAL:',
            totalValor: formatCUP(suma),
          });
        }
      } else if (tipo === 'totales_obra_cargo') {
        const sumaObra = totalesObra.reduce((s, r) => s + r.total_centavos, 0);
        const columnas = [
          'Obra',
          'Nóminas cerradas',
          'Jornal CUP',
          'Destajo CUP',
          'Total CUP',
        ];
        const filas = totalesObra.map((o) => [
          o.obra_nombre,
          o.nominas_cerradas,
          formatNumeroCUP(o.importe_jornal_centavos),
          formatNumeroCUP(o.importe_destajo_centavos),
          formatNumeroCUP(o.total_centavos),
        ]);
        if (formato === 'pdf') {
          await exportarTablaGenericaPDF({
            titulo: 'Totales por Obra y por Cargo (Nóminas Cerradas)',
            alcance: 'Consolidado',
            periodo: `${formatFechaCorta(fechaInicio)} al ${formatFechaCorta(fechaFin)}`,
            nombreArchivo: `totales_obra_cargo_${fechaInicio}.pdf`,
            columnas,
            filas,
            pie: ['TOTAL', '', '', '', formatCUP(sumaObra)],
          });
        } else {
          await exportarTablaGenericaExcel({
            titulo: 'Totales por Obra',
            alcance: 'Consolidado',
            periodo: `${formatFechaCorta(fechaInicio)} al ${formatFechaCorta(fechaFin)}`,
            nombreArchivo: `totales_obra_cargo_${fechaInicio}.xlsx`,
            nombreHoja: 'Totales_Obra',
            columnas,
            filas,
            totalLabel: 'TOTAL CONSOLIDADO:',
            totalValor: formatCUP(sumaObra),
          });
        }
      } else if (tipo === 'produccion_actividad') {
        const sumaProd = prodActividad.reduce((s, r) => s + r.importe_centavos, 0);
        const columnas = [
          'Actividad',
          'Variante',
          'Líneas',
          'Cantidad ejecutada',
          'Importe CUP',
        ];
        const filas = prodActividad.map((p) => [
          p.actividad_nombre,
          p.variante_nombre ?? '-',
          p.lineas,
          formatCantidad(p.cantidad_milesimas, p.unidad),
          formatNumeroCUP(p.importe_centavos),
        ]);
        if (formato === 'pdf') {
          await exportarTablaGenericaPDF({
            titulo: 'Producción por Actividad y Variante',
            alcance: obraId
              ? obras.find((o) => o.id === obraId)?.nombre ?? 'Obra'
              : 'Todas las obras',
            periodo: `${formatFechaCorta(fechaInicio)} al ${formatFechaCorta(fechaFin)}`,
            nombreArchivo: `produccion_actividad_${fechaInicio}.pdf`,
            columnas,
            filas,
            pie: ['TOTAL', '', '', '', formatCUP(sumaProd)],
          });
        } else {
          await exportarTablaGenericaExcel({
            titulo: 'Producción por Actividad y Variante',
            alcance: obraId
              ? obras.find((o) => o.id === obraId)?.nombre ?? 'Obra'
              : 'Todas las obras',
            periodo: `${formatFechaCorta(fechaInicio)} al ${formatFechaCorta(fechaFin)}`,
            nombreArchivo: `produccion_actividad_${fechaInicio}.xlsx`,
            nombreHoja: 'Produccion',
            columnas,
            filas,
            totalLabel: 'TOTAL PRODUCCIÓN:',
            totalValor: formatCUP(sumaProd),
          });
        }
      }
      setMensaje({
        tipo: 'exito',
        texto: `Archivo ${formato.toUpperCase()} generado correctamente.`,
      });
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al exportar el documento.',
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Selector de reporte */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2">
        {(
          [
            { id: 'nomina_obra', label: 'Nómina semanal' },
            { id: 'recibo_individual', label: 'Recibo individual' },
            { id: 'historial', label: 'Historial de pagos' },
            { id: 'totales_obra_cargo', label: 'Totales obra / cargo' },
            { id: 'produccion_actividad', label: 'Producción por actividad' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTipo(item.id)}
            className={`min-h-[40px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tipo === item.id
                ? 'bg-blue-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Filtros por fecha / entidad y botones de exportación */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tipo !== 'totales_obra_cargo' && (
            <div>
              <label className="block text-xs font-medium text-slate-700">Obra</label>
              <select
                value={obraId}
                onChange={(e) => setObraId(Number(e.target.value))}
                className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {(tipo === 'historial' || tipo === 'produccion_actividad') && (
                  <option value={0}>Todas las obras</option>
                )}
                {obras.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(tipo === 'recibo_individual' || tipo === 'historial') && (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Trabajador
              </label>
              <select
                value={trabajadorId}
                onChange={(e) => setTrabajadorId(Number(e.target.value))}
                className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {tipo === 'historial' && <option value={0}>Todos los trabajadores</option>}
                {trabajadores.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          {tipo === 'nomina_obra' || tipo === 'recibo_individual' ? (
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">
                Semana ({formatFechaCorta(semanaInicioNomina)} —{' '}
                {formatFechaCorta(semanaFinNomina)})
              </label>
              <div className="mt-1 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const r = getRangoSemanaISO(sumarDiasISO(semanaInicioNomina, -7));
                    setSemanaInicioNomina(r.semanaInicio);
                    setSemanaFinNomina(r.semanaFin);
                  }}
                  className="min-h-[42px] flex-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Semana anterior
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const r = getRangoSemanaISO(sumarDiasISO(semanaInicioNomina, 7));
                    setSemanaInicioNomina(r.semanaInicio);
                    setSemanaFinNomina(r.semanaFin);
                  }}
                  className="min-h-[42px] flex-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Siguiente
                </button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700">Desde</label>
                <input
                  type="date"
                  value={fechaInicio}
                  onChange={(e) => setFechaInicio(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Hasta</label>
                <input
                  type="date"
                  value={fechaFin}
                  onChange={(e) => setFechaFin(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => exportarActual('xlsx')}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            Exportar Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => exportarActual('pdf')}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <FileText className="h-4 w-4" />
            Exportar PDF (A4)
          </button>
        </div>
      </div>

      <FeedbackBanner mensaje={mensaje} onCerrar={() => setMensaje(null)} />

      {/* Vista en pantalla del reporte */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 overflow-x-auto">
        {cargando ? (
          <p className="text-center text-sm text-slate-500 py-6">Generando reporte...</p>
        ) : tipo === 'nomina_obra' ? (
          !vistaNomina || vistaNomina.trabajadores.length === 0 ? (
            <p className="text-center text-sm text-slate-500 py-6">
              Sin datos de nómina para la obra y semana seleccionadas.
            </p>
          ) : (
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 pr-3">Trabajador</th>
                  <th className="py-2.5 pr-3">Modo</th>
                  <th className="py-2.5 pr-3 text-right">Días</th>
                  <th className="py-2.5 pr-3 text-right">Jornal</th>
                  <th className="py-2.5 pr-3 text-right">Destajo</th>
                  <th className="py-2.5 pr-3 text-right">Ajustes</th>
                  <th className="py-2.5 text-right">Total CUP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vistaNomina.trabajadores.map((t) => {
                  const aj =
                    t.bonos_centavos - t.descuentos_centavos - t.adelantos_centavos;
                  return (
                    <tr key={t.trabajador_id}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        {t.trabajador_nombre}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">{t.modo_pago}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {formatDias(t.dias_efectivos_milesimas)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {formatCUP(t.importe_jornal_centavos)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {formatCUP(t.importe_destajo_centavos)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {formatCUP(aj)}
                      </td>
                      <td className="py-2.5 text-right font-bold text-slate-900 tabular-nums">
                        {formatCUP(t.total_centavos)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 font-bold text-slate-900">
                  <td colSpan={6} className="py-3 text-right pr-3">
                    TOTAL GENERAL:
                  </td>
                  <td className="py-3 text-right text-blue-700 tabular-nums">
                    {formatCUP(vistaNomina.total_centavos)}
                  </td>
                </tr>
              </tfoot>
            </table>
          )
        ) : tipo === 'recibo_individual' ? (
          !recibo ? (
            <p className="text-center text-sm text-slate-500 py-6">
              El trabajador seleccionado no tiene movimientos en esa obra y semana.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {recibo.trabajador.trabajador_nombre}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Carnet: {recibo.trabajador.trabajador_carnet} · Obra:{' '}
                    {recibo.obra_nombre} · Modo: {recibo.trabajador.modo_pago}
                  </p>
                </div>
                <span className="text-lg font-bold text-blue-700 tabular-nums">
                  {formatCUP(recibo.trabajador.total_centavos)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
                <div>
                  <span className="text-slate-500">Jornal</span>
                  <p className="font-semibold tabular-nums">
                    {formatCUP(recibo.trabajador.importe_jornal_centavos)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Destajo</span>
                  <p className="font-semibold tabular-nums">
                    {formatCUP(recibo.trabajador.importe_destajo_centavos)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Bonos</span>
                  <p className="font-semibold tabular-nums">
                    {formatCUP(recibo.trabajador.bonos_centavos)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Descuentos</span>
                  <p className="font-semibold tabular-nums">
                    -{formatCUP(recibo.trabajador.descuentos_centavos)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Adelantos</span>
                  <p className="font-semibold tabular-nums">
                    -{formatCUP(recibo.trabajador.adelantos_centavos)}
                  </p>
                </div>
              </div>

              {recibo.trabajador.lineas_produccion.length > 0 && (
                <table className="w-full text-left text-xs border-t border-slate-100">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-100">
                      <th className="py-2">Fecha</th>
                      <th className="py-2">Actividad</th>
                      <th className="py-2 text-right">Cantidad</th>
                      <th className="py-2 text-right">Tarifa</th>
                      <th className="py-2 text-right">Importe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recibo.trabajador.lineas_produccion.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 font-mono">{formatFechaCorta(l.fecha)}</td>
                        <td className="py-2">
                          {l.actividad_nombre}
                          {l.variante_nombre ? ` — ${l.variante_nombre}` : ''}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {formatCantidad(l.cantidad_milesimas, l.unidad)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {formatCUP(l.tarifa_centavos)}
                        </td>
                        <td className="py-2 text-right font-semibold tabular-nums">
                          {formatCUP(l.importe_centavos)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )
        ) : tipo === 'historial' ? (
          historial.length === 0 ? (
            <p className="text-center text-sm text-slate-500 py-6">
              Sin nóminas cerradas en el rango indicado.
            </p>
          ) : (
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2 pr-3">Semana</th>
                  <th className="py-2 pr-3">Obra</th>
                  <th className="py-2 pr-3">Trabajador</th>
                  <th className="py-2 pr-3 text-right">Jornal</th>
                  <th className="py-2 pr-3 text-right">Destajo</th>
                  <th className="py-2 text-right">Total CUP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historial.map((h) => (
                  <tr key={`${h.nomina_id}_${h.trabajador_id}`}>
                    <td className="py-2 pr-3 font-mono">
                      {formatFechaCorta(h.semana_inicio)} -{' '}
                      {formatFechaCorta(h.semana_fin)}
                    </td>
                    <td className="py-2 pr-3">{h.obra_nombre}</td>
                    <td className="py-2 pr-3 font-medium">{h.trabajador_nombre}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">
                      {formatCUP(h.importe_jornal_centavos)}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">
                      {formatCUP(h.importe_destajo_centavos)}
                    </td>
                    <td className="py-2 text-right font-bold tabular-nums">
                      {formatCUP(h.total_centavos)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : tipo === 'totales_obra_cargo' ? (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Totales por Obra (Nóminas cerradas)
              </h3>
              {totalesObra.length === 0 ? (
                <p className="text-xs text-slate-500">Sin nóminas cerradas en este rango.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="py-2">Obra</th>
                      <th className="py-2 text-right">Nóminas</th>
                      <th className="py-2 text-right">Jornal</th>
                      <th className="py-2 text-right">Destajo</th>
                      <th className="py-2 text-right">Total CUP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {totalesObra.map((o) => (
                      <tr key={o.obra_id}>
                        <td className="py-2 font-medium">{o.obra_nombre}</td>
                        <td className="py-2 text-right tabular-nums">
                          {o.nominas_cerradas}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {formatCUP(o.importe_jornal_centavos)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {formatCUP(o.importe_destajo_centavos)}
                        </td>
                        <td className="py-2 text-right font-bold tabular-nums">
                          {formatCUP(o.total_centavos)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Totales por Cargo (Nóminas cerradas)
              </h3>
              {totalesCargo.length === 0 ? (
                <p className="text-xs text-slate-500">Sin datos por cargo en este rango.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="py-2">Cargo</th>
                      <th className="py-2 text-right">Trabajadores</th>
                      <th className="py-2 text-right">Jornal</th>
                      <th className="py-2 text-right">Destajo</th>
                      <th className="py-2 text-right">Total CUP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {totalesCargo.map((c) => (
                      <tr key={c.cargo_nombre}>
                        <td className="py-2 font-medium">{c.cargo_nombre}</td>
                        <td className="py-2 text-right tabular-nums">
                          {c.trabajadores_distintos}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {formatCUP(c.importe_jornal_centavos)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {formatCUP(c.importe_destajo_centavos)}
                        </td>
                        <td className="py-2 text-right font-bold tabular-nums">
                          {formatCUP(c.total_centavos)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        ) : prodActividad.length === 0 ? (
          <p className="text-center text-sm text-slate-500 py-6">
            Sin producción registrada en el rango de fechas.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th className="py-2">Actividad</th>
                <th className="py-2">Variante</th>
                <th className="py-2 text-right">Registros</th>
                <th className="py-2 text-right">Cantidad ejecutada</th>
                <th className="py-2 text-right">Importe CUP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {prodActividad.map((p) => (
                <tr key={`${p.actividad_id}_${p.variante_id ?? '0'}`}>
                  <td className="py-2 font-medium">{p.actividad_nombre}</td>
                  <td className="py-2 text-slate-600">{p.variante_nombre ?? '—'}</td>
                  <td className="py-2 text-right tabular-nums">{p.lineas}</td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {formatCantidad(p.cantidad_milesimas, p.unidad)}
                  </td>
                  <td className="py-2 text-right font-bold tabular-nums">
                    {formatCUP(p.importe_centavos)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
