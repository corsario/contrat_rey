import bcrypt from 'bcryptjs';
import type { DatabaseDriver, Migration } from '../types';

export const migration002SeedData: Migration = {
  version: 2,
  nombre: '002_seed_data',
  async up(db: DatabaseDriver): Promise<void> {
    const ahora = new Date().toISOString();

    // Usuarios iniciales obligatorios (ambos deben cambiar contraseña en primer acceso)
    const hashContratista = bcrypt.hashSync('Contratista2026*', 8);
    const hashJefe = bcrypt.hashSync('Jefe2026*', 8);

    await db.execute(
      `INSERT INTO usuarios (usuario, nombre, rol, hash_contrasena, debe_cambiar_contrasena, activo, creado_en)
       VALUES (?, ?, ?, ?, 1, 1, ?)`,
      ['contratista', 'Carlos Mendoza', 'contratista', hashContratista, ahora],
    );

    await db.execute(
      `INSERT INTO usuarios (usuario, nombre, rol, hash_contrasena, debe_cambiar_contrasena, activo, creado_en)
       VALUES (?, ?, ?, ?, 1, 1, ?)`,
      ['jefe', 'Luis Hernández', 'jefe_obra', hashJefe, ahora],
    );

    // Cargos base iniciales de construcción
    const cargosIniciales = [
      { nombre: 'Maestro de obra', salario: 120000 }, // 1.200,00 CUP
      { nombre: 'Albañil', salario: 80000 },          // 800,00 CUP
      { nombre: 'Ayudante', salario: 50000 },         // 500,00 CUP
    ];
    for (const cargo of cargosIniciales) {
      await db.execute(
        `INSERT INTO cargos (nombre, salario_diario_base_centavos, activo, creado_en)
         VALUES (?, ?, 1, ?)`,
        [cargo.nombre, cargo.salario, ahora],
      );
    }

    // Catálogo de actividades semilla obligatorio
    // 1. Ladrillo: unidad 'unidad', tarifa base 40,00 CUP (4000 centavos)
    await db.execute(
      `INSERT INTO actividades (nombre, unidad, tarifa_base_centavos, activo, creado_en)
       VALUES (?, ?, ?, 1, ?)`,
      ['Ladrillo', 'unidad', 4000, ahora],
    );

    // 2. Repello: unidad 'm2', tarifa base 0, variantes "En pared" (500,00) y "En placa" (700,00)
    const repelloRes = await db.execute(
      `INSERT INTO actividades (nombre, unidad, tarifa_base_centavos, activo, creado_en)
       VALUES (?, ?, ?, 1, ?)`,
      ['Repello', 'm2', 0, ahora],
    );
    let repelloId = repelloRes.lastInsertRowId;
    if (!repelloId) {
      const rows = await db.query<{ id: number }>(
        `SELECT id FROM actividades WHERE nombre = ?`,
        ['Repello'],
      );
      repelloId = rows[0]?.id;
    }

    if (repelloId) {
      await db.execute(
        `INSERT INTO actividad_variantes (actividad_id, nombre, tarifa_base_centavos, activo, creado_en)
         VALUES (?, ?, ?, 1, ?)`,
        [repelloId, 'En pared', 50000, ahora],
      );
      await db.execute(
        `INSERT INTO actividad_variantes (actividad_id, nombre, tarifa_base_centavos, activo, creado_en)
         VALUES (?, ?, ?, 1, ?)`,
        [repelloId, 'En placa', 70000, ahora],
      );
    }

    // 3. Salpique: unidad 'm2', tarifa base 500,00 CUP
    await db.execute(
      `INSERT INTO actividades (nombre, unidad, tarifa_base_centavos, activo, creado_en)
       VALUES (?, ?, ?, 1, ?)`,
      ['Salpique', 'm2', 50000, ahora],
    );

    // 4. Resane: unidad 'm2', tarifa base 500,00 CUP
    await db.execute(
      `INSERT INTO actividades (nombre, unidad, tarifa_base_centavos, activo, creado_en)
       VALUES (?, ?, ?, 1, ?)`,
      ['Resane', 'm2', 50000, ahora],
    );
  },
};
