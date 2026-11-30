import bcrypt from 'bcryptjs';
import { getDatabase } from '../db/driverFactory';
import { NominaDomainError } from '../domain/nomina';
import type { RolUsuario, Usuario, UsuarioSesion } from '../types';

const SESSION_KEY = 'obrapago_sesion_v1';

function toUsuarioSesion(row: Usuario): UsuarioSesion {
  return {
    id: Number(row.id),
    usuario: row.usuario,
    nombre: row.nombre,
    rol: row.rol,
    debe_cambiar_contrasena: Number(row.debe_cambiar_contrasena) === 1,
  };
}

export function guardarSesionLocal(sesion: UsuarioSesion): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(sesion));
}

export function limpiarSesionLocal(): void {
  localStorage.removeItem(SESSION_KEY);
}

export function obtenerSesionLocal(): UsuarioSesion | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UsuarioSesion;
    if (!parsed || typeof parsed.id !== 'number' || !parsed.usuario || !parsed.rol) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function verificarSesionEnBD(): Promise<UsuarioSesion | null> {
  const local = obtenerSesionLocal();
  if (!local) return null;

  const db = await getDatabase();
  const rows = await db.query<Usuario>(
    `SELECT * FROM usuarios WHERE id = ? AND activo = 1`,
    [local.id],
  );
  if (rows.length === 0) {
    limpiarSesionLocal();
    return null;
  }
  const sesion = toUsuarioSesion(rows[0]);
  guardarSesionLocal(sesion);
  return sesion;
}

export async function iniciarSesion(
  usuarioInput: string,
  contrasena: string,
): Promise<UsuarioSesion> {
  const usuario = usuarioInput.trim().toLowerCase();
  if (!usuario || !contrasena) {
    throw new Error('Debe ingresar usuario y contraseña.');
  }

  const db = await getDatabase();
  const rows = await db.query<Usuario>(
    `SELECT * FROM usuarios WHERE LOWER(usuario) = ?`,
    [usuario],
  );

  if (rows.length === 0) {
    throw new Error('Usuario o contraseña incorrectos.');
  }

  const user = rows[0];
  if (Number(user.activo) !== 1) {
    throw new Error('Esta cuenta de usuario se encuentra desactivada.');
  }

  const ok = bcrypt.compareSync(contrasena, user.hash_contrasena);
  if (!ok) {
    throw new Error('Usuario o contraseña incorrectos.');
  }

  const sesion = toUsuarioSesion(user);
  guardarSesionLocal(sesion);
  return sesion;
}

export async function cambiarContrasenaPropia(params: {
  usuarioId: number;
  contrasenaActual: string;
  contrasenaNueva: string;
}): Promise<UsuarioSesion> {
  if (params.contrasenaNueva.trim().length < 6) {
    throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
  }
  if (params.contrasenaActual === params.contrasenaNueva) {
    throw new Error('La nueva contraseña debe ser distinta a la actual.');
  }

  const db = await getDatabase();
  const rows = await db.query<Usuario>(`SELECT * FROM usuarios WHERE id = ?`, [
    params.usuarioId,
  ]);
  if (rows.length === 0) {
    throw new Error('Usuario no encontrado.');
  }

  const user = rows[0];
  if (!bcrypt.compareSync(params.contrasenaActual, user.hash_contrasena)) {
    throw new Error('La contraseña actual es incorrecta.');
  }

  const nuevoHash = bcrypt.hashSync(params.contrasenaNueva, 8);
  await db.execute(
    `UPDATE usuarios SET hash_contrasena = ?, debe_cambiar_contrasena = 0 WHERE id = ?`,
    [nuevoHash, params.usuarioId],
  );

  const actualizado: Usuario = {
    ...user,
    hash_contrasena: nuevoHash,
    debe_cambiar_contrasena: 0,
  };
  const sesion = toUsuarioSesion(actualizado);
  guardarSesionLocal(sesion);
  return sesion;
}

function exigirContratista(rolActor: RolUsuario): void {
  if (rolActor !== 'contratista') {
    throw new NominaDomainError(
      'PERMISO_DENEGADO',
      'Solo el Contratista puede gestionar cuentas de usuario.',
    );
  }
}

