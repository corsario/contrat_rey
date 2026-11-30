import type { UnidadMedida } from '../types';

export function formatUnidad(unidad: UnidadMedida): string {
  switch (unidad) {
    case 'unidad':
      return 'u.';
    case 'm2':
      return 'm²';
    case 'm3':
      return 'm³';
    case 'ml':
      return 'ml';
    case 'global':
      return 'global';
  }
}

export function formatUnidadLarga(unidad: UnidadMedida): string {
  switch (unidad) {
    case 'unidad':
      return 'Unidad';
    case 'm2':
      return 'Metro cuadrado (m²)';
    case 'm3':
      return 'Metro cúbico (m³)';
    case 'ml':
      return 'Metro lineal (ml)';
    case 'global':
      return 'Global';
  }
}

export function formatCantidadNumero(milesimas: number, unidad?: UnidadMedida): string {
  const safe = Number.isFinite(milesimas) ? Math.round(milesimas) : 0;
  const negativo = safe < 0;
  const abs = Math.abs(safe);
  const entero = Math.floor(abs / 1000);
  const dec = abs % 1000;

  const enteroStr = entero.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  if (unidad === 'unidad' && dec === 0) {
    return `${negativo ? '-' : ''}${enteroStr}`;
  }

  return `${negativo ? '-' : ''}${enteroStr},${dec.toString().padStart(3, '0')}`;
}

export function formatCantidad(milesimas: number, unidad: UnidadMedida): string {
  return `${formatCantidadNumero(milesimas, unidad)} ${formatUnidad(unidad)}`;
}

export function milesimasToInput(milesimas: number, unidad?: UnidadMedida): string {
  const safe = Number.isFinite(milesimas) ? Math.round(milesimas) : 0;
  const entero = Math.floor(safe / 1000);
  const dec = safe % 1000;
  if (unidad === 'unidad' && dec === 0) {
    return String(entero);
  }
  return `${entero}.${dec.toString().padStart(3, '0')}`;
}

export function parseCantidadAMilesimas(valor: string | number): number {
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) {
      throw new Error('La cantidad numérica no es válida.');
    }
    return Math.round(valor * 1000);
  }

  let raw = valor.trim().replace(/\s+/g, '');
  if (!raw) {
    throw new Error('Debe ingresar una cantidad válida.');
  }

  const tieneComa = raw.includes(',');
  const tienePunto = raw.includes('.');

  if (tieneComa && tienePunto) {
    const ultComa = raw.lastIndexOf(',');
    const ultPunto = raw.lastIndexOf('.');
    if (ultComa > ultPunto) {
      raw = raw.replace(/\./g, '').replace(',', '.');
    } else {
      raw = raw.replace(/,/g, '');
    }
  } else if (tieneComa) {
    raw = raw.replace(',', '.');
  }

  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new Error('Formato de cantidad inválido.');
  }

  const negativo = raw.startsWith('-');
  const limpio = negativo ? raw.slice(1) : raw;
  const [enteroStr, decStr = ''] = limpio.split('.');
  const decPadded = (decStr + '0000').slice(0, 4);
  const base = Number(enteroStr) * 1000 + Number(decPadded.slice(0, 3));
  const cuartoDigito = Number(decPadded[3]);
  const redondeado = cuartoDigito >= 5 ? base + 1 : base;

  return negativo ? -redondeado : redondeado;
}

export function formatDias(milesimas: number): string {
  const safe = Number.isFinite(milesimas) ? Math.round(milesimas) : 0;
  const entero = Math.floor(safe / 1000);
  const dec = Math.round((safe % 1000) / 100);
  if (dec === 10) {
    return `${entero + 1},0`;
  }
  return `${entero},${dec}`;
}
