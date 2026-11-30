export function formatNumeroCUP(centavos: number): string {
  const safe = Number.isFinite(centavos) ? Math.round(centavos) : 0;
  const negativo = safe < 0;
  const abs = Math.abs(safe);
  const pesos = Math.floor(abs / 100);
  const dec = abs % 100;

  const pesosStr = pesos
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decStr = dec.toString().padStart(2, '0');

  return `${negativo ? '-' : ''}${pesosStr},${decStr}`;
}

export function formatCUP(centavos: number): string {
  return `${formatNumeroCUP(centavos)} CUP`;
}

export function centavosToInput(centavos: number): string {
  const safe = Number.isFinite(centavos) ? Math.round(centavos) : 0;
  const negativo = safe < 0;
  const abs = Math.abs(safe);
  const pesos = Math.floor(abs / 100);
  const dec = abs % 100;
  return `${negativo ? '-' : ''}${pesos}.${dec.toString().padStart(2, '0')}`;
}

export function pesosToCentavos(valor: string | number): number {
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) {
      throw new Error('El importe numérico no es válido.');
    }
    return Math.round(valor * 100);
  }

  let raw = valor.trim().replace(/\s+/g, '');
  if (!raw) {
    throw new Error('Debe ingresar un importe válido.');
  }

  const tieneComa = raw.includes(',');
  const tienePunto = raw.includes('.');

  if (tieneComa && tienePunto) {
    // El último separador define los decimales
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
    throw new Error('Formato de importe inválido.');
  }

  const negativo = raw.startsWith('-');
  const limpio = negativo ? raw.slice(1) : raw;
  const [enteroStr, decStr = ''] = limpio.split('.');
  const decPadded = (decStr + '000').slice(0, 3);
  const baseCentavos = Number(enteroStr) * 100 + Number(decPadded.slice(0, 2));
  const tercerDigito = Number(decPadded[2]);
  const redondeado = tercerDigito >= 5 ? baseCentavos + 1 : baseCentavos;

  return negativo ? -redondeado : redondeado;
}
