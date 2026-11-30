import { HardHat, KeyRound, Lock, LogIn, User } from 'lucide-react';
import React, { useState } from 'react';
import { FeedbackBanner, type MensajeEstado } from '../components/FeedbackBanner';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [usuario, setUsuario] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState<MensajeEstado | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMensaje(null);
    setCargando(true);
    try {
      await login(usuario, contrasena);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo iniciar sesión.',
      });
    } finally {
      setCargando(false);
    }
  };

  const rellenarAcceso = (u: string, p: string) => {
    setUsuario(u);
    setContrasena(p);
    setMensaje(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700 text-white">
            <HardHat className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">ObraPago</h1>
            <p className="text-sm text-slate-600">
              Control de nómina, asistencia y destajo en CUP
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Iniciar sesión</h2>
          <p className="mt-1 text-sm text-slate-600">
            Acceso local sin conexión para Jefe de obra y Contratista.
          </p>

          <div className="mt-4">
            <FeedbackBanner mensaje={mensaje} onCerrar={() => setMensaje(null)} />
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="login-usuario"
                className="block text-sm font-medium text-slate-700"
              >
                Usuario
              </label>
              <div className="relative mt-1.5">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-usuario"
                  type="text"
                  autoComplete="username"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  placeholder="Ej. contratista o jefe"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-contrasena"
                className="block text-sm font-medium text-slate-700"
              >
                Contraseña
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-contrasena"
                  type="password"
                  autoComplete="current-password"
                  value={contrasena}
                  onChange={(e) => setContrasena(e.target.value)}
                  placeholder="Ingrese su contraseña"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={cargando}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400 transition-colors"
            >
              <LogIn className="h-4 w-4" />
              {cargando ? 'Verificando...' : 'Entrar al sistema'}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-4">
            <p className="text-xs font-medium text-slate-600">
              Cuentas iniciales de ejemplo (requieren cambio de clave al entrar):
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => rellenarAcceso('contratista', 'Contratista2026*')}
                className="flex min-h-[44px] flex-col items-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:bg-slate-100 transition-colors"
              >
                <span className="text-xs font-semibold text-slate-900">
                  Contratista
                </span>
                <span className="text-xs text-slate-600 font-mono">
                  contratista / Contratista2026*
                </span>
              </button>
              <button
                type="button"
                onClick={() => rellenarAcceso('jefe', 'Jefe2026*')}
                className="flex min-h-[44px] flex-col items-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:bg-slate-100 transition-colors"
              >
                <span className="text-xs font-semibold text-slate-900">
                  Jefe de obra
                </span>
                <span className="text-xs text-slate-600 font-mono">
                  jefe / Jefe2026*
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const CambioContrasenaObligatorioPage: React.FC = () => {
  const { usuario, cambiarContrasena, logout } = useAuth();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<MensajeEstado | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMensaje(null);
    if (nueva !== confirmar) {
      setMensaje({
        tipo: 'error',
        texto: 'La confirmación no coincide con la nueva contraseña.',
      });
      return;
    }
    setGuardando(true);
    try {
      await cambiarContrasena(actual, nueva);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto:
          err instanceof Error ? err.message : 'No se pudo actualizar la contraseña.',
      });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 border border-amber-200 text-amber-700">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Cambio de contraseña obligatorio
            </h1>
            <p className="text-xs text-slate-600">
              Usuario: {usuario?.nombre} ({usuario?.usuario})
            </p>
          </div>
        </div>

        <p className="mt-3 text-sm text-slate-600">
          Por seguridad, debe establecer una contraseña personal nueva en su primer acceso.
        </p>

        <div className="mt-4">
          <FeedbackBanner mensaje={mensaje} onCerrar={() => setMensaje(null)} />
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Contraseña actual
            </label>
            <input
              type="password"
              value={actual}
              onChange={(e) => setActual(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-700 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Nueva contraseña (mínimo 6 caracteres)
            </label>
            <input
              type="password"
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-700 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Confirmar nueva contraseña
            </label>
            <input
              type="password"
              value={confirmar}
              onChange={(e) => setConfirmar(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-700 focus:outline-none"
              required
            />
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={logout}
              className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Salir
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="min-h-[44px] flex-1 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
            >
              {guardando ? 'Guardando...' : 'Actualizar contraseña'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
