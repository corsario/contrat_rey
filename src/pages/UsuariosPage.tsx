import { Edit2, KeyRound, Plus, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FeedbackBanner, type MensajeEstado } from '../components/FeedbackBanner';
import { useAuth } from '../context/AuthContext';
import {
  actualizarUsuario,
  crearUsuario,
  eliminarUsuarioDefinitivo,
  listarUsuarios,
  restablecerContrasenaUsuario,
} from '../services/authService';
import type { RolUsuario, Usuario } from '../types';

type UsuarioListado = Omit<Usuario, 'hash_contrasena'>;

export const UsuariosPage: React.FC = () => {
  const { usuario, esContratista } = useAuth();
  const [usuarios, setUsuarios] = useState<UsuarioListado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<MensajeEstado | null>(null);

  const [formCrear, setFormCrear] = useState<{
    usuario: string;
    nombre: string;
    rol: RolUsuario;
    contrasenaTemporal: string;
  } | null>(null);

  const [formEditar, setFormEditar] = useState<{
    id: number;
    usuario: string;
    nombre: string;
    rol: RolUsuario;
    activo: boolean;
  } | null>(null);

  const [formReset, setFormReset] = useState<{
    id: number;
    nombre: string;
    nuevaContrasena: string;
  } | null>(null);

  const [borrado, setBorrado] = useState<UsuarioListado | null>(null);

  const cargar = async () => {
    if (!usuario || !esContratista) return;
    setCargando(true);
    try {
      const lista = await listarUsuarios(usuario.rol);
      setUsuarios(lista);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudieron cargar los usuarios.',
      });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, [esContratista]);

  if (!esContratista || !usuario) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
        Acceso restringido. Solo el Contratista puede gestionar cuentas de usuario.
      </div>
    );
  }

  const handleCrear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCrear) return;
    setMensaje(null);
    try {
      await crearUsuario(usuario.rol, formCrear);
      setFormCrear(null);
      setMensaje({
        tipo: 'exito',
        texto: 'Usuario creado. Deberá cambiar su contraseña en el primer acceso.',
      });
      await cargar();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo crear el usuario.',
      });
    }
  };

  const handleEditar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formEditar) return;
    setMensaje(null);
    try {
      await actualizarUsuario(
        usuario.rol,
        formEditar.id,
        {
          nombre: formEditar.nombre,
          rol: formEditar.rol,
          activo: formEditar.activo,
        },
        usuario.id,
      );
      setFormEditar(null);
      setMensaje({ tipo: 'exito', texto: 'Usuario actualizado.' });
      await cargar();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo actualizar el usuario.',
      });
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formReset) return;
    setMensaje(null);
    try {
      await restablecerContrasenaUsuario(
        usuario.rol,
        formReset.id,
        formReset.nuevaContrasena,
      );
      setFormReset(null);
      setMensaje({
        tipo: 'exito',
        texto: 'Contraseña temporal restablecida correctamente.',
      });
      await cargar();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo restablecer la contraseña.',
      });
    }
  };

  const handleBorrar = async () => {
    if (!borrado) return;
    setMensaje(null);
    try {
      await eliminarUsuarioDefinitivo(usuario.rol, borrado.id, usuario.id);
      setBorrado(null);
      setMensaje({ tipo: 'exito', texto: 'Usuario eliminado definitivamente.' });
      await cargar();
    } catch (err) {
      setBorrado(null);
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo eliminar el usuario.',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Gestión de usuarios (Contratista)
          </h2>
          <p className="text-xs text-slate-600">
            Solo existen dos roles: Contratista y Jefe de obra. Sin registro público.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setFormCrear({
              usuario: '',
              nombre: '',
              rol: 'jefe_obra',
              contrasenaTemporal: '',
            })
          }
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
        >
          <Plus className="h-4 w-4" />
          Nuevo usuario
        </button>
      </div>

      <FeedbackBanner mensaje={mensaje} onCerrar={() => setMensaje(null)} />

      {formCrear && (
        <form
          onSubmit={handleCrear}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">Crear usuario</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Identificador (login)
              </label>
              <input
                type="text"
                value={formCrear.usuario}
                onChange={(e) => setFormCrear({ ...formCrear, usuario: e.target.value })}
                placeholder="Ej. jefe_norte"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nombre completo
              </label>
              <input
                type="text"
                value={formCrear.nombre}
                onChange={(e) => setFormCrear({ ...formCrear, nombre: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Rol</label>
              <select
                value={formCrear.rol}
                onChange={(e) =>
                  setFormCrear({ ...formCrear, rol: e.target.value as RolUsuario })
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="jefe_obra">Jefe de obra</option>
                <option value="contratista">Contratista</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Contraseña temporal
              </label>
              <input
                type="password"
                value={formCrear.contrasenaTemporal}
                onChange={(e) =>
                  setFormCrear({ ...formCrear, contrasenaTemporal: e.target.value })
                }
                placeholder="Mín. 6 caracteres"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormCrear(null)}
              className="min-h-[42px] rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[42px] rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Crear usuario
            </button>
          </div>
        </form>
      )}

      {formEditar && (
        <form
          onSubmit={handleEditar}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">
            Editar usuario ({formEditar.usuario})
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Nombre</label>
              <input
                type="text"
                value={formEditar.nombre}
                onChange={(e) => setFormEditar({ ...formEditar, nombre: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Rol</label>
              <select
                value={formEditar.rol}
                onChange={(e) =>
                  setFormEditar({ ...formEditar, rol: e.target.value as RolUsuario })
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="jefe_obra">Jefe de obra</option>
                <option value="contratista">Contratista</option>
              </select>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={formEditar.activo}
                onChange={(e) => setFormEditar({ ...formEditar, activo: e.target.checked })}
                className="h-4 w-4"
              />
              Cuenta activa
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormEditar(null)}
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

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {cargando ? (
          <div className="p-8 text-center text-sm text-slate-500">Cargando usuarios...</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {usuarios.map((u) => (
              <div
                key={u.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {u.nombre}
                    {u.id === usuario.id ? ' (Tu cuenta)' : ''}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    <span className="font-mono">{u.usuario}</span> ·{' '}
                    {u.rol === 'contratista' ? 'Contratista' : 'Jefe de obra'} ·{' '}
                    {u.activo === 1 ? 'Activo' : 'Desactivado'}
                    {u.debe_cambiar_contrasena === 1 ? ' · Pendiente cambio de clave' : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFormEditar({
                        id: u.id,
                        usuario: u.usuario,
                        nombre: u.nombre,
                        rol: u.rol,
                        activo: u.activo === 1,
                      })
                    }
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFormReset({ id: u.id, nombre: u.nombre, nuevaContrasena: '' })
                    }
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Clave temporal
                  </button>
                  {u.id !== usuario.id && (
                    <button
                      type="button"
                      onClick={() => setBorrado(u)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 hover:bg-red-50"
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

      {formReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleReset}
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Restablecer contraseña temporal
            </h3>
            <p className="text-xs text-slate-600">Usuario: {formReset.nombre}</p>
            <input
              type="password"
              value={formReset.nuevaContrasena}
              onChange={(e) =>
                setFormReset({ ...formReset, nuevaContrasena: e.target.value })
              }
              placeholder="Nueva contraseña temporal (mín. 6)"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormReset(null)}
                className="min-h-[42px] rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Restablecer
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        abierto={Boolean(borrado)}
        titulo="Eliminar usuario"
        mensaje={`¿Desea eliminar definitivamente a "${borrado?.nombre ?? ''}"?`}
        etiquetaConfirmar="Eliminar"
        peligroso
        onConfirmar={handleBorrar}
        onCancelar={() => setBorrado(null)}
      />
    </div>
  );
};