export async function listarUsuarios(rolActor: RolUsuario): Promise<Omit<Usuario, 'hash_contrasena'>[]> {
  exigirContratista(rolActor);
  const db = await getDatabase();
  return db.query<Omit<Usuario, 'hash_contrasena'>>(
    `SELECT id, usuario, nombre, rol, debe_cambiar_contrasena, activo, creado_en
     FROM usuarios
     ORDER BY rol ASC, nombre ASC`,
  );
}

export async function crearUsuario(
  rolActor: RolUsuario,
  datos: {
    usuario: string;
    nombre: string;
    rol: RolUsuario;
    contrasenaTemporal: string;
  },
): Promise<number> {
  exigirContratista(rolActor);

  const usuario = datos.usuario.trim().toLowerCase();
  const nombre = datos.nombre.trim();
  if (!usuario || usuario.length < 3) {
    throw new Error('El identificador de usuario debe tener al menos 3 caracteres.');
  }
  if (!nombre) {
    throw new Error('El nombre completo es obligatorio.');
  }
  if (datos.contrasenaTemporal.trim().length < 6) {
    throw new Error('La contraseña temporal debe tener al menos 6 caracteres.');
  }

  const db = await getDatabase();
  const existentes = await db.query<{ id: number }>(
    `SELECT id FROM usuarios WHERE LOWER(usuario) = ?`,
    [usuario],
  );
  if (existentes.length > 0) {
    throw new Error(`Ya existe un usuario con el identificador "${usuario}".`);
  }

  const hash = bcrypt.hashSync(datos.contrasenaTemporal, 8);
  const res = await db.execute(
    `INSERT INTO usuarios (usuario, nombre, rol, hash_contrasena, debe_cambiar_contrasena, activo, creado_en)
     VALUES (?, ?, ?, ?, 1, 1, ?)`,
    [usuario, nombre, datos.rol, hash, new Date().toISOString()],
  );
  return Number(res.lastInsertRowId ?? 0);
}

export async function actualizarUsuario(
  rolActor: RolUsuario,
  id: number,
  datos: {
    nombre: string;
    rol: RolUsuario;
    activo: boolean;
  },
  actorId: number,
): Promise<void> {
  exigirContratista(rolActor);
  const nombre = datos.nombre.trim();
  if (!nombre) {
    throw new Error('El nombre del usuario es obligatorio.');
  }
  if (id === actorId && !datos.activo) {
    throw new Error('No puede desactivar su propia cuenta activa.');
  }
  if (id === actorId && datos.rol !== 'contratista') {
    throw new Error('No puede degradar su propio rol de Contratista.');
  }

  const db = await getDatabase();
  await db.execute(
    `UPDATE usuarios SET nombre = ?, rol = ?, activo = ? WHERE id = ?`,
    [nombre, datos.rol, datos.activo ? 1 : 0, id],
  );
}

export async function restablecerContrasenaUsuario(
  rolActor: RolUsuario,
  id: number,
  nuevaContrasena: string,
): Promise<void> {
  exigirContratista(rolActor);
  if (nuevaContrasena.trim().length < 6) {
    throw new Error('La contraseña temporal debe tener al menos 6 caracteres.');
  }
  const db = await getDatabase();
  const hash = bcrypt.hashSync(nuevaContrasena, 8);
  await db.execute(
    `UPDATE usuarios SET hash_contrasena = ?, debe_cambiar_contrasena = 1 WHERE id = ?`,
    [hash, id],
  );
}

export async function eliminarUsuarioDefinitivo(
  rolActor: RolUsuario,
  id: number,
  actorId: number,
): Promise<void> {
  exigirContratista(rolActor);
  if (id === actorId) {
    throw new Error('No puede eliminar su propia cuenta.');
  }
  const db = await getDatabase();
  try {
    await db.execute(`DELETE FROM usuarios WHERE id = ?`, [id]);
  } catch {
    throw new Error(
      'No se puede eliminar este usuario porque tiene registros históricos vinculados (nóminas, producción o ajustes). Puede desactivarlo en su lugar.',
    );
  }
}
