import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { formatFechaCorta, hoyISO } from '../utils/date';
import { formatCUP, formatNumeroCUP } from '../utils/money';
import { formatCantidad, formatDias } from '../utils/quantity';
import type { VistaNominaCompleta } from './nominaService';
import type {
  FilaHistorialPagos,
  FilaProduccionPorActividad,
  FilaTotalesPorCargo,
  FilaTotalesPorObra,
  ReciboIndividualTrabajador,
} from './reportesService';

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

async function guardarOCompartirArchivo(params: {
  nombreArchivo: string;
  mimeType: string;
  bytes: Uint8Array;
}): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const base64 = uint8ArrayToBase64(params.bytes);
    const saved = await Filesystem.writeFile({
      path: params.nombreArchivo,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: params.nombreArchivo,
      text: `Documento generado por ObraPago: ${params.nombreArchivo}`,
      url: saved.uri,
      dialogTitle: 'Compartir documento',
    });
    return;
  }

  const blob = new Blob([new Uint8Array(params.bytes)], { type: params.mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = params.nombreArchivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function agregarEncabezadoPDF(
  doc: jsPDF,
  titulo: string,
  subtituloObra: string,
  periodo: string,
): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('ObraPago — Control de Nómina y Destajo', 14, 16);

  doc.setFontSize(11);
  doc.text(titulo, 14, 23);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Obra / Alcance: ${subtituloObra}`, 14, 30);
  doc.text(`Período: ${periodo}`, 14, 35);
  doc.text(`Fecha de emisión: ${formatFechaCorta(hoyISO())}`, 140, 30);
  doc.text('Moneda: CUP', 140, 35);

  doc.setDrawColor(203, 213, 225);
  doc.line(14, 38, 196, 38);
  return 43;
}

function agregarFirmasPDF(doc: jsPDF, finalY: number): void {
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = finalY + 18;
  if (y + 30 > pageHeight) {
    doc.addPage();
    y = 30;
  }
  doc.setDrawColor(100, 116, 139);
  doc.line(22, y + 12, 88, y + 12);
  doc.line(120, y + 12, 186, y + 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Jefe de obra (Firma y fecha)', 30, y + 18);
  doc.text('Contratista (Firma y fecha)', 130, y + 18);
}

function construirFilasFirmasExcel(totalesLabel: string, totalCUP: string): unknown[][] {
  return [
    [],
    [totalesLabel, totalCUP],
    [],
    ['______________________________', '', '______________________________'],
    ['Jefe de obra (Firma)', '', 'Contratista (Firma)'],
  ];
}

export async function exportarNominaSemanalPDF(vista: VistaNominaCompleta): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const periodo = `${formatFechaCorta(vista.semana_inicio)} al ${formatFechaCorta(vista.semana_fin)} (${vista.estado === 'cerrada' ? 'Cerrada' : 'Borrador abierto'})`;
  const startY = agregarEncabezadoPDF(
    doc,
    'Nómina Semanal por Obra',
    vista.obra_nombre,
    periodo,
  );

  const body = vista.trabajadores.map((t) => {
    const ajustesNetos = t.bonos_centavos - t.descuentos_centavos - t.adelantos_centavos;
    return [
      t.trabajador_nombre,
      t.cargo_nombre,
      t.modo_pago.toUpperCase(),
      formatDias(t.dias_efectivos_milesimas),
      formatNumeroCUP(t.importe_jornal_centavos),
      formatNumeroCUP(t.importe_destajo_centavos),
      formatNumeroCUP(ajustesNetos),
      formatNumeroCUP(t.total_centavos),
    ];
  });

  const sumJornal = vista.trabajadores.reduce((s, t) => s + t.importe_jornal_centavos, 0);
  const sumDestajo = vista.trabajadores.reduce((s, t) => s + t.importe_destajo_centavos, 0);
  const sumAjustes = vista.trabajadores.reduce(
    (s, t) => s + t.bonos_centavos - t.descuentos_centavos - t.adelantos_centavos,
    0,
  );

  autoTable(doc, {
    startY,
    head: [['Trabajador', 'Cargo', 'Modo', 'Días', 'Jornal', 'Destajo', 'Ajustes', 'Total CUP']],
    body,
    foot: [
      [
        'TOTAL GENERAL',
        '',
        '',
        '',
        formatNumeroCUP(sumJornal),
        formatNumeroCUP(sumDestajo),
        formatNumeroCUP(sumAjustes),
        formatCUP(vista.total_centavos),
      ],
    ],
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [29, 78, 216] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: {
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY + 20;
  agregarFirmasPDF(doc, finalY);

  const bytes = new Uint8Array(doc.output('arraybuffer'));
  await guardarOCompartirArchivo({
    nombreArchivo: `nomina_${vista.obra_nombre.replace(/\s+/g, '_')}_${vista.semana_inicio}.pdf`,
    mimeType: 'application/pdf',
    bytes,
  });
}

export async function exportarNominaSemanalExcel(vista: VistaNominaCompleta): Promise<void> {
  const rows: unknown[][] = [
    ['ObraPago — Nómina Semanal por Obra'],
    ['Obra:', vista.obra_nombre, 'Fecha de emisión:', formatFechaCorta(hoyISO())],
    [
      'Semana:',
      `${formatFechaCorta(vista.semana_inicio)} al ${formatFechaCorta(vista.semana_fin)}`,
      'Estado:',
      vista.estado === 'cerrada' ? 'Cerrada' : 'Abierta',
    ],
    [],
    [
      'Trabajador',
      'Carnet',
      'Cargo',
      'Modo',
      'Días efectivos',
      'Jornal (CUP)',
      'Destajo (CUP)',
      'Bonos (CUP)',
      'Descuentos (CUP)',
      'Adelantos (CUP)',
      'Total Neto (CUP)',
    ],
  ];

  for (const t of vista.trabajadores) {
    rows.push([
      t.trabajador_nombre,
      t.trabajador_carnet,
      t.cargo_nombre,
      t.modo_pago,
      formatDias(t.dias_efectivos_milesimas),
      formatNumeroCUP(t.importe_jornal_centavos),
      formatNumeroCUP(t.importe_destajo_centavos),
      formatNumeroCUP(t.bonos_centavos),
      formatNumeroCUP(t.descuentos_centavos),
      formatNumeroCUP(t.adelantos_centavos),
      formatNumeroCUP(t.total_centavos),
    ]);
  }

  rows.push(...construirFilasFirmasExcel('TOTAL NÓMINA:', formatCUP(vista.total_centavos)));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Nomina_Semanal');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;

  await guardarOCompartirArchivo({
    nombreArchivo: `nomina_${vista.obra_nombre.replace(/\s+/g, '_')}_${vista.semana_inicio}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    bytes: new Uint8Array(out),
  });
}

