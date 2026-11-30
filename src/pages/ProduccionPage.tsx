import { AlertTriangle, Check, Delete, Edit2, Plus, Trash2 } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FeedbackBanner, type MensajeEstado } from '../components/FeedbackBanner';
import { useAuth } from '../context/AuthContext';
import { calcularImporteLineaCentavos } from '../domain/nomina';
import { listarActividadesConVariantes } from '../services/actividadesService';
import {
  listarAsignaciones,
  obtenerAsignacionVigenteTrabajadorObra,
} from '../services/asignacionesService';
import { listarObras } from '../services/obrasService';
import {
  actualizarProduccion,
  eliminarProduccionDefinitivo,
  listarProduccionPorRango,
  obtenerAcumuladoDiario,
  registrarProduccion,
} from '../services/produccionService';
import { resolverTarifaParaObra } from '../services/tarifasObraService';
import type {
  ActividadConVariantes,
  AsignacionDetalle,
  Obra,
  ProduccionDetalle,
} from '../types';
import { formatFechaCorta, getRangoSemanaISO, hoyISO, sumarDiasISO } from '../utils/date';
import { formatCUP } from '../utils/money';
import {
  formatCantidad,
  formatUnidad,
  milesimasToInput,
  parseCantidadAMilesimas,
} from '../utils/quantity';

