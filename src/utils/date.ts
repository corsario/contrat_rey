const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validarFechaISO(fecha: string): boolean {
  if (!ISO_DATE_RE.test(fecha)) {
    return false;
  }
  const [y, m, d] = fecha.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function hoyISO(): string {
  const ahora = new Date();
  const y = ahora.getFullYear();
  const m = String(ahora.getMonth() + 1).padStart(2, '0');
  const d = String(ahora.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sumarDiasISO(fechaISO: string, dias: number): string {
  if (!validarFechaISO(fechaISO)) {
    throw new Error(`Fecha inválida: ${fechaISO}`);
  }
  const [y, m, d] = fechaISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + dias));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Devuelve el lunes y el domingo (semana laboral completa de lunes a domingo)
 * correspondiente a la fecha indicada.
 */
export function getRangoSemanaISO(fechaISO: string = hoyISO()): {
  semanaInicio: string;
  semanaFin: string;
} {
  if (!validarFechaISO(fechaISO)) {
    throw new Error(`Fecha inválida: ${fechaISO}`);
  }
  const [y, m, d] = fechaISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0 = domingo, 1 = lunes ... 6 = sabado
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const semanaInicio = sumarDiasISO(fechaISO, diffToMonday);
  const semanaFin = sumarDiasISO(semanaInicio, 6);
  return { semanaInicio, semanaFin };
}

export function getDiasSemana(semanaInicio: string): Array<{
  fecha: string;
  etiquetaCorta: string;
  diaNumero: string;
}> {
  const nombres = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const resultado: Array<{ fecha: string; etiquetaCorta: string; diaNumero: string }> = [];
  for (let i = 0; i < 7; i++) {
    const fecha = sumarDiasISO(semanaInicio, i);
    resultado.push({
      fecha,
      etiquetaCorta: nombres[i],
      diaNumero: fecha.slice(8, 10),
    });
  }
  return resultado;
}

export function formatFechaCorta(fechaISO: string): string {
  if (!validarFechaISO(fechaISO)) {
    return fechaISO;
  }
  const [y, m, d] = fechaISO.split('-');
  return `${d}/${m}/${y}`;
}

export function formatFechaHora(isoTimestamp: string | null): string {
  if (!isoTimestamp) return '-';
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return isoTimestamp;
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${d}/${m}/${y} ${hh}:${mm}`;
}