export async function exportarReciboIndividualPDF(
  recibo: ReciboIndividualTrabajador,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const t = recibo.trabajador;
  let y = agregarEncabezadoPDF(
    doc,
    `Recibo Individual: ${t.trabajador_nombre} (${t.trabajador_carnet})`,
    recibo.obra_nombre,
    `${formatFechaCorta(recibo.semana_inicio)} al ${formatFechaCorta(recibo.semana_fin)}`,
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Cargo: ${t.cargo_nombre}   |   Modalidad: ${t.modo_pago.toUpperCase()}`, 14, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    head: [['Concepto de pago', 'Detalle', 'Importe CUP']],
    body: [
      [
        'Jornal trabajado',
        `${formatDias(t.dias_efectivos_milesimas)} días x ${formatCUP(t.salario_diario_aplicado_centavos)}`,
        formatNumeroCUP(t.importe_jornal_centavos),
      ],
      ['Producción a destajo', `${t.lineas_produccion.length} línea(s)`, formatNumeroCUP(t.importe_destajo_centavos)],
      ['Bonos', 'Adicionales', formatNumeroCUP(t.bonos_centavos)],
      ['Descuentos', 'Deducciones', `-${formatNumeroCUP(t.descuentos_centavos)}`],
      ['Adelantos', 'Anticipos entregados', `-${formatNumeroCUP(t.adelantos_centavos)}`],
    ],
    foot: [['TOTAL A PAGAR', '', formatCUP(t.total_centavos)]],
    styles: { fontSize: 8.5, cellPadding: 2.3 },
    headStyles: { fillColor: [29, 78, 216] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: { 2: { halign: 'right' } },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 25) + 8;

  if (t.lineas_produccion.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Desglose de producción registrada', 14, y);
    y += 3;
    autoTable(doc, {
      startY: y,
      head: [['Fecha', 'Actividad', 'Variante', 'Cantidad', 'Tarifa CUP', 'Importe CUP']],
      body: t.lineas_produccion.map((l) => [
        formatFechaCorta(l.fecha),
        l.actividad_nombre,
        l.variante_nombre ?? '-',
        formatCantidad(l.cantidad_milesimas, l.unidad),
        formatNumeroCUP(l.tarifa_centavos),
        formatNumeroCUP(l.importe_centavos),
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [51, 65, 85] },
      columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 20) + 4;
  }

  agregarFirmasPDF(doc, y);
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  await guardarOCompartirArchivo({
    nombreArchivo: `recibo_${t.trabajador_nombre.replace(/\s+/g, '_')}_${recibo.semana_inicio}.pdf`,
    mimeType: 'application/pdf',
    bytes,
  });
}

export async function exportarReciboIndividualExcel(
  recibo: ReciboIndividualTrabajador,
): Promise<void> {
  const t = recibo.trabajador;
  const rows: unknown[][] = [
    ['ObraPago — Recibo Individual de Trabajador'],
    ['Trabajador:', t.trabajador_nombre, 'Carnet:', t.trabajador_carnet],
    ['Obra:', recibo.obra_nombre, 'Fecha de emisión:', formatFechaCorta(hoyISO())],
    [
      'Semana:',
      `${formatFechaCorta(recibo.semana_inicio)} al ${formatFechaCorta(recibo.semana_fin)}`,
      'Modo:',
      t.modo_pago,
    ],
    [],
    ['Resumen de Pago', 'Detalle', 'Importe (CUP)'],
    [
      'Jornal',
      `${formatDias(t.dias_efectivos_milesimas)} días x ${formatCUP(t.salario_diario_aplicado_centavos)}`,
      formatNumeroCUP(t.importe_jornal_centavos),
    ],
    ['Destajo', `${t.lineas_produccion.length} líneas`, formatNumeroCUP(t.importe_destajo_centavos)],
    ['Bonos', '', formatNumeroCUP(t.bonos_centavos)],
    ['Descuentos', '', `-${formatNumeroCUP(t.descuentos_centavos)}`],
    ['Adelantos', '', `-${formatNumeroCUP(t.adelantos_centavos)}`],
    ['TOTAL NETO', '', formatCUP(t.total_centavos)],
    [],
    ['Desglose de Producción'],
    ['Fecha', 'Actividad', 'Variante', 'Cantidad', 'Tarifa (CUP)', 'Importe (CUP)'],
    ...t.lineas_produccion.map((l) => [
      formatFechaCorta(l.fecha),
      l.actividad_nombre,
      l.variante_nombre ?? '-',
      formatCantidad(l.cantidad_milesimas, l.unidad),
      formatNumeroCUP(l.tarifa_centavos),
      formatNumeroCUP(l.importe_centavos),
    ]),
    ...construirFilasFirmasExcel('TOTAL RECIBO:', formatCUP(t.total_centavos)),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Recibo');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  await guardarOCompartirArchivo({
    nombreArchivo: `recibo_${t.trabajador_nombre.replace(/\s+/g, '_')}_${recibo.semana_inicio}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    bytes: new Uint8Array(out),
  });
}

