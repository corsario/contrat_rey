import { Download, KeyRound, Upload } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FeedbackBanner, type MensajeEstado } from '../components/FeedbackBanner';
import { useAuth } from '../context/AuthContext';
import {
  exportarRespaldoJSON,
  guardarConfigRecordatorio,
  obtenerConfigRecordatorio,
  restaurarRespaldoJSON,
  validarArchivoRespaldo,
  type ArchivoRespaldoV1,
} from '../services/respaldoService';
import { formatFechaHora } from '../utils/date';

export const RespaldoPage: React.FC<{ onRespaldoRestaurado?: () => void }> = ({
  onRespaldoRestaurado,
}) => {
  const { usuario, cambiarContrasena } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [configRec, setConfigRec] = useState(() => obtenerConfigRecordatorio());
  const [respaldoPendiente, setRespaldoPendiente] = useState<ArchivoRespaldoV1 | null>(
    null,
  );
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState<MensajeEstado | null>(null);

  // Cambio de contraseña personal
  const [pwActual, setPwActual] = useState('');
  const [pwNueva, setPwNueva] = useState('');
  const [pwConfirmar, setPwConfirmar] = useState('');
  const [cambiandoPw, setCambiandoPw] = useState(false);

  const handleExportar = async () => {
    setMensaje(null);
    setProcesando(true);
    try {
      await exportarRespaldoJSON();
      setConfigRec(obtenerConfigRecordatorio());
      setMensaje({
        tipo: 'exito',
        texto: 'Respaldo completo exportado correctamente en formato JSON versionado.',
      });
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo exportar el respaldo.',
      });
    } finally {
      setProcesando(false);
    }
  };

  const handleSeleccionarArchivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMensaje(null);
    try {
      const text = await file.text();
      const validado = validarArchivoRespaldo(text);
      setRespaldoPendiente(validado);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'El archivo de respaldo no es válido.',
      });
    }
  };

  const confirmarRestauracion = async () => {
    if (!respaldoPendiente) return;
    setProcesando(true);
    setMensaje(null);
    try {
      await restaurarRespaldoJSON(respaldoPendiente);
      setRespaldoPendiente(null);
      setMensaje({
        tipo: 'exito',
        texto:
          'Respaldo restaurado correctamente. Todas las nóminas cerradas y su producción congelada se conservan intactas.',
      });
      onRespaldoRestaurado?.();
    } catch (err) {
      setRespaldoPendiente(null);
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al restaurar el respaldo.',
      });
    } finally {
      setProcesando(false);
    }
  };

  const actualizarRecordatorio = (activado: boolean, cadaDias: number) => {
    const nuevo = {
      ...configRec,
      activado,
      cadaDias: Math.max(1, cadaDias),
    };
    guardarConfigRecordatorio(nuevo);
    setConfigRec(nuevo);
    setMensaje({
      tipo: 'exito',
      texto: activado
        ? `Recordatorio activado cada ${nuevo.cadaDias} día(s).`
        : 'Recordatorio periódico desactivado.',
    });
  };

  const handleCambiarContrasena = async (e: React.FormEvent) => {
    e.preventDefault();
    setMensaje(null);
    if (pwNueva !== pwConfirmar) {
      setMensaje({
        tipo: 'error',
        texto: 'La confirmación no coincide con la nueva contraseña.',
      });
      return;
    }
    setCambiandoPw(true);
    try {
      await cambiarContrasena(pwActual, pwNueva);
      setPwActual('');
      setPwNueva('');
      setPwConfirmar('');
      setMensaje({
        tipo: 'exito',
        texto: 'Su contraseña se actualizó correctamente.',
      });
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.',
      });
    } finally {
      setCambiandoPw(false);
    }
  };

  return (
    <div className="space-y-6">
      <FeedbackBanner mensaje={mensaje} onCerrar={() => setMensaje(null)} />

      {/* Exportar / Importar respaldo */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Exportar copia de seguridad completa
            </h2>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Genera un único archivo JSON versionado con usuarios, trabajadores, cargos,
              obras, asignaciones, asistencia, catálogo de actividades, tarifas por obra,
              producción, ajustes, nóminas y detalle congelado.
            </p>
          </div>

          <p className="text-xs text-slate-500">
            Último respaldo exportado:{' '}
            <strong>{formatFechaHora(configRec.ultimoRespaldoEn)}</strong>
          </p>

          <button
            type="button"
            disabled={procesando}
            onClick={handleExportar}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
          >
            <Download className="h-4 w-4" />
            {procesando ? 'Exportando...' : 'Exportar respaldo JSON'}
          </button>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Restaurar copia de seguridad
            </h2>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Valida la versión de esquema y la integridad referencial del archivo antes de
              reemplazar los datos locales actuales.
            </p>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Importar un respaldo sobrescribirá toda la base local actual. Exporte primero una
            copia si desea conservar cambios recientes.
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleSeleccionarArchivo}
            className="hidden"
          />

          <button
            type="button"
            disabled={procesando}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            Seleccionar archivo JSON para restaurar
          </button>
        </section>
      </div>

      {/* Recordatorio periódico */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Recordatorio periódico de respaldo
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            Opcional (apagado por defecto). Muestra un aviso en el panel inicial cuando se
            cumple el plazo sin exportar un respaldo.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={configRec.activado}
              onChange={(e) =>
                actualizarRecordatorio(e.target.checked, configRec.cadaDias)
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
            Activar recordatorio en Panel inicial
          </label>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600">Cada</span>
            <input
              type="number"
              min={1}
              max={90}
              value={configRec.cadaDias}
              onChange={(e) =>
                actualizarRecordatorio(
                  configRec.activado,
                  Number(e.target.value) || 7,
                )
              }
              className="min-h-[40px] w-20 rounded-lg border border-slate-300 px-2.5 text-sm font-mono tabular-nums"
            />
            <span className="text-xs text-slate-600">día(s)</span>
          </div>
        </div>
      </section>

      {/* Cambio de contraseña del usuario activo */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-slate-600" />
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Cambiar mi contraseña
            </h3>
            <p className="text-xs text-slate-500">
              Cuenta actual: {usuario?.nombre} ({usuario?.usuario})
            </p>
          </div>
        </div>

        <form
          onSubmit={handleCambiarContrasena}
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <input
            type="password"
            value={pwActual}
            onChange={(e) => setPwActual(e.target.value)}
            placeholder="Contraseña actual"
            className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
            required
          />
          <input
            type="password"
            value={pwNueva}
            onChange={(e) => setPwNueva(e.target.value)}
            placeholder="Nueva contraseña (mín. 6)"
            className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
            required
          />
          <input
            type="password"
            value={pwConfirmar}
            onChange={(e) => setPwConfirmar(e.target.value)}
            placeholder="Confirmar nueva contraseña"
            className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
            required
          />
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={cambiandoPw}
              className="min-h-[44px] rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:bg-slate-400"
            >
              {cambiandoPw ? 'Actualizando...' : 'Actualizar contraseña'}
            </button>
          </div>
        </form>
      </section>

      <ConfirmDialog
        abierto={Boolean(respaldoPendiente)}
        titulo="Confirmar restauración de respaldo"
        mensaje={
          respaldoPendiente
            ? `Archivo válido exportado el ${formatFechaHora(respaldoPendiente.exportado_en)}.\n\nContiene ${respaldoPendiente.tablas.trabajadores.length} trabajador(es), ${respaldoPendiente.tablas.obras.length} obra(s), ${respaldoPendiente.tablas.produccion.length} línea(s) de producción y ${respaldoPendiente.tablas.nominas.length} nómina(s).\n\n¿Desea sobrescribir todos los datos locales actuales?`
            : ''
        }
        etiquetaConfirmar="Sobrescribir y restaurar"
        peligroso
        procesando={procesando}
        onConfirmar={confirmarRestauracion}
        onCancelar={() => setRespaldoPendiente(null)}
      />
    </div>
  );
};
