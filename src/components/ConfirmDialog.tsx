import { AlertTriangle, X } from 'lucide-react';
import React from 'react';

interface ConfirmDialogProps {
  abierto: boolean;
  titulo: string;
  mensaje: string;
  etiquetaConfirmar?: string;
  etiquetaCancelar?: string;
  peligroso?: boolean;
  procesando?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  abierto,
  titulo,
  mensaje,
  etiquetaConfirmar = 'Confirmar',
  etiquetaCancelar = 'Cancelar',
  peligroso = false,
  procesando = false,
  onConfirmar,
  onCancelar,
}) => {
  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                peligroso
                  ? 'bg-red-50 text-red-700 border border-red-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="confirm-dialog-title"
                className="text-base font-semibold text-slate-900"
              >
                {titulo}
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                {mensaje}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancelar}
            disabled={procesando}
            aria-label="Cerrar diálogo"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancelar}
            disabled={procesando}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {etiquetaCancelar}
          </button>
          <button
            type="button"
            onClick={onConfirmar}
            disabled={procesando}
            className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors ${
              peligroso
                ? 'bg-red-700 hover:bg-red-800 disabled:bg-red-400'
                : 'bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400'
            }`}
          >
            {procesando ? 'Procesando...' : etiquetaConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
};
