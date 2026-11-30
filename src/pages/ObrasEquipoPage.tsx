import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FeedbackBanner, type MensajeEstado } from '../components/FeedbackBanner';
import { useAuth } from '../context/AuthContext';
import {
  actualizarAsignacion,
  crearAsignacion,
  eliminarAsignacionDefinitivo,
  listarAsignaciones,
} from '../services/asignacionesService';
import {
  actualizarCargo,
  crearCargo,
  eliminarCargoDefinitivo,
  listarCargos,
} from '../services/cargosService';
import {
  actualizarObra,
  crearObra,
  eliminarObraDefinitivo,
  listarObras,
} from '../services/obrasService';
import {
  actualizarTrabajador,
  crearTrabajador,
  eliminarTrabajadorDefinitivo,
  listarTrabajadores,
} from '../services/trabajadoresService';
import type { AsignacionDetalle, Cargo, ModoPago, Obra, Trabajador } from '../types';
import { formatFechaCorta, hoyISO } from '../utils/date';
import { centavosToInput, formatCUP, pesosToCentavos } from '../utils/money';

type PestanaEquipo = 'asignaciones' | 'trabajadores' | 'obras' | 'cargos';

export const ObrasEquipoPage: React.FC = () => {
  const { usuario, esContratista } = useAuth();
  const [pestana, setPestana] = useState<PestanaEquipo>('asignaciones');
  const [busqueda, setBusqueda] = useState('');
  const [soloActivos, setSoloActivos] = useState(true);
  const [filtroObraId, setFiltroObraId] = useState<number>(0);

  const [asignaciones, setAsignaciones] = useState<AsignacionDetalle[]>([]);
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [obras, setObras] = useState<Obra[]>([]);
  const [cargos, setCargos] = useState<Cargo[]>([]);

  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<MensajeEstado | null>(null);

  // Confirmación de borrado
  const [borradoPendiente, setBorradoPendiente] = useState<{
    tipo: PestanaEquipo;
    id: number;
    nombre: string;
  } | null>(null);

  // Formularios modales/inline
  const [formTrab, setFormTrab] = useState<{
    id?: number;
    nombre: string;
    carnet: string;
    telefono: string;
    activo: boolean;
  } | null>(null);

  const [formObra, setFormObra] = useState<{
    id?: number;
    nombre: string;
    ubicacion: string;
    activa: boolean;
  } | null>(null);

  const [formCargo, setFormCargo] = useState<{
    id?: number;
    nombre: string;
    salarioPesos: string;
    activo: boolean;
  } | null>(null);

  const [formAsig, setFormAsig] = useState<{
    id?: number;
    trabajador_id: number;
    obra_id: number;
    cargo_id: number;
    salarioPesos: string;
    modo_pago: ModoPago;
    fecha_inicio: string;
    fecha_fin: string;
    activa: boolean;
  } | null>(null);

  const cargarTodo = async () => {
    setCargando(true);
    try {
      const [asigs, trabs, obs, crgs] = await Promise.all([
        listarAsignaciones(),
        listarTrabajadores(),
        listarObras(),
        listarCargos(),
      ]);
      setAsignaciones(asigs);
      setTrabajadores(trabs);
      setObras(obs);
      setCargos(crgs);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al cargar los registros.',
      });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarTodo();
  }, []);

  const termino = busqueda.trim().toLowerCase();

  const trabajadoresFiltrados = useMemo(
    () =>
      trabajadores.filter((t) => {
        if (soloActivos && t.activo !== 1) return false;
        if (!termino) return true;
        return (
          t.nombre.toLowerCase().includes(termino) ||
          t.carnet.toLowerCase().includes(termino) ||
          (t.telefono ?? '').toLowerCase().includes(termino)
        );
      }),
    [trabajadores, soloActivos, termino],
  );

  const obrasFiltradas = useMemo(
    () =>
      obras.filter((o) => {
        if (soloActivos && o.activa !== 1) return false;
        if (!termino) return true;
        return (
          o.nombre.toLowerCase().includes(termino) ||
          (o.ubicacion ?? '').toLowerCase().includes(termino)
        );
      }),
    [obras, soloActivos, termino],
  );

  const cargosFiltrados = useMemo(
    () =>
      cargos.filter((c) => {
        if (soloActivos && c.activo !== 1) return false;
        if (!termino) return true;
        return c.nombre.toLowerCase().includes(termino);
      }),
    [cargos, soloActivos, termino],
  );

  const asignacionesFiltradas = useMemo(
    () =>
      asignaciones.filter((a) => {
        if (soloActivos && a.activa !== 1) return false;
        if (filtroObraId > 0 && a.obra_id !== filtroObraId) return false;
        if (!termino) return true;
        return (
          a.trabajador_nombre.toLowerCase().includes(termino) ||
          a.obra_nombre.toLowerCase().includes(termino) ||
          a.cargo_nombre.toLowerCase().includes(termino) ||
          a.modo_pago.toLowerCase().includes(termino)
        );
      }),
    [asignaciones, soloActivos, filtroObraId, termino],
  );

  const abrirNuevaAsignacion = () => {
    const trabsActivos = trabajadores.filter((t) => t.activo === 1);
    const obrasActivas = obras.filter((o) => o.activa === 1);
    const cargosActivos = cargos.filter((c) => c.activo === 1);

    if (trabsActivos.length === 0 || obrasActivas.length === 0 || cargosActivos.length === 0) {
      setMensaje({
        tipo: 'aviso',
        texto:
          'Debe tener al menos un trabajador activo, una obra activa y un cargo activo antes de crear una asignación.',
      });
      return;
    }

    const primerCargo = cargosActivos[0];
    setFormAsig({
      trabajador_id: trabsActivos[0].id,
      obra_id: obrasActivas[0].id,
      cargo_id: primerCargo.id,
      salarioPesos: centavosToInput(primerCargo.salario_diario_base_centavos),
      modo_pago: 'jornal',
      fecha_inicio: hoyISO(),
      fecha_fin: '',
      activa: true,
    });
  };

  const guardarTrabajadorForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTrab) return;
    setMensaje(null);
    try {
      if (formTrab.id) {
        await actualizarTrabajador(formTrab.id, {
          nombre: formTrab.nombre,
          carnet: formTrab.carnet,
          telefono: formTrab.telefono,
          activo: formTrab.activo,
        });
        setMensaje({ tipo: 'exito', texto: 'Trabajador actualizado correctamente.' });
      } else {
        await crearTrabajador({
          nombre: formTrab.nombre,
          carnet: formTrab.carnet,
          telefono: formTrab.telefono,
          activo: formTrab.activo,
        });
        setMensaje({ tipo: 'exito', texto: 'Trabajador registrado correctamente.' });
      }
      setFormTrab(null);
      await cargarTodo();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al guardar el trabajador.',
      });
    }
  };

  const guardarObraForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formObra) return;
    setMensaje(null);
    try {
      if (formObra.id) {
        await actualizarObra(formObra.id, formObra);
        setMensaje({ tipo: 'exito', texto: 'Obra actualizada correctamente.' });
      } else {
        await crearObra(formObra);
        setMensaje({ tipo: 'exito', texto: 'Obra creada correctamente.' });
      }
      setFormObra(null);
      await cargarTodo();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al guardar la obra.',
      });
    }
  };

  const guardarCargoForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCargo) return;
    setMensaje(null);
    try {
      const centavos = pesosToCentavos(formCargo.salarioPesos);
      if (formCargo.id) {
        await actualizarCargo(formCargo.id, {
          nombre: formCargo.nombre,
          salario_diario_base_centavos: centavos,
          activo: formCargo.activo,
        });
        setMensaje({ tipo: 'exito', texto: 'Cargo actualizado correctamente.' });
      } else {
        await crearCargo({
          nombre: formCargo.nombre,
          salario_diario_base_centavos: centavos,
          activo: formCargo.activo,
        });
        setMensaje({ tipo: 'exito', texto: 'Cargo creado correctamente.' });
      }
      setFormCargo(null);
      await cargarTodo();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al guardar el cargo.',
      });
    }
  };

  const guardarAsignacionForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAsig) return;
    setMensaje(null);
    try {
      const centavos = pesosToCentavos(formAsig.salarioPesos);
      if (formAsig.id) {
        await actualizarAsignacion(formAsig.id, {
          cargo_id: formAsig.cargo_id,
          salario_diario_centavos: centavos,
          modo_pago: formAsig.modo_pago,
          fecha_inicio: formAsig.fecha_inicio,
          fecha_fin: formAsig.fecha_fin || null,
          activa: formAsig.activa,
        });
        setMensaje({ tipo: 'exito', texto: 'Asignación actualizada correctamente.' });
      } else {
        await crearAsignacion({
          trabajador_id: formAsig.trabajador_id,
          obra_id: formAsig.obra_id,
          cargo_id: formAsig.cargo_id,
          salario_diario_centavos: centavos,
          modo_pago: formAsig.modo_pago,
          fecha_inicio: formAsig.fecha_inicio,
          fecha_fin: formAsig.fecha_fin || null,
          activa: formAsig.activa,
        });
        setMensaje({ tipo: 'exito', texto: 'Asignación creada correctamente.' });
      }
      setFormAsig(null);
      await cargarTodo();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al guardar la asignación.',
      });
    }
  };

  const ejecutarBorradoDefinitivo = async () => {
    if (!borradoPendiente || !usuario) return;
    setMensaje(null);
    try {
      if (borradoPendiente.tipo === 'trabajadores') {
        await eliminarTrabajadorDefinitivo(borradoPendiente.id, usuario.rol);
      } else if (borradoPendiente.tipo === 'obras') {
        await eliminarObraDefinitivo(borradoPendiente.id, usuario.rol);
      } else if (borradoPendiente.tipo === 'cargos') {
        await eliminarCargoDefinitivo(borradoPendiente.id, usuario.rol);
      } else {
        await eliminarAsignacionDefinitivo(borradoPendiente.id, usuario.rol);
      }
      setMensaje({
        tipo: 'exito',
        texto: `Registro "${borradoPendiente.nombre}" eliminado definitivamente.`,
      });
      setBorradoPendiente(null);
      await cargarTodo();
    } catch (err) {
      setBorradoPendiente(null);
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo eliminar el registro.',
      });
    }
  };

  const etiquetaModo = (modo: ModoPago) => {
    if (modo === 'jornal') return 'Jornal (por día)';
    if (modo === 'destajo') return 'Destajo (producción)';
    return 'Mixto (jornal + destajo)';
  };

  return (
    <div className="space-y-5">
      {/* Pestañas segmentadas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
          {(
            [
              { id: 'asignaciones', label: 'Asignaciones' },
              { id: 'trabajadores', label: 'Trabajadores' },
              { id: 'obras', label: 'Obras' },
              { id: 'cargos', label: 'Cargos' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setPestana(tab.id);
                setMensaje(null);
              }}
              className={`min-h-[38px] rounded-md px-3.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                pestana === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (pestana === 'asignaciones') abrirNuevaAsignacion();
            else if (pestana === 'trabajadores')
              setFormTrab({ nombre: '', carnet: '', telefono: '', activo: true });
            else if (pestana === 'obras')
              setFormObra({ nombre: '', ubicacion: '', activa: true });
            else
              setFormCargo({ nombre: '', salarioPesos: '800.00', activo: true });
          }}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          {pestana === 'asignaciones'
            ? 'Nueva asignación'
            : pestana === 'trabajadores'
              ? 'Nuevo trabajador'
              : pestana === 'obras'
                ? 'Nueva obra'
                : 'Nuevo cargo'}
        </button>
      </div>

      {pestana === 'asignaciones' && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
          Aviso de negocio: Cambiar el salario o el modo de pago no afecta nóminas cerradas.
        </div>
      )}

      <FeedbackBanner mensaje={mensaje} onCerrar={() => setMensaje(null)} />

      {/* Barra de búsqueda y filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, carnet, obra o cargo..."
            className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm focus:border-blue-700 focus:outline-none"
          />
        </div>

        {pestana === 'asignaciones' && (
          <select
            value={filtroObraId}
            onChange={(e) => setFiltroObraId(Number(e.target.value))}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
          >
            <option value={0}>Todas las obras</option>
            {obras.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </select>
        )}

        <label className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={soloActivos}
            onChange={(e) => setSoloActivos(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-700"
          />
          Solo activos
        </label>
      </div>

      {/* Formularios de edición / creación */}
      {formTrab && pestana === 'trabajadores' && (
        <form
          onSubmit={guardarTrabajadorForm}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">
            {formTrab.id ? 'Editar trabajador' : 'Registrar trabajador'}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Nombre completo</label>
              <input
                type="text"
                value={formTrab.nombre}
                onChange={(e) => setFormTrab({ ...formTrab, nombre: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Carnet (único)</label>
              <input
                type="text"
                value={formTrab.carnet}
                onChange={(e) => setFormTrab({ ...formTrab, carnet: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Teléfono</label>
              <input
                type="text"
                value={formTrab.telefono}
                onChange={(e) => setFormTrab({ ...formTrab, telefono: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={formTrab.activo}
                onChange={(e) => setFormTrab({ ...formTrab, activo: e.target.checked })}
                className="h-4 w-4"
              />
              Trabajador activo
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormTrab(null)}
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

      {formObra && pestana === 'obras' && (
        <form
          onSubmit={guardarObraForm}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">
            {formObra.id ? 'Editar obra' : 'Nueva obra'}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Nombre de la obra</label>
              <input
                type="text"
                value={formObra.nombre}
                onChange={(e) => setFormObra({ ...formObra, nombre: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Ubicación / Dirección</label>
              <input
                type="text"
                value={formObra.ubicacion}
                onChange={(e) => setFormObra({ ...formObra, ubicacion: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={formObra.activa}
                onChange={(e) => setFormObra({ ...formObra, activa: e.target.checked })}
                className="h-4 w-4"
              />
              Obra activa
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormObra(null)}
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

      {formCargo && pestana === 'cargos' && (
        <form
          onSubmit={guardarCargoForm}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">
            {formCargo.id ? 'Editar cargo' : 'Nuevo cargo'}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Nombre del cargo</label>
              <input
                type="text"
                value={formCargo.nombre}
                onChange={(e) => setFormCargo({ ...formCargo, nombre: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Salario diario base (CUP)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={formCargo.salarioPesos}
                onChange={(e) => setFormCargo({ ...formCargo, salarioPesos: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm font-mono tabular-nums"
                required
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={formCargo.activo}
                onChange={(e) => setFormCargo({ ...formCargo, activo: e.target.checked })}
                className="h-4 w-4"
              />
              Cargo activo
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormCargo(null)}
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

      {formAsig && pestana === 'asignaciones' && (
        <form
          onSubmit={guardarAsignacionForm}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">
            {formAsig.id ? 'Editar asignación' : 'Nueva asignación a obra'}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Trabajador</label>
              <select
                value={formAsig.trabajador_id}
                disabled={Boolean(formAsig.id)}
                onChange={(e) =>
                  setFormAsig({ ...formAsig, trabajador_id: Number(e.target.value) })
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100"
              >
                {trabajadores.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre} ({t.carnet})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Obra</label>
              <select
                value={formAsig.obra_id}
                disabled={Boolean(formAsig.id)}
                onChange={(e) => setFormAsig({ ...formAsig, obra_id: Number(e.target.value) })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100"
              >
                {obras.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Cargo</label>
              <select
                value={formAsig.cargo_id}
                onChange={(e) => {
                  const nuevoCargoId = Number(e.target.value);
                  const cargo = cargos.find((c) => c.id === nuevoCargoId);
                  setFormAsig({
                    ...formAsig,
                    cargo_id: nuevoCargoId,
                    salarioPesos: cargo
                      ? centavosToInput(cargo.salario_diario_base_centavos)
                      : formAsig.salarioPesos,
                  });
                }}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {cargos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Modo de pago</label>
              <select
                value={formAsig.modo_pago}
                onChange={(e) =>
                  setFormAsig({ ...formAsig, modo_pago: e.target.value as ModoPago })
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="jornal">Jornal (solo días)</option>
                <option value="destajo">Destajo (solo producción)</option>
                <option value="mixto">Mixto (jornal + destajo)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Salario diario aplicado (CUP)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={formAsig.salarioPesos}
                onChange={(e) => setFormAsig({ ...formAsig, salarioPesos: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm font-mono tabular-nums"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Fecha inicio</label>
                <input
                  type="date"
                  value={formAsig.fecha_inicio}
                  onChange={(e) =>
                    setFormAsig({ ...formAsig, fecha_inicio: e.target.value })
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-2 text-xs sm:text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Fecha fin</label>
                <input
                  type="date"
                  value={formAsig.fecha_fin}
                  onChange={(e) => setFormAsig({ ...formAsig, fecha_fin: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-2 text-xs sm:text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={formAsig.activa}
                onChange={(e) => setFormAsig({ ...formAsig, activa: e.target.checked })}
                className="h-4 w-4"
              />
              Asignación activa
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormAsig(null)}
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

      {/* Listados por pestaña */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {cargando ? (
          <div className="p-8 text-center text-sm text-slate-500">Cargando registros...</div>
        ) : pestana === 'asignaciones' ? (
          asignacionesFiltradas.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No hay asignaciones que coincidan con el filtro actual.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {asignacionesFiltradas.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {a.trabajador_nombre}
                      </span>
                      <span className="text-xs text-slate-500">
                        {a.obra_nombre} · {a.cargo_nombre}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 tabular-nums">
                      {etiquetaModo(a.modo_pago)} · Salario diario:{' '}
                      <strong className="text-slate-900">
                        {formatCUP(a.salario_diario_centavos)}
                      </strong>{' '}
                      · Desde {formatFechaCorta(a.fecha_inicio)}
                      {a.fecha_fin ? ` hasta ${formatFechaCorta(a.fecha_fin)}` : ''}
                      {a.activa === 0 ? ' · Inactiva' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setFormAsig({
                          id: a.id,
                          trabajador_id: a.trabajador_id,
                          obra_id: a.obra_id,
                          cargo_id: a.cargo_id,
                          salarioPesos: centavosToInput(a.salario_diario_centavos),
                          modo_pago: a.modo_pago,
                          fecha_inicio: a.fecha_inicio,
                          fecha_fin: a.fecha_fin ?? '',
                          activa: a.activa === 1,
                        })
                      }
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    {esContratista && (
                      <button
                        type="button"
                        onClick={() =>
                          setBorradoPendiente({
                            tipo: 'asignaciones',
                            id: a.id,
                            nombre: `${a.trabajador_nombre} en ${a.obra_nombre}`,
                          })
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Borrar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : pestana === 'trabajadores' ? (
          trabajadoresFiltrados.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No hay trabajadores registrados con ese criterio.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {trabajadoresFiltrados.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{t.nombre}</p>
                    <p className="mt-0.5 text-xs text-slate-600 font-mono">
                      Carnet: {t.carnet}
                      {t.telefono ? ` · Tel: ${t.telefono}` : ''}
                      {t.activo === 0 ? ' · Inactivo' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setFormTrab({
                          id: t.id,
                          nombre: t.nombre,
                          carnet: t.carnet,
                          telefono: t.telefono ?? '',
                          activo: t.activo === 1,
                        })
                      }
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    {esContratista && (
                      <button
                        type="button"
                        onClick={() =>
                          setBorradoPendiente({
                            tipo: 'trabajadores',
                            id: t.id,
                            nombre: t.nombre,
                          })
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Borrar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : pestana === 'obras' ? (
          obrasFiltradas.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No hay obras registradas con ese criterio.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {obrasFiltradas.map((o) => (
                <div
                  key={o.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{o.nombre}</p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {o.ubicacion || 'Sin ubicación especificada'}
                      {o.activa === 0 ? ' · Inactiva' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setFormObra({
                          id: o.id,
                          nombre: o.nombre,
                          ubicacion: o.ubicacion ?? '',
                          activa: o.activa === 1,
                        })
                      }
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    {esContratista && (
                      <button
                        type="button"
                        onClick={() =>
                          setBorradoPendiente({
                            tipo: 'obras',
                            id: o.id,
                            nombre: o.nombre,
                          })
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Borrar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : cargosFiltrados.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No hay cargos registrados con ese criterio.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {cargosFiltrados.map((c) => (
              <div
                key={c.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{c.nombre}</p>
                  <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                    Salario diario base: {formatCUP(c.salario_diario_base_centavos)}
                    {c.activo === 0 ? ' · Inactivo' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setFormCargo({
                        id: c.id,
                        nombre: c.nombre,
                        salarioPesos: centavosToInput(c.salario_diario_base_centavos),
                        activo: c.activo === 1,
                      })
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    Editar
                  </button>
                  {esContratista && (
                    <button
                      type="button"
                      onClick={() =>
                        setBorradoPendiente({
                          tipo: 'cargos',
                          id: c.id,
                          nombre: c.nombre,
                        })
                      }
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Borrar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        abierto={Boolean(borradoPendiente)}
        titulo="Confirmar eliminación definitiva"
        mensaje={`¿Está seguro de eliminar definitivamente "${borradoPendiente?.nombre ?? ''}"? Esta acción no se puede deshacer.`}
        etiquetaConfirmar="Eliminar definitivamente"
        peligroso
        onConfirmar={ejecutarBorradoDefinitivo}
        onCancelar={() => setBorradoPendiente(null)}
      />
    </div>
  );
};
