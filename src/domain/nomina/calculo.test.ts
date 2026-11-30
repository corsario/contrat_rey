import { describe, expect, it } from 'vitest';
import {
  calcularDetalleNomina,
  calcularDiasEfectivosMilesimas,
  calcularImporteLineaCentavos,
  NominaDomainError,
  resolverTarifaVigente,
  validarCarnetUnico,
} from './index';

const SEMANA_INICIO = '2026-11-23';
const SEMANA_FIN = '2026-11-29';

describe('Módulo de cálculo de nómina y destajo', () => {
  it('1. Semana completa jornal: 6 días x 800,00 = 4.800,00 CUP', () => {
    const dias = calcularDiasEfectivosMilesimas([
      'presente',
      'presente',
      'presente',
      'presente',
      'presente',
      'presente',
      'ausente',
    ]);
    expect(dias).toBe(6000);

    const res = calcularDetalleNomina({
      modoPago: 'jornal',
      diasEfectivosMilesimas: dias,
      salarioDiarioCentavos: 80000,
      produccion: [],
      bonosCentavos: 0,
      descuentosCentavos: 0,
      adelantosCentavos: 0,
      semanaInicio: SEMANA_INICIO,
      semanaFin: SEMANA_FIN,
    });

    expect(res.importeJornalCentavos).toBe(480000);
    expect(res.importeDestajoCentavos).toBe(0);
    expect(res.totalCentavos).toBe(480000);
  });

  it('2. Medio día: 5,5 días x 800,00 = 4.400,00 CUP', () => {
    const dias = calcularDiasEfectivosMilesimas([
      'presente',
      'presente',
      'presente',
      'presente',
      'presente',
      'medio_dia',
      'permiso',
    ]);
    expect(dias).toBe(5500);

    const res = calcularDetalleNomina({
      modoPago: 'jornal',
      diasEfectivosMilesimas: dias,
      salarioDiarioCentavos: 80000,
      produccion: [],
      bonosCentavos: 0,
      descuentosCentavos: 0,
      adelantosCentavos: 0,
      semanaInicio: SEMANA_INICIO,
      semanaFin: SEMANA_FIN,
    });

    expect(res.importeJornalCentavos).toBe(440000);
    expect(res.totalCentavos).toBe(440000);
  });

  it('3. Cambio de obra o cargo a mitad de semana usa la asignación vigente por fecha', () => {
    const res = calcularDetalleNomina({
      modoPago: 'jornal',
      diasEfectivosMilesimas: 6000,
      salarioDiarioCentavos: 80000,
      produccion: [],
      bonosCentavos: 0,
      descuentosCentavos: 0,
      adelantosCentavos: 0,
      semanaInicio: SEMANA_INICIO,
      semanaFin: SEMANA_FIN,
      asistenciasPorDia: [
        { fecha: '2026-11-23', estado: 'presente' },
        { fecha: '2026-11-24', estado: 'presente' },
        { fecha: '2026-11-25', estado: 'presente' },
        { fecha: '2026-11-26', estado: 'presente' },
        { fecha: '2026-11-27', estado: 'presente' },
        { fecha: '2026-11-28', estado: 'presente' },
      ],
      asignacionesPorDia: [
        {
          obraId: 1,
          modoPago: 'jornal',
          salarioDiarioCentavos: 80000, // 3 días x 800 = 2.400,00
          fechaInicio: '2026-11-01',
          fechaFin: '2026-11-25',
        },
        {
          obraId: 1,
          modoPago: 'jornal',
          salarioDiarioCentavos: 100000, // 3 días x 1.000 = 3.000,00
          fechaInicio: '2026-11-26',
          fechaFin: null,
        },
      ],
    });

    expect(res.importeJornalCentavos).toBe(540000);
    expect(res.totalCentavos).toBe(540000);
  });

  it('4. Cambio de salario del cargo tras cerrar nómina no altera el detalle congelado', () => {
    const detalleCerrado = calcularDetalleNomina({
      modoPago: 'jornal',
      diasEfectivosMilesimas: 5000,
      salarioDiarioCentavos: 80000,
      produccion: [],
      bonosCentavos: 0,
      descuentosCentavos: 0,
      adelantosCentavos: 0,
      semanaInicio: SEMANA_INICIO,
      semanaFin: SEMANA_FIN,
    });

    // El detalle guardado conserva salarioDiarioAplicadoCentavos (80000),
    // independientemente de que el cargo pase luego a 120000.
    expect(detalleCerrado.salarioDiarioAplicadoCentavos).toBe(80000);
    expect(detalleCerrado.totalCentavos).toBe(400000);

    // Intentar recalcular con nominaCerrada: true lanza error
    expect(() =>
      calcularDetalleNomina({
        modoPago: 'jornal',
        diasEfectivosMilesimas: 5000,
        salarioDiarioCentavos: 120000,
        produccion: [],
        bonosCentavos: 0,
        descuentosCentavos: 0,
        adelantosCentavos: 0,
        semanaInicio: SEMANA_INICIO,
        semanaFin: SEMANA_FIN,
        nominaCerrada: true,
      }),
    ).toThrow(NominaDomainError);
  });

  it('5. Bonos suman al total', () => {
    const res = calcularDetalleNomina({
      modoPago: 'jornal',
      diasEfectivosMilesimas: 5000,
      salarioDiarioCentavos: 80000,
      produccion: [],
      bonosCentavos: 50000,
      descuentosCentavos: 0,
      adelantosCentavos: 0,
      semanaInicio: SEMANA_INICIO,
      semanaFin: SEMANA_FIN,
    });
    expect(res.totalCentavos).toBe(450000);
  });

  it('6. Descuentos restan al total', () => {
    const res = calcularDetalleNomina({
      modoPago: 'jornal',
      diasEfectivosMilesimas: 5000,
      salarioDiarioCentavos: 80000,
      produccion: [],
      bonosCentavos: 0,
      descuentosCentavos: 30000,
      adelantosCentavos: 0,
      semanaInicio: SEMANA_INICIO,
      semanaFin: SEMANA_FIN,
    });
    expect(res.totalCentavos).toBe(370000);
  });

  it('7. Adelantos restan al total', () => {
    const res = calcularDetalleNomina({
      modoPago: 'jornal',
      diasEfectivosMilesimas: 5000,
      salarioDiarioCentavos: 80000,
      produccion: [],
      bonosCentavos: 0,
      descuentosCentavos: 0,
      adelantosCentavos: 150000,
      semanaInicio: SEMANA_INICIO,
      semanaFin: SEMANA_FIN,
    });
    expect(res.totalCentavos).toBe(250000);
  });

  it('8. Total negativo lanza error', () => {
    expect(() =>
      calcularDetalleNomina({
        modoPago: 'jornal',
        diasEfectivosMilesimas: 1000,
        salarioDiarioCentavos: 50000,
        produccion: [],
        bonosCentavos: 0,
        descuentosCentavos: 20000,
        adelantosCentavos: 50000,
        semanaInicio: SEMANA_INICIO,
        semanaFin: SEMANA_FIN,
      }),
    ).toThrowError(/negativo/i);
  });

  it('9. Nómina cerrada no se puede editar', () => {
    try {
      calcularDetalleNomina({
        modoPago: 'jornal',
        diasEfectivosMilesimas: 5000,
        salarioDiarioCentavos: 80000,
        produccion: [],
        bonosCentavos: 0,
        descuentosCentavos: 0,
        adelantosCentavos: 0,
        semanaInicio: SEMANA_INICIO,
        semanaFin: SEMANA_FIN,
        nominaCerrada: true,
      });
      expect.fail('Debió lanzar NominaDomainError');
    } catch (err) {
      expect(err).toBeInstanceOf(NominaDomainError);
      expect((err as NominaDomainError).codigo).toBe('NOMINA_CERRADA');
    }
  });

  it('10. Destajo ladrillo: 1.000 unidades x 40,00 = 40.000,00 CUP', () => {
    const importe = calcularImporteLineaCentavos({
      cantidadMilesimas: 1000000, // 1.000 unidades
      tarifaCentavos: 4000,       // 40,00 CUP
    });
    expect(importe).toBe(4000000);
  });

  it('11. Destajo repello pared: 850,500 m² x 500,00 = 425.250,00 CUP', () => {
    const importe = calcularImporteLineaCentavos({
      cantidadMilesimas: 850500, // 850,500 m²
      tarifaCentavos: 50000,     // 500,00 CUP
    });
    expect(importe).toBe(42525000);
  });

  it('12. Destajo repello placa: 120,000 m² x 700,00 = 84.000,00 CUP', () => {
    const importe = calcularImporteLineaCentavos({
      cantidadMilesimas: 120000, // 120,000 m²
      tarifaCentavos: 70000,     // 700,00 CUP
    });
    expect(importe).toBe(8400000);
  });

  it('13. Mixto: 5 días x 800,00 + 200 ladrillos x 40,00 + bono 500,00 - adelanto 2.000,00', () => {
    const res = calcularDetalleNomina({
      modoPago: 'mixto',
      diasEfectivosMilesimas: 5000,
      salarioDiarioCentavos: 80000,
      produccion: [
        {
          fecha: '2026-11-24',
          cantidadMilesimas: 200000, // 200 ladrillos
          tarifaCentavos: 4000,      // 40,00 CUP
        },
      ],
      bonosCentavos: 50000,
      descuentosCentavos: 0,
      adelantosCentavos: 200000,
      semanaInicio: SEMANA_INICIO,
      semanaFin: SEMANA_FIN,
    });

    expect(res.importeJornalCentavos).toBe(400000);  // 4.000,00 CUP
    expect(res.importeDestajoCentavos).toBe(800000); // 8.000,00 CUP
    expect(res.totalCentavos).toBe(1050000);         // 10.500,00 CUP
  });

  it('14. Destajo puro: los días de asistencia no generan importe de jornal', () => {
    const res = calcularDetalleNomina({
      modoPago: 'destajo',
      diasEfectivosMilesimas: 6000,
      salarioDiarioCentavos: 80000,
      produccion: [
        {
          fecha: '2026-11-25',
          cantidadMilesimas: 10000, // 10,000 m²
          tarifaCentavos: 50000,    // 500,00 CUP
        },
      ],
      bonosCentavos: 0,
      descuentosCentavos: 0,
      adelantosCentavos: 0,
      semanaInicio: SEMANA_INICIO,
      semanaFin: SEMANA_FIN,
    });

    expect(res.importeJornalCentavos).toBe(0);
    expect(res.importeDestajoCentavos).toBe(500000);
    expect(res.totalCentavos).toBe(500000);
  });

  it('15. Redondeo: 0,333 m² x 700,00 = 233,10 CUP exactos (sin deriva de float)', () => {
    const importe = calcularImporteLineaCentavos({
      cantidadMilesimas: 333,
      tarifaCentavos: 70000,
    });
    expect(importe).toBe(23310);
  });

  it('16. Producción con fecha fuera de la semana lanza error', () => {
    expect(() =>
      calcularDetalleNomina({
        modoPago: 'destajo',
        diasEfectivosMilesimas: 0,
        salarioDiarioCentavos: 0,
        produccion: [
          {
            fecha: '2026-11-30', // lunes siguiente
            cantidadMilesimas: 10000,
            tarifaCentavos: 50000,
          },
        ],
        bonosCentavos: 0,
        descuentosCentavos: 0,
        adelantosCentavos: 0,
        semanaInicio: SEMANA_INICIO,
        semanaFin: SEMANA_FIN,
      }),
    ).toThrowError(/fuera de la semana/i);
  });

  it('17. Producción con cantidad 0 o negativa lanza error', () => {
    expect(() =>
      calcularImporteLineaCentavos({
        cantidadMilesimas: 0,
        tarifaCentavos: 50000,
      }),
    ).toThrow(NominaDomainError);

    expect(() =>
      calcularImporteLineaCentavos({
        cantidadMilesimas: -1000,
        tarifaCentavos: 50000,
      }),
    ).toThrow(NominaDomainError);
  });

  it('18. Cambio de tarifa del catálogo no altera la línea con tarifa copiada', () => {
    // La tarifa vigente al momento del registro era 500,00 CUP
    const tarifaCopiada = resolverTarifaVigente({
      tarifaObraCentavos: null,
      tarifaVarianteCentavos: 50000,
      tarifaActividadCentavos: 0,
    });

    // Luego el catálogo sube a 750,00 CUP, pero el cálculo usa la tarifa copiada en la línea
    const res = calcularDetalleNomina({
      modoPago: 'destajo',
      diasEfectivosMilesimas: 0,
      salarioDiarioCentavos: 0,
      produccion: [
        {
          fecha: '2026-11-26',
          cantidadMilesimas: 20000, // 20,000 m²
          tarifaCentavos: tarifaCopiada,
        },
      ],
      bonosCentavos: 0,
      descuentosCentavos: 0,
      adelantosCentavos: 0,
      semanaInicio: SEMANA_INICIO,
      semanaFin: SEMANA_FIN,
    });

    expect(res.importeDestajoCentavos).toBe(1000000); // 10.000,00 CUP
  });

  it('19. Trabajador en modo jornal con producción: no incluye destajo y emite advertencia', () => {
    const res = calcularDetalleNomina({
      modoPago: 'jornal',
      diasEfectivosMilesimas: 5000,
      salarioDiarioCentavos: 80000,
      produccion: [
        {
          fecha: '2026-11-25',
          cantidadMilesimas: 50000,
          tarifaCentavos: 4000,
        },
      ],
      bonosCentavos: 0,
      descuentosCentavos: 0,
      adelantosCentavos: 0,
      semanaInicio: SEMANA_INICIO,
      semanaFin: SEMANA_FIN,
    });

    expect(res.importeJornalCentavos).toBe(400000);
    expect(res.importeDestajoCentavos).toBe(0);
    expect(res.totalCentavos).toBe(400000);
    expect(res.advertencias.length).toBe(1);
    expect(res.advertencias[0]).toMatch(/cobra por día/i);
  });

  it('Validaciones adicionales: carnet duplicado y precedencia de tarifas por obra', () => {
    expect(() =>
      validarCarnetUnico('88010112345', [{ id: 1, carnet: '88010112345' }]),
    ).toThrow(NominaDomainError);

    expect(
      resolverTarifaVigente({
        tarifaObraCentavos: 65000,
        tarifaVarianteCentavos: 50000,
        tarifaActividadCentavos: 40000,
      }),
    ).toBe(65000);
  });
});