export async function exportarTablaGenericaPDF(params: {
  titulo: string;
  alcance: string;
  periodo: string;
  nombreArchivo: string;
  columnas: string[];
  filas: Array<Array<string | number>>;
  pie?: Array<string | number>;
}): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = agregarEncabezadoPDF(doc, params.titulo, params.alcance, params.periodo);

  autoTable(doc, {
    startY,
    head: [params.columnas],
    body: params.filas,
    foot: params.pie ? [params.pie] : undefined,
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [29, 78, 216] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY + 20;
  agregarFirmasPDF(doc, finalY);
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  await guardarOCompartirArchivo({
    nombreArchivo: params.nombreArchivo,
    mimeType: 'application/pdf',
    bytes,
  });
}

export async function exportarTablaGenericaExcel(params: {
  titulo: string;
  alcance: string;
  periodo: string;
  nombreArchivo: string;
  nombreHoja: string;
  columnas: string[];
  filas: Array<Array<string | number>>;
  totalLabel?: string;
  totalValor?: string;
}): Promise<void> {
  const rows: unknown[][] = [
    [`ObraPago — ${params.titulo}`],
    ['Alcance:', params.alcance, 'Fecha de emisión:', formatFechaCorta(hoyISO())],
    ['Período:', params.periodo, 'Moneda:', 'CUP'],
    [],
    params.columnas,
    ...params.filas,
  ];
  if (params.totalLabel && params.totalValor) {
    rows.push(...construirFilasFirmasExcel(params.totalLabel, params.totalValor));
  } else {
    rows.push(...construirFilasFirmasExcel('', ''));
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, params.nombreHoja);
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  await guardarOCompartirArchivo({
    nombreArchivo: params.nombreArchivo,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    bytes: new Uint8Array(out),
  });
}

export type { FilaHistorialPagos, FilaProduccionPorActividad, FilaTotalesPorCargo, FilaTotalesPorObra };
