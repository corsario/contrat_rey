import React, { createContext, useContext, useEffect, useState } from 'react';
import { getDatabase } from '../db/driverFactory';
import {
  cambiarContrasenaPropia,
  iniciarSesion,
  limpiarSesionLocal,
  verificarSesionEnBD,
} from '../services/authService';
import type { UsuarioSesion } from '../types';

interface AuthContextValue {
  usuario: UsuarioSesion | null;
  cargando: boolean;
  errorInicializacion: string | null;
  esContratista: boolean;
  login: (usuario: string, contrasena: string) => Promise<void>;
  logout: () => void;
  cambiarContrasena: (actual: string, nueva: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorInicializacion, setErrorInicializacion] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await getDatabase();
        const sesion = await verificarSesionEnBD();
        if (mounted) {
          setUsuario(sesion);
        }
      } catch (err) {
        if (mounted) {
          setErrorInicializacion(
            err instanceof Error
              ? err.message
              : 'Error al inicializar la base de datos local.',
          );
        }
      } finally {
        if (mounted) {
          setCargando(false);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const login = async (usuarioInput: string, contrasena: string) => {
    const sesion = await iniciarSesion(usuarioInput, contrasena);
    setUsuario(sesion);
  };

  const logout = () => {
    limpiarSesionLocal();
    setUsuario(null);
  };

  const cambiarContrasena = async (actual: string, nueva: string) => {
    if (!usuario) throw new Error('No hay sesión activa.');
    const actualizada = await cambiarContrasenaPropia({
      usuarioId: usuario.id,
      contrasenaActual: actual,
      contrasenaNueva: nueva,
    });
    setUsuario(actualizada);
  };

  return (
    <AuthContext.Provider
      value={{
        usuario,
        cargando,
        errorInicializacion,
        esContratista: usuario?.rol === 'contratista',
        login,
        logout,
        cambiarContrasena,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider.');
  }
  return ctx;
}
