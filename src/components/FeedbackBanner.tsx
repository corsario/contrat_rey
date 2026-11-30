import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import React from 'react';

export interface MensajeEstado {
  tipo: 'exito' | 'error' | 'aviso';
  texto: string;
}

export const FeedbackBanner: React.FC<{
  mensaje: MensajeEstado | null;
  onCerrar?: () => void;
}> = ({ mensaje, onCerrar }) => {
  if (!mensaje) return null;

  const estilos =
    mensaje.tipo === 'exito'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : mensaje.tipo === 'error'
        ? 'border-red-200 bg-red-50 text-red-900'
        : 'border-amber-200 bg-amber-50 text-amber-900';

  const Icono =
    mensaje.tipo === 'exito'
      ? CheckCircle2
      : mensaje.tipo === 'error'
        ? AlertCircle
        : Info;

  return (
    <div
      role="alert"
      className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${estilos}`}
    >
      <div className="flex items-start gap-2.5">
        <Icono className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="leading-snug whitespace-pre-line">{mensaje.texto}</span>
      </div>
      {onCerrar && (
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar aviso"
          className="rounded p-1 hover:bg-black/5"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
};
