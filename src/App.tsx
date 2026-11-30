import { useState } from 'react';
import { AppShell, type RutaApp } from './components/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AsistenciaPage } from './pages/AsistenciaPage';
import { CatalogoPage } from './pages/CatalogoPage';
import { DashboardPage } from './pages/DashboardPage';
import { CambioContrasenaObligatorioPage, LoginPage } from './pages/LoginPage';
import { NominaPage } from './pages/NominaPage';
import { ObrasEquipoPage } from './pages/ObrasEquipoPage';
import { ProduccionPage } from './pages/ProduccionPage';
import { ReportesPage } from './pages/ReportesPage';
import { RespaldoPage } from './pages/RespaldoPage';
import { UsuariosPage } from './pages/UsuariosPage';

function AppContenido() {
  const { usuario, cargando, errorInicializacion, esContratista } = useAuth();
  const [rutaActiva, setRutaActiva] = useState<RutaApp>('inicio');
  const [contextoNomina, setContextoNomina] = useState<{
    obraId?: number;
    semanaInicio?: string;
  }>({});
  const [versionDatos, setVersionDatos] = useState(0);

  if (cargando) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="text-base font-semibold text-slate-900">Iniciando ObraPago...</p>
          <p className="text-xs text-slate-500">
            Preparando base de datos local y migraciones sin conexión.
          </p>
        </div>
      </div>
    );
  }

  if (errorInicializacion) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 space-y-3">
          <h1 className="text-base font-semibold text-red-900">
            Error al iniciar la base de datos local
          </h1>
          <p className="text-sm text-slate-700">{errorInicializacion}</p>
        </div>
      </div>
    );
  }

  if (!usuario) {
    return <LoginPage />;
  }

  if (usuario.debe_cambiar_contrasena) {
    return <CambioContrasenaObligatorioPage />;
  }

  const navegarA = (
    ruta: RutaApp,
    contexto?: { obraId?: number; semanaInicio?: string },
  ) => {
    if (ruta === 'usuarios' && !esContratista) {
      setRutaActiva('inicio');
      return;
    }
    if (ruta === 'nomina' && contexto) {
      setContextoNomina(contexto);
    }
    setRutaActiva(ruta);
  };

  return (
    <AppShell rutaActiva={rutaActiva} onCambiarRuta={(r) => navegarA(r)}>
      {rutaActiva === 'inicio' && (
        <DashboardPage key={`dash_${versionDatos}`} onIrARuta={navegarA} />
      )}
      {rutaActiva === 'obras_equipo' && (
        <ObrasEquipoPage key={`eq_${versionDatos}`} />
      )}
      {rutaActiva === 'asistencia' && (
        <AsistenciaPage key={`asis_${versionDatos}`} />
      )}
      {rutaActiva === 'produccion' && (
        <ProduccionPage key={`prod_${versionDatos}`} />
      )}
      {rutaActiva === 'nomina' && (
        <NominaPage
          key={`nom_${versionDatos}_${contextoNomina.obraId ?? 0}_${contextoNomina.semanaInicio ?? ''}`}
          obraInicialId={contextoNomina.obraId}
          semanaInicial={contextoNomina.semanaInicio}
        />
      )}
      {rutaActiva === 'catalogo' && <CatalogoPage key={`cat_${versionDatos}`} />}
      {rutaActiva === 'reportes' && <ReportesPage key={`rep_${versionDatos}`} />}
      {rutaActiva === 'respaldo' && (
        <RespaldoPage
          onRespaldoRestaurado={() => setVersionDatos((v) => v + 1)}
        />
      )}
      {rutaActiva === 'usuarios' && <UsuariosPage key={`usr_${versionDatos}`} />}
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContenido />
    </AuthProvider>
  );
}
