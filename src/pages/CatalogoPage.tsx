import { Edit2, Plus, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FeedbackBanner, type MensajeEstado } from '../components/FeedbackBanner';
import { useAuth } from '../context/AuthContext';
import {
  actualizarActividad,
  actualizarVariante,
  crearActividad,
  crearVariante,
  eliminarActividadDefinitivo,
  eliminarVarianteDefinitivo,
  listarActividadesConVariantes,
} from '../services/actividadesService';
import { listarObras } from '../services/obrasService';
import {
  eliminarTarifaObraDefinitivo,
  guardarTarifaObra,
  listarTarifasObra,
} from '../services/tarifasObraService';
import type {
  ActividadConVariantes,
  Obra,
  TarifaObraDetalle,
  UnidadMedida,
} from '../types';
import { centavosToInput, formatCUP, pesosToCentavos } from '../utils/money';
import { formatUnidadLarga } from '../utils/quantity';

export const CatalogoPage: React.FC = () => {
  const { usuario, esContratista } = useAuth();
  const [pestana, setPestana] = useState<'catalogo' | 'tarifas_obra'>('catalogo');
  const [actividades, setActividades] = useState<ActividadConVariantes[]>([]);
  const [obras, setObras] = useState<Obra[]>([]);
  const [obraSelId, setObraSelId] = useState<number>(0);
  const [tarifasObra, setTarifasObra] = useState<TarifaObraDetalle[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<MensajeEstado | null>(null);

  const [formAct, setFormAct] = useState<{
    id?: number;
    nombre: string;
    unidad: UnidadMedida;
    tarifaPesos: string;
    activo: boolean;
  } | null>(null);

  const [formVar, setFormVar] = useState<{
    id?: number;
    actividad_id: number;
    actividadNombre: string;
    nombre: string;
    tarifaPesos: string;
    activo: boolean;
  } | null>(null);

  const [formTarifaObra, setFormTarifaObra] = useState<{
    actividad_id: number;
    variante_id: number | null;
    tarifaPesos: string;
  } | null>(null);

  const [borrado, setBorrado] = useState<{
    tipo: 'actividad' | 'variante' | 'tarifa_obra';
    id: number;
    nombre: string;
  } | null>(null);

  const cargar = async () => {
    setCargando(true);
    try {
      const [acts, obs] = await Promise.all([
        listarActividadesConVariantes(),
        listarObras(),
      ]);
      setActividades(acts);
      setObras(obs);

      const idObra = obraSelId || obs[0]?.id || 0;
      if (!obraSelId && idObra) setObraSelId(idObra);

      if (idObra) {
        const tobs = await listarTarifasObra(idObra);
        setTarifasObra(tobs);
      } else {
        setTarifasObra([]);
      }
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al cargar el catálogo.',
      });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, [obraSelId]);

  const guardarActividad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAct) return;
    setMensaje(null);
    try {
      const centavos = pesosToCentavos(formAct.tarifaPesos);
      if (formAct.id) {
        await actualizarActividad(formAct.id, {
          nombre: formAct.nombre,
          unidad: formAct.unidad,
          tarifa_base_centavos: centavos,
          activo: formAct.activo,
        });
        setMensaje({ tipo: 'exito', texto: 'Actividad actualizada correctamente.' });
      } else {
        await crearActividad({
          nombre: formAct.nombre,
          unidad: formAct.unidad,
          tarifa_base_centavos: centavos,
          activo: formAct.activo,
        });
        setMensaje({ tipo: 'exito', texto: 'Actividad creada correctamente.' });
      }
      setFormAct(null);
      await cargar();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo guardar la actividad.',
      });
    }
  };

  const guardarVariante = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formVar) return;
    setMensaje(null);
    try {
      const centavos = pesosToCentavos(formVar.tarifaPesos);
      if (formVar.id) {
        await actualizarVariante(formVar.id, formVar.actividad_id, {
          nombre: formVar.nombre,
          tarifa_base_centavos: centavos,
          activo: formVar.activo,
        });
        setMensaje({ tipo: 'exito', texto: 'Variante actualizada correctamente.' });
      } else {
        await crearVariante({
          actividad_id: formVar.actividad_id,
          nombre: formVar.nombre,
          tarifa_base_centavos: centavos,
          activo: formVar.activo,
        });
        setMensaje({ tipo: 'exito', texto: 'Variante agregada correctamente.' });
      }
      setFormVar(null);
      await cargar();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo guardar la variante.',
      });
    }
  };

  const guardarOverrideObra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTarifaObra || !obraSelId) return;
    setMensaje(null);
    try {
      const centavos = pesosToCentavos(formTarifaObra.tarifaPesos);
      await guardarTarifaObra({
        obra_id: obraSelId,
        actividad_id: formTarifaObra.actividad_id,
        variante_id: formTarifaObra.variante_id,
        tarifa_centavos: centavos,
      });
      setMensaje({ tipo: 'exito', texto: 'Tarifa por obra guardada correctamente.' });
      setFormTarifaObra(null);
      await cargar();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo guardar la tarifa por obra.',
      });
    }
  };

  const confirmarBorrado = async () => {
    if (!borrado || !usuario) return;
    setMensaje(null);
    try {
      if (borrado.tipo === 'actividad') {
        await eliminarActividadDefinitivo(borrado.id, usuario.rol);
      } else if (borrado.tipo === 'variante') {
        await eliminarVarianteDefinitivo(borrado.id, usuario.rol);
      } else {
        await eliminarTarifaObraDefinitivo(borrado.id, usuario.rol);
      }
      setMensaje({
        tipo: 'exito',
        texto: `"${borrado.nombre}" eliminado correctamente.`,
      });
      setBorrado(null);
      await cargar();
    } catch (err) {
      setBorrado(null);
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo eliminar.',
      });
    }
  };

  const actividadSeleccionadaOverride = actividades.find(
    (a) => a.id === formTarifaObra?.actividad_id,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setPestana('catalogo')}
            className={`min-h-[38px] rounded-md px-3.5 text-xs sm:text-sm font-medium transition-colors ${
              pestana === 'catalogo'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Catálogo base
          </button>
          <button
            type="button"
            onClick={() => setPestana('tarifas_obra')}
            className={`min-h-[38px] rounded-md px-3.5 text-xs sm:text-sm font-medium transition-colors ${
              pestana === 'tarifas_obra'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tarifas por obra
          </button>
        </div>

        {pestana === 'catalogo' ? (
          <button
            type="button"
            onClick={() =>
              setFormAct({
                nombre: '',
                unidad: 'm2',
                tarifaPesos: '0.00',
                activo: true,
              })
            }
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            Nueva actividad
          </button>
        ) : (
          obraSelId > 0 &&
          actividades.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const act = actividades[0];
                setFormTarifaObra({
                  actividad_id: act.id,
                  variante_id: act.variantes[0]?.id ?? null,
                  tarifaPesos: centavosToInput(
                    act.variantes[0]?.tarifa_base_centavos ?? act.tarifa_base_centavos,
                  ),
                });
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              Sobrescribir tarifa en obra
            </button>
          )
        )}
      </div>

      <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
        Aviso de negocio: Cambiar la tarifa del catálogo o de la obra no afecta nóminas cerradas ni líneas ya registradas.
      </div>

      <FeedbackBanner mensaje={mensaje} onCerrar={() => setMensaje(null)} />

      {/* Formularios */}
      {formAct && pestana === 'catalogo' && (
        <form
          onSubmit={guardarActividad}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">
            {formAct.id ? 'Editar actividad' : 'Nueva actividad'}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Nombre</label>
              <input
                type="text"
                value={formAct.nombre}
                onChange={(e) => setFormAct({ ...formAct, nombre: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Unidad de medida</label>
              <select
                value={formAct.unidad}
                onChange={(e) =>
                  setFormAct({ ...formAct, unidad: e.target.value as UnidadMedida })
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="unidad">Unidad</option>
                <option value="m2">Metro cuadrado (m²)</option>
                <option value="m3">Metro cúbico (m³)</option>
                <option value="ml">Metro lineal (ml)</option>
                <option value="global">Global</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tarifa base (CUP)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={formAct.tarifaPesos}
                onChange={(e) => setFormAct({ ...formAct, tarifaPesos: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm font-mono tabular-nums"
                required
              />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={formAct.activo}
                onChange={(e) => setFormAct({ ...formAct, activo: e.target.checked })}
                className="h-4 w-4"
              />
              Actividad activa
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormAct(null)}
                className="min-h-[42px] rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Guardar
              </button>
            </div>
          </div>
        </form>
      )}

      {formVar && pestana === 'catalogo' && (
        <form
          onSubmit={guardarVariante}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">
            {formVar.id ? 'Editar variante' : `Nueva variante para ${formVar.actividadNombre}`}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nombre de variante
              </label>
              <input
                type="text"
                value={formVar.nombre}
                onChange={(e) => setFormVar({ ...formVar, nombre: e.target.value })}
                placeholder="Ej. En pared, En placa"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tarifa base (CUP)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={formVar.tarifaPesos}
                onChange={(e) => setFormVar({ ...formVar, tarifaPesos: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm font-mono tabular-nums"
                required
              />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={formVar.activo}
                onChange={(e) => setFormVar({ ...formVar, activo: e.target.checked })}
                className="h-4 w-4"
              />
              Variante activa
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormVar(null)}
                className="min-h-[42px] rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Guardar variante
              </button>
            </div>
          </div>
        </form>
      )}

      {pestana === 'catalogo' ? (
        <div className="space-y-4">
          {cargando ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Cargando catálogo...
            </div>
          ) : (
            actividades.map((act) => (
              <div
                key={act.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {act.nombre}
                      {act.activo === 0 ? ' (Inactiva)' : ''}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                      Unidad: {formatUnidadLarga(act.unidad)} · Tarifa base:{' '}
                      <strong className="text-slate-900">
                        {formatCUP(act.tarifa_base_centavos)}
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setFormVar({
                          actividad_id: act.id,
                          actividadNombre: act.nombre,
                          nombre: '',
                          tarifaPesos: '0.00',
                          activo: true,
                        })
                      }
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Variante
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFormAct({
                          id: act.id,
                          nombre: act.nombre,
                          unidad: act.unidad,
                          tarifaPesos: centavosToInput(act.tarifa_base_centavos),
                          activo: act.activo === 1,
                        })
                      }
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    {esContratista && (
                      <button
                        type="button"
                        onClick={() =>
                          setBorrado({
                            tipo: 'actividad',
                            id: act.id,
                            nombre: act.nombre,
                          })
                        }
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Borrar
                      </button>
                    )}
                  </div>
                </div>

                {act.variantes.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <p className="text-xs font-semibold text-slate-500">
                      Variantes registradas
                    </p>
                    <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {act.variantes.map((v) => (
                        <div
                          key={v.id}
                          className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <span className="text-sm font-medium text-slate-900">
                              {v.nombre}
                            </span>
                            <span className="ml-2 text-xs text-slate-600 tabular-nums">
                              · Tarifa base: {formatCUP(v.tarifa_base_centavos)}
                              {v.activo === 0 ? ' · Inactiva' : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setFormVar({
                                  id: v.id,
                                  actividad_id: act.id,
                                  actividadNombre: act.nombre,
                                  nombre: v.nombre,
                                  tarifaPesos: centavosToInput(v.tarifa_base_centavos),
                                  activo: v.activo === 1,
                                })
                              }
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-slate-300 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Edit2 className="h-3 w-3" />
                              Editar
                            </button>
                            {esContratista && (
                              <button
                                type="button"
                                onClick={() =>
                                  setBorrado({
                                    tipo: 'variante',
                                    id: v.id,
                                    nombre: `${act.nombre} (${v.nombre})`,
                                  })
                                }
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-red-200 px-2.5 text-xs font-medium text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                Borrar
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <label className="block text-xs font-medium text-slate-700">
              Seleccione la obra para consultar o sobrescribir tarifas
            </label>
            {obras.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                Debe crear una obra primero en "Obras y equipo".
              </p>
            ) : (
              <select
                value={obraSelId}
                onChange={(e) => setObraSelId(Number(e.target.value))}
                className="mt-1.5 min-h-[44px] w-full max-w-md rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {obras.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                  </option>
                ))}
              </select>
            )}
          </div>

          {formTarifaObra && obraSelId > 0 && (
            <form
              onSubmit={guardarOverrideObra}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
            >
              <h3 className="text-base font-semibold text-slate-900">
                Definir tarifa específica para la obra
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Actividad</label>
                  <select
                    value={formTarifaObra.actividad_id}
                    onChange={(e) => {
                      const actId = Number(e.target.value);
                      const act = actividades.find((a) => a.id === actId);
                      const primeraVar = act?.variantes[0];
                      setFormTarifaObra({
                        actividad_id: actId,
                        variante_id: primeraVar ? primeraVar.id : null,
                        tarifaPesos: centavosToInput(
                          primeraVar?.tarifa_base_centavos ??
                            act?.tarifa_base_centavos ??
                            0,
                        ),
                      });
                    }}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    {actividades.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">Variante</label>
                  <select
                    value={formTarifaObra.variante_id ?? ''}
                    disabled={!actividadSeleccionadaOverride?.variantes.length}
                    onChange={(e) => {
                      const vId = e.target.value ? Number(e.target.value) : null;
                      const v = actividadSeleccionadaOverride?.variantes.find(
                        (item) => item.id === vId,
                      );
                      setFormTarifaObra({
                        ...formTarifaObra,
                        variante_id: vId,
                        tarifaPesos: v
                          ? centavosToInput(v.tarifa_base_centavos)
                          : formTarifaObra.tarifaPesos,
                      });
                    }}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100"
                  >
                    {!actividadSeleccionadaOverride?.variantes.length ? (
                      <option value="">Sin variantes</option>
                    ) : (
                      actividadSeleccionadaOverride.variantes.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.nombre}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Tarifa en esta obra (CUP)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formTarifaObra.tarifaPesos}
                    onChange={(e) =>
                      setFormTarifaObra({ ...formTarifaObra, tarifaPesos: e.target.value })
                    }
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm font-mono tabular-nums"
                    required
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormTarifaObra(null)}
                  className="min-h-[42px] rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  Guardar tarifa
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {tarifasObra.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Esta obra usa las tarifas base del catálogo. Use "Sobrescribir tarifa en obra" si desea fijar un precio particular.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {tarifasObra.map((to) => (
                  <div
                    key={to.id}
                    className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {to.actividad_nombre}
                        {to.variante_nombre ? ` — ${to.variante_nombre}` : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                        Tarifa específica en {to.obra_nombre}:{' '}
                        <strong className="text-slate-900">
                          {formatCUP(to.tarifa_centavos)}
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFormTarifaObra({
                            actividad_id: to.actividad_id,
                            variante_id: to.variante_id,
                            tarifaPesos: centavosToInput(to.tarifa_centavos),
                          })
                        }
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        Editar
                      </button>
                      {esContratista && (
                        <button
                          type="button"
                          onClick={() =>
                            setBorrado({
                              tipo: 'tarifa_obra',
                              id: to.id,
                              nombre: `${to.actividad_nombre}${to.variante_nombre ? ` (${to.variante_nombre})` : ''}`,
                            })
                          }
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Quitar
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        abierto={Boolean(borrado)}
        titulo="Confirmar eliminación"
        mensaje={`¿Desea eliminar definitivamente "${borrado?.nombre ?? ''}"?`}
        etiquetaConfirmar="Eliminar"
        peligroso
        onConfirmar={confirmarBorrado}
        onCancelar={() => setBorrado(null)}
      />
    </div>
  );
};