export const ProduccionPage: React.FC = () => {
  const { usuario, esContratista } = useAuth();
  const [pestana, setPestana] = useState<'registrar' | 'semanal'>('registrar');

  const [obras, setObras] = useState<Obra[]>([]);
  const [actividades, setActividades] = useState<ActividadConVariantes[]>([]);
  const [asignacionesObra, setAsignacionesObra] = useState<AsignacionDetalle[]>([]);

  const [obraId, setObraId] = useState<number>(0);
  const [trabajadorId, setTrabajadorId] = useState<number>(0);
  const [actividadId, setActividadId] = useState<number>(0);
  const [varianteId, setVarianteId] = useState<number | null>(null);
  const [fecha, setFecha] = useState<string>(hoyISO());
  const [cantidadStr, setCantidadStr] = useState<string>('0');
  const [observaciones, setObservaciones] = useState<string>('');

  const [tarifaVigente, setTarifaVigente] = useState<number>(0);
  const [origenTarifa, setOrigenTarifa] = useState<string>('');
  const [modoTrabajador, setModoTrabajador] = useState<string>('destajo');
  const [acumuladoDia, setAcumuladoDia] = useState<{
    cantidadMilesimas: number;
    importeCentavos: number;
    turnos: number;
  }>({ cantidadMilesimas: 0, importeCentavos: 0, turnos: 0 });

  const [lineasDia, setLineasDia] = useState<ProduccionDetalle[]>([]);
  const [semana, setSemana] = useState(() => getRangoSemanaISO());
  const [lineasSemana, setLineasSemana] = useState<ProduccionDetalle[]>([]);
  const [agrupacionSemanal, setAgrupacionSemanal] = useState<'trabajador' | 'actividad'>(
    'trabajador',
  );

  const [editandoLinea, setEditandoLinea] = useState<{
    id: number;
    cantidadStr: string;
    observaciones: string;
  } | null>(null);
  const [borradoLinea, setBorradoLinea] = useState<ProduccionDetalle | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<MensajeEstado | null>(null);

  const actividadActual = useMemo(
    () => actividades.find((a) => a.id === actividadId) ?? null,
    [actividades, actividadId],
  );

  // Cargar catálogos iniciales
  useEffect(() => {
    (async () => {
      try {
        const [obs, acts] = await Promise.all([
          listarObras(true),
          listarActividadesConVariantes(true),
        ]);
        setObras(obs);
        setActividades(acts);
        if (obs.length > 0 && !obraId) {
          setObraId(obs[0].id);
        }
        if (acts.length > 0 && !actividadId) {
          setActividadId(acts[0].id);
          setVarianteId(acts[0].variantes[0]?.id ?? null);
        }
      } catch (err) {
        setMensaje({
          tipo: 'error',
          texto: err instanceof Error ? err.message : 'Error al cargar catálogos.',
        });
      }
    })();
  }, []);

  // Cargar trabajadores asignados a la obra seleccionada
  useEffect(() => {
    if (!obraId) {
      setAsignacionesObra([]);
      setTrabajadorId(0);
      return;
    }
    (async () => {
      const asigs = await listarAsignaciones({ obraId, soloActivas: true });
      // Únicos por trabajador
      const vistos = new Set<number>();
      const unicas: AsignacionDetalle[] = [];
      for (const a of asigs) {
        if (!vistos.has(a.trabajador_id)) {
          vistos.add(a.trabajador_id);
          unicas.push(a);
        }
      }
      setAsignacionesObra(unicas);
      if (unicas.length > 0 && !unicas.some((u) => u.trabajador_id === trabajadorId)) {
        setTrabajadorId(unicas[0].trabajador_id);
      } else if (unicas.length === 0) {
        setTrabajadorId(0);
      }
    })();
  }, [obraId]);

  // Sincronizar variante cuando cambia actividad
  const handleCambiarActividad = (nuevoActId: number) => {
    setActividadId(nuevoActId);
    const act = actividades.find((a) => a.id === nuevoActId);
    setVarianteId(act?.variantes[0]?.id ?? null);
  };

  // Resolver tarifa vigente, modo del trabajador y acumulado diario
  const refrescarContextoRegistro = async () => {
    if (!obraId || !actividadId) return;
    try {
      const { tarifaCentavos, origen } = await resolverTarifaParaObra(
        obraId,
        actividadId,
        varianteId,
      );
      setTarifaVigente(tarifaCentavos);
      setOrigenTarifa(
        origen === 'tarifa_obra'
          ? 'Tarifa específica de la obra'
          : origen === 'tarifa_variante'
            ? 'Tarifa base de variante'
            : 'Tarifa base de actividad',
      );

      if (trabajadorId) {
        const asig = await obtenerAsignacionVigenteTrabajadorObra(
          trabajadorId,
          obraId,
          fecha,
        );
        setModoTrabajador(asig?.modo_pago ?? 'jornal');

        const acum = await obtenerAcumuladoDiario({
          obraId,
          trabajadorId,
          actividadId,
          varianteId,
          fecha,
        });
        setAcumuladoDia(acum);
      }

      const listaDia = await listarProduccionPorRango({
        obraId,
        fechaInicio: fecha,
        fechaFin: fecha,
      });
      setLineasDia(listaDia);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al resolver tarifa vigente.',
      });
    }
  };

  useEffect(() => {
    void refrescarContextoRegistro();
  }, [obraId, trabajadorId, actividadId, varianteId, fecha]);

  // Cargar vista semanal
  const cargarSemana = async () => {
    if (!obraId) {
      setLineasSemana([]);
      return;
    }
    try {
      const rows = await listarProduccionPorRango({
        obraId,
        fechaInicio: semana.semanaInicio,
        fechaFin: semana.semanaFin,
      });
      setLineasSemana(rows);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al cargar resumen semanal.',
      });
    }
  };

  useEffect(() => {
    if (pestana === 'semanal') {
      void cargarSemana();
    }
  }, [pestana, obraId, semana.semanaInicio]);

  // Cálculo en vivo del importe
  const previewCalculo = useMemo(() => {
    try {
      const milesimas = parseCantidadAMilesimas(cantidadStr || '0');
      if (milesimas <= 0) return { milesimas: 0, importe: 0 };
      const importe = calcularImporteLineaCentavos({
        cantidadMilesimas: milesimas,
        tarifaCentavos: tarifaVigente,
      });
      return { milesimas, importe };
    } catch {
      return { milesimas: 0, importe: 0 };
    }
  }, [cantidadStr, tarifaVigente]);

  const sumarRapido = (deltaUnidades: number) => {
    try {
      const actualMilesimas =
        cantidadStr.trim() === '' ? 0 : parseCantidadAMilesimas(cantidadStr);
      const nuevo = Math.max(0, actualMilesimas + deltaUnidades * 1000);
      setCantidadStr(milesimasToInput(nuevo, actividadActual?.unidad));
    } catch {
      setCantidadStr(String(deltaUnidades));
    }
  };

  const pulsarTecla = (tecla: string) => {
    if (tecla === 'C') {
      setCantidadStr('0');
      return;
    }
    if (tecla === 'DEL') {
      setCantidadStr((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      return;
    }
    if (tecla === '.' || tecla === ',') {
      if (!cantidadStr.includes('.') && !cantidadStr.includes(',')) {
        setCantidadStr((prev) => `${prev || '0'}.`);
      }
      return;
    }
    setCantidadStr((prev) => (prev === '0' ? tecla : `${prev}${tecla}`));
  };

  const handleGuardarProduccion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuario) return;
    setMensaje(null);
    if (!obraId || !trabajadorId || !actividadId) {
      setMensaje({
        tipo: 'error',
        texto: 'Seleccione una obra, un trabajador asignado y una actividad.',
      });
      return;
    }

    let milesimas = 0;
    try {
      milesimas = parseCantidadAMilesimas(cantidadStr);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Cantidad inválida.',
      });
      return;
    }

    if (milesimas <= 0) {
      setMensaje({ tipo: 'error', texto: 'La cantidad debe ser mayor que cero.' });
      return;
    }

    setGuardando(true);
    try {
      await registrarProduccion({
        obra_id: obraId,
        trabajador_id: trabajadorId,
        actividad_id: actividadId,
        variante_id: varianteId,
        fecha,
        cantidad_milesimas: milesimas,
        observaciones,
        creado_por: usuario.id,
      });
      setCantidadStr('0');
      setObservaciones('');
      setMensaje({
        tipo: 'exito',
        texto: 'Producción registrada con tarifa fija del día.',
      });
      await refrescarContextoRegistro();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo registrar la producción.',
      });
    } finally {
      setGuardando(false);
    }
  };

  const handleGuardarEdicionLinea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editandoLinea) return;
    setMensaje(null);
    try {
      const milesimas = parseCantidadAMilesimas(editandoLinea.cantidadStr);
      await actualizarProduccion(editandoLinea.id, {
        cantidad_milesimas: milesimas,
        observaciones: editandoLinea.observaciones,
      });
      setEditandoLinea(null);
      setMensaje({ tipo: 'exito', texto: 'Línea de producción actualizada.' });
      await refrescarContextoRegistro();
      if (pestana === 'semanal') await cargarSemana();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al actualizar la línea.',
      });
    }
  };

  const handleEliminarLinea = async () => {
    if (!borradoLinea || !usuario) return;
    setMensaje(null);
    try {
      await eliminarProduccionDefinitivo(borradoLinea.id, usuario.rol);
      setBorradoLinea(null);
      setMensaje({ tipo: 'exito', texto: 'Línea de producción eliminada.' });
      await refrescarContextoRegistro();
      if (pestana === 'semanal') await cargarSemana();
    } catch (err) {
      setBorradoLinea(null);
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo eliminar la línea.',
      });
    }
  };

  // Agrupaciones para la vista semanal
  const resumenAgrupado = useMemo(() => {
    const map = new Map<
      string,
      {
        titulo: string;
        subtitulo: string;
        lineas: ProduccionDetalle[];
        totalCentavos: number;
        totalCantidadMilesimas: number;
        unidadMisma: boolean;
        unidad?: ProduccionDetalle['unidad'];
      }
    >();

    for (const l of lineasSemana) {
      const key =
        agrupacionSemanal === 'trabajador'
          ? `T_${l.trabajador_id}`
          : `A_${l.actividad_id}_${l.variante_id ?? '0'}`;

      const titulo =
        agrupacionSemanal === 'trabajador'
          ? l.trabajador_nombre
          : `${l.actividad_nombre}${l.variante_nombre ? ` — ${l.variante_nombre}` : ''}`;
      const subtitulo =
        agrupacionSemanal === 'trabajador' ? 'Producción semanal del trabajador' : 'Actividad';

      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          titulo,
          subtitulo,
          lineas: [l],
          totalCentavos: l.importe_centavos,
          totalCantidadMilesimas: l.cantidad_milesimas,
          unidadMisma: true,
          unidad: l.unidad,
        });
      } else {
        prev.lineas.push(l);
        prev.totalCentavos += l.importe_centavos;
        if (prev.unidad === l.unidad) {
          prev.totalCantidadMilesimas += l.cantidad_milesimas;
        } else {
          prev.unidadMisma = false;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => b.totalCentavos - a.totalCentavos);
  }, [lineasSemana, agrupacionSemanal]);

  const totalSemanaCUP = useMemo(
    () => lineasSemana.reduce((acc, l) => acc + l.importe_centavos, 0),
    [lineasSemana],
  );

  return (
    <div className="space-y-5">
      {/* Pestañas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setPestana('registrar')}
            className={`min-h-[38px] rounded-md px-3.5 text-xs sm:text-sm font-medium transition-colors ${
              pestana === 'registrar'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Registro diario
          </button>
          <button
            type="button"
            onClick={() => setPestana('semanal')}
            className={`min-h-[38px] rounded-md px-3.5 text-xs sm:text-sm font-medium transition-colors ${
              pestana === 'semanal'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Vista semanal por obra
          </button>
        </div>

        <select
          value={obraId}
          onChange={(e) => setObraId(Number(e.target.value))}
          className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          {obras.length === 0 && <option value={0}>Sin obras activas</option>}
          {obras.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
            </option>
          ))}
        </select>
      </div>

      <FeedbackBanner mensaje={mensaje} onCerrar={() => setMensaje(null)} />

      {pestana === 'registrar' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Panel de captura móvil-primero */}
          <form
            onSubmit={handleGuardarProduccion}
            className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Trabajador asignado
                </label>
                <select
                  value={trabajadorId}
                  onChange={(e) => setTrabajadorId(Number(e.target.value))}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {asignacionesObra.length === 0 && (
                    <option value={0}>Sin trabajadores en esta obra</option>
                  )}
                  {asignacionesObra.map((a) => (
                    <option key={a.trabajador_id} value={a.trabajador_id}>
                      {a.trabajador_nombre} ({a.modo_pago})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Fecha</label>
                <input
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                  required
                />
              </div>
            </div>

            {trabajadorId > 0 && modoTrabajador === 'jornal' && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Este trabajador cobra por día; esta producción no se sumará a su nómina.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Actividad</label>
                <select
                  value={actividadId}
                  onChange={(e) => handleCambiarActividad(Number(e.target.value))}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {actividades.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre} ({formatUnidad(a.unidad)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Variante</label>
                <select
                  value={varianteId ?? ''}
                  disabled={!actividadActual?.variantes.length}
                  onChange={(e) =>
                    setVarianteId(e.target.value ? Number(e.target.value) : null)
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100"
                >
                  {!actividadActual?.variantes.length ? (
                    <option value="">Sin variante</option>
                  ) : (
                    actividadActual.variantes.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nombre}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {/* Tarifa aplicada fija */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Tarifa aplicada (fija)
                </label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={formatCUP(tarifaVigente)}
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-200 bg-slate-100 px-3 text-sm font-mono font-semibold text-slate-800 tabular-nums"
                />
                <p className="mt-1 text-[11px] text-slate-500">{origenTarifa}</p>
              </div>
              <div className="flex flex-col justify-center sm:items-end">
                <span className="text-xs text-slate-600">Importe calculado en vivo</span>
                <span className="mt-1 text-2xl font-bold text-blue-700 tabular-nums">
                  {formatCUP(previewCalculo.importe)}
                </span>
                {acumuladoDia.turnos > 0 && actividadActual && (
                  <span className="mt-1 text-xs text-slate-600 tabular-nums">
                    Acumulado hoy ({acumuladoDia.turnos} reg.):{' '}
                    <strong>
                      {formatCantidad(
                        acumuladoDia.cantidadMilesimas,
                        actividadActual.unidad,
                      )}
                    </strong>{' '}
                    · {formatCUP(acumuladoDia.importeCentavos)}
                  </span>
                )}
              </div>
            </div>

            {/* Cantidad + botones rápidos + teclado numérico grande */}
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-700">
                  Cantidad ({actividadActual ? formatUnidad(actividadActual.unidad) : ''})
                </label>
                <span className="text-xs text-slate-500">Hasta 3 decimales</span>
              </div>

              <input
                type="text"
                inputMode="decimal"
                value={cantidadStr}
                onChange={(e) => setCantidadStr(e.target.value)}
                className="mt-1.5 min-h-[56px] w-full rounded-xl border border-slate-300 bg-white px-4 text-right text-2xl font-bold font-mono text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
              />

              {/* Botones rápidos de incremento */}
              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {[1, 10, 100, 1000].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => sumarRapido(inc)}
                    className="min-h-[44px] rounded-lg border border-blue-200 bg-blue-50 text-sm font-semibold text-blue-800 hover:bg-blue-100 active:scale-[0.98] transition-transform tabular-nums"
                  >
                    +{inc}
                  </button>
                ))}
              </div>

              {/* Teclado numérico táctil grande */}
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'DEL'].map(
                  (tecla) => (
                    <button
                      key={tecla}
                      type="button"
                      onClick={() => pulsarTecla(tecla)}
                      className="flex min-h-[48px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-base font-semibold text-slate-800 hover:bg-slate-100 active:scale-[0.98] transition-transform"
                    >
                      {tecla === 'DEL' ? <Delete className="h-5 w-5" /> : tecla}
                    </button>
                  ),
                )}
              </div>
              <button
                type="button"
                onClick={() => pulsarTecla('C')}
                className="mt-2 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Limpiar cantidad
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Observaciones (turno, frente o detalle)
              </label>
              <input
                type="text"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Ej. Turno mañana, pared norte"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={guardando || previewCalculo.milesimas <= 0 || !trabajadorId}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300 transition-colors"
            >
              <Plus className="h-5 w-5" />
              {guardando ? 'Registrando...' : 'Guardar línea de producción'}
            </button>
          </form>

          {/* Listado del día seleccionado */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Movimientos del {formatFechaCorta(fecha)}
              </h3>
              <span className="text-xs text-slate-500">{lineasDia.length} líneas</span>
            </div>

            {lineasDia.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                Sin producción registrada en esta fecha para la obra seleccionada.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {lineasDia.map((l) => (
                  <div key={l.id} className="py-3 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {l.trabajador_nombre}
                        </p>
                        <p className="text-xs text-slate-600">
                          {l.actividad_nombre}
                          {l.variante_nombre ? ` — ${l.variante_nombre}` : ''} ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatCantidad(l.cantidad_milesimas, l.unidad)}
                          </span>{' '}
                          × {formatCUP(l.tarifa_centavos)}
                        </p>
                        {l.observaciones && (
                          <p className="text-xs text-slate-500">{l.observaciones}</p>
                        )}
                      </div>
                      <span className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCUP(l.importe_centavos)}
                      </span>
                    </div>

                    {l.nomina_id === null ? (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setEditandoLinea({
                              id: l.id,
                              cantidadStr: milesimasToInput(l.cantidad_milesimas, l.unidad),
                              observaciones: l.observaciones ?? '',
                            })
                          }
                          className="inline-flex min-h-[34px] items-center gap-1 rounded border border-slate-200 px-2.5 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          <Edit2 className="h-3 w-3" />
                          Editar
                        </button>
                        {esContratista && (
                          <button
                            type="button"
                            onClick={() => setBorradoLinea(l)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded border border-red-200 px-2.5 text-xs text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            Borrar
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] font-medium text-emerald-700">
                        Incluida en nómina cerrada (inmutable)
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Semana del {formatFechaCorta(semana.semanaInicio)} al{' '}
                {formatFechaCorta(semana.semanaFin)}
              </p>
              <p className="text-xs text-slate-600 tabular-nums">
                Total bruto producido: <strong>{formatCUP(totalSemanaCUP)}</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setAgrupacionSemanal('trabajador')}
                  className={`min-h-[34px] rounded px-2.5 text-xs font-medium ${
                    agrupacionSemanal === 'trabajador'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Por trabajador
                </button>
                <button
                  type="button"
                  onClick={() => setAgrupacionSemanal('actividad')}
                  className={`min-h-[34px] rounded px-2.5 text-xs font-medium ${
                    agrupacionSemanal === 'actividad'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Por actividad
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSemana(getRangoSemanaISO(sumarDiasISO(semana.semanaInicio, -7)))
                }
                className="min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700"
              >
                Anterior
              </button>
              <button
                type="button"
                onClick={() =>
                  setSemana(getRangoSemanaISO(sumarDiasISO(semana.semanaInicio, 7)))
                }
                className="min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700"
              >
                Siguiente
              </button>
            </div>
          </div>

          {resumenAgrupado.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No hay producción registrada en esta obra y semana.
            </div>
          ) : (
            <div className="space-y-4">
              {resumenAgrupado.map((grupo) => (
                <div
                  key={grupo.titulo}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        {grupo.titulo}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {grupo.lineas.length} línea(s)
                        {grupo.unidadMisma && grupo.unidad
                          ? ` · Total: ${formatCantidad(grupo.totalCantidadMilesimas, grupo.unidad)}`
                          : ''}
                      </p>
                    </div>
                    <span className="text-base font-bold text-blue-700 tabular-nums">
                      {formatCUP(grupo.totalCentavos)}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {grupo.lineas.map((l) => (
                      <div
                        key={l.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div className="text-slate-700">
                          <span className="font-mono text-slate-500">
                            {formatFechaCorta(l.fecha)}
                          </span>{' '}
                          ·{' '}
                          <strong>
                            {agrupacionSemanal === 'trabajador'
                              ? `${l.actividad_nombre}${l.variante_nombre ? ` (${l.variante_nombre})` : ''}`
                              : l.trabajador_nombre}
                          </strong>{' '}
                          ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatCantidad(l.cantidad_milesimas, l.unidad)}
                          </span>{' '}
                          × {formatCUP(l.tarifa_centavos)}
                        </div>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {formatCUP(l.importe_centavos)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal edición de línea */}
      {editandoLinea && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleGuardarEdicionLinea}
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Editar línea de producción
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700">Cantidad</label>
              <input
                type="text"
                inputMode="decimal"
                value={editandoLinea.cantidadStr}
                onChange={(e) =>
                  setEditandoLinea({ ...editandoLinea, cantidadStr: e.target.value })
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm font-mono tabular-nums"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Observaciones</label>
              <input
                type="text"
                value={editandoLinea.observaciones}
                onChange={(e) =>
                  setEditandoLinea({ ...editandoLinea, observaciones: e.target.value })
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditandoLinea(null)}
                className="min-h-[42px] rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <Check className="h-4 w-4" />
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        abierto={Boolean(borradoLinea)}
        titulo="Eliminar línea de producción"
        mensaje={`¿Desea eliminar definitivamente este registro de ${borradoLinea?.trabajador_nombre ?? ''} (${borradoLinea?.actividad_nombre ?? ''})?`}
        etiquetaConfirmar="Eliminar"
        peligroso
        onConfirmar={handleEliminarLinea}
        onCancelar={() => setBorradoLinea(null)}
      />
    </div>
  );
};
