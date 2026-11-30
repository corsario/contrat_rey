import {
  BookOpen,
  CalendarCheck,
  DatabaseBackup,
  FileSpreadsheet,
  Hammer,
  HardHat,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  ShieldCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { PWAInstallButton } from './PWAInstallButton';

export type RutaApp =
  | 'inicio'
  | 'obras_equipo'
  | 'asistencia'
  | 'produccion'
  | 'nomina'
  | 'catalogo'
  | 'reportes'
  | 'respaldo'
  | 'usuarios';

interface NavItem {
  id: RutaApp;
  etiqueta: string;
  etiquetaCorta: string;
  icono: React.ComponentType<{ className?: string }>;
  soloContratista?: boolean;
}

const ITEMS_PRINCIPALES: NavItem[] = [
  { id: 'inicio', etiqueta: 'Panel inicial', etiquetaCorta: 'Inicio', icono: LayoutDashboard },
  { id: 'asistencia', etiqueta: 'Asistencia semanal', etiquetaCorta: 'Asistencia', icono: CalendarCheck },
  { id: 'produccion', etiqueta: 'Producción / Destajo', etiquetaCorta: 'Destajo', icono: Hammer },
  { id: 'nomina', etiqueta: 'Nómina semanal', etiquetaCorta: 'Nómina', icono: ReceiptText },
];

const ITEMS_GESTION: NavItem[] = [
  { id: 'obras_equipo', etiqueta: 'Obras y equipo', etiquetaCorta: 'Equipo', icono: Users },
  { id: 'catalogo', etiqueta: 'Catálogo y tarifas', etiquetaCorta: 'Catálogo', icono: BookOpen },
  { id: 'reportes', etiqueta: 'Reportes Excel / PDF', etiquetaCorta: 'Reportes', icono: FileSpreadsheet },
  { id: 'respaldo', etiqueta: 'Respaldo y clave', etiquetaCorta: 'Respaldo', icono: DatabaseBackup },
  {
    id: 'usuarios',
    etiqueta: 'Usuarios',
    etiquetaCorta: 'Usuarios',
    icono: ShieldCheck,
    soloContratista: true,
  },
];

export const AppShell: React.FC<{
  rutaActiva: RutaApp;
  onCambiarRuta: (ruta: RutaApp) => void;
  children: React.ReactNode;
}> = ({ rutaActiva, onCambiarRuta, children }) => {
  const { usuario, esContratista, logout } = useAuth();
  const isOnline = useOnlineStatus();
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);

  const itemsGestionVisibles = ITEMS_GESTION.filter(
    (item) => !item.soloContratista || esContratista,
  );
  const todosItems = [...ITEMS_PRINCIPALES, ...itemsGestionVisibles];
  const tituloActual =
    todosItems.find((i) => i.id === rutaActiva)?.etiqueta ?? 'ObraPago';

  const rolTexto = esContratista ? 'Contratista' : 'Jefe de obra';

  const seleccionarRuta = (ruta: RutaApp) => {
    onCambiarRuta(ruta);
    setMenuMovilAbierto(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Barra lateral fija para escritorio */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white">
            <HardHat className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            ObraPago
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          <div>
            <p className="px-3 text-xs font-semibold text-slate-500">Operación diaria</p>
            <div className="mt-2 space-y-1">
              {ITEMS_PRINCIPALES.map((item) => {
                const Icono = item.icono;
                const activo = rutaActiva === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => seleccionarRuta(item.id)}
                    className={`flex min-h-[42px] w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                      activo
                        ? 'bg-blue-50 text-blue-800 font-semibold'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icono className={`h-4 w-4 shrink-0 ${activo ? 'text-blue-700' : 'text-slate-500'}`} />
                    <span className="truncate">{item.etiqueta}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="px-3 text-xs font-semibold text-slate-500">Administración</p>
            <div className="mt-2 space-y-1">
              {itemsGestionVisibles.map((item) => {
                const Icono = item.icono;
                const activo = rutaActiva === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => seleccionarRuta(item.id)}
                    className={`flex min-h-[42px] w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                      activo
                        ? 'bg-blue-50 text-blue-800 font-semibold'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icono className={`h-4 w-4 shrink-0 ${activo ? 'text-blue-700' : 'text-slate-500'}`} />
                    <span className="truncate">{item.etiqueta}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3">
          <PWAInstallButton />
          <div className="text-xs text-slate-600">
            <p className="font-semibold text-slate-900 truncate">{usuario?.nombre}</p>
            <p className="mt-0.5 text-slate-500">
              {rolTexto} · {usuario?.usuario}
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Columna principal */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Top Bar compacto móvil y escritorio */}
        <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-white lg:hidden shrink-0">
              <HardHat className="h-4 w-4" />
            </div>
            <h1 className="text-base lg:text-lg font-semibold text-slate-900 truncate">
              {tituloActual}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap">
                <WifiOff className="h-3.5 w-3.5" />
                Sin conexión
              </span>
            )}
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap">
              <span className="font-medium text-slate-900">{usuario?.nombre}</span>
              <span aria-hidden="true">·</span>
              <span>{rolTexto}</span>
            </div>
            <div className="lg:hidden">
              <PWAInstallButton />
            </div>
          </div>
        </header>

        {/* Área de contenido */}
        <main className="flex-1 px-4 py-5 pb-24 lg:px-8 lg:py-6 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Navegación inferior fija para móvil (5 botones ergonómicos) */}
      <nav
        aria-label="Navegación principal móvil"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe lg:hidden"
      >
        <div className="grid grid-cols-5 h-15">
          {ITEMS_PRINCIPALES.map((item) => {
            const Icono = item.icono;
            const activo = rutaActiva === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => seleccionarRuta(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 transition-colors ${
                  activo ? 'text-blue-700 font-semibold' : 'text-slate-600'
                }`}
              >
                <Icono className="h-5 w-5" />
                <span className="text-[11px] leading-none whitespace-nowrap">
                  {item.etiquetaCorta}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMenuMovilAbierto(true)}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 transition-colors ${
              ITEMS_GESTION.some((i) => i.id === rutaActiva)
                ? 'text-blue-700 font-semibold'
                : 'text-slate-600'
            }`}
          >
            <Menu className="h-5 w-5" />
            <span className="text-[11px] leading-none whitespace-nowrap">Más</span>
          </button>
        </div>
      </nav>

      {/* Hoja inferior "Más" para móvil */}
      {menuMovilAbierto && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-end lg:hidden"
          onClick={() => setMenuMovilAbierto(false)}
        >
          <div
            className="w-full rounded-t-2xl bg-white p-5 pb-8 shadow-xl border-t border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <p className="text-sm font-semibold text-slate-900">{usuario?.nombre}</p>
                <p className="text-xs text-slate-500">
                  {rolTexto} · {usuario?.usuario}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuMovilAbierto(false)}
                aria-label="Cerrar menú"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 space-y-1">
              {itemsGestionVisibles.map((item) => {
                const Icono = item.icono;
                const activo = rutaActiva === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => seleccionarRuta(item.id)}
                    className={`flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium ${
                      activo
                        ? 'bg-blue-50 text-blue-800 font-semibold'
                        : 'text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <Icono className="h-5 w-5 text-slate-500" />
                    <span>{item.etiqueta}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={logout}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-4 w-4" />
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
