// Proyecto final - Aden Sánchez. Pruebas del DatosService real.
// Ejecutar con el compilador y los hooks existentes en pruebas/.
// No utiliza el servidor ni modifica los datos reales de la aplicación.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/',
});
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  localStorage: dom.window.localStorage,
});
Object.defineProperty(globalThis, 'location', {
  value: dom.window.location,
  configurable: true,
});
Object.defineProperty(globalThis, 'navigator', {
  value: dom.window.navigator,
  configurable: true,
});

await import('@angular/compiler');
const { signal } = await import('@angular/core');
const { TestBed } = await import('@angular/core/testing');
const {
  BrowserTestingModule,
  platformBrowserTesting,
} = await import('@angular/platform-browser/testing');
const { DatosService } = await import('./compilado/src/app/services/datos.service.js');
const { StorageService } = await import('./compilado/src/app/services/storage.service.js');
const { NetworkService } = await import('./compilado/src/app/services/network.service.js');

TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());

const disco = new Map();
const clonar = (datos) => JSON.parse(JSON.stringify(datos));
class AlmacenamientoFalso {
  async guardar(clave, datos) {
    disco.set(clave, clonar(datos));
  }
  async obtener(clave) {
    return disco.has(clave) ? clonar(disco.get(clave)) : null;
  }
  async eliminar(clave) {
    disco.delete(clave);
  }
}

const red = { conectado: signal(false), tipoConexion: signal('none') };
async function abrirApp() {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: StorageService, useClass: AlmacenamientoFalso },
      { provide: NetworkService, useValue: red },
    ],
  });
  const app = TestBed.inject(DatosService);
  await app.listo;
  TestBed.tick();
  return app;
}

let correctas = 0;
let total = 0;
async function prueba(descripcion, ejecutar) {
  total++;
  try {
    await ejecutar();
    correctas++;
    console.log('✔ ' + descripcion);
  } catch (error) {
    console.error('✘ ' + descripcion);
    console.error(error);
  }
}

const resumen = (capital, intereses, cuota) => ({
  capitalPendiente: capital,
  interesesPendientes: intereses,
  saldoPendiente: Math.round((capital + intereses) * 100) / 100,
  proximaCuota: cuota,
});

console.log('=== PRUEBAS AUTOMATIZADAS: PRESTAMOS Y PAGOS ===');
try {
  let app = await abrirApp();
  let prestamo;

  await prueba('Préstamo de RD$12,000 a 2 meses: modalidad mensual e intereses de RD$3,600', () => {
    prestamo = app.agregarPrestamo('Cliente de prueba', 12000, 2);
    assert.equal(prestamo.modalidad, 'mensual');
    assert.equal(prestamo.estado, 'Activo');
    assert.equal(prestamo.intereses, 3600);
    assert.equal(prestamo.cuotasPagadas, 0);
    assert.equal(prestamo.capital + prestamo.intereses, 15600);
  });

  await prueba('Primera cuota: RD$8,400 y saldo total de RD$15,600', () => {
    assert.deepEqual(app.resumenPrestamo(prestamo), resumen(12000, 3600, 8400));
  });

  await prueba('Primer pago: capital pendiente RD$6,000 e intereses pendientes RD$1,200', () => {
    app.registrarPago(prestamo.codigo);
    assert.equal(prestamo.cuotasPagadas, 1);
    assert.equal(prestamo.estado, 'Activo');
    assert.equal(app.resumenPrestamo(prestamo).capitalPendiente, 6000);
    assert.equal(app.resumenPrestamo(prestamo).interesesPendientes, 1200);
  });

  await prueba('Segunda cuota y saldo pendiente: RD$7,200', () => {
    assert.deepEqual(app.resumenPrestamo(prestamo), resumen(6000, 1200, 7200));
  });

  await prueba('Segundo pago: préstamo Pagado y saldo, capital e intereses en cero', () => {
    app.registrarPago(prestamo.codigo);
    assert.equal(prestamo.estado, 'Pagado');
    assert.equal(prestamo.cuotasPagadas, 2);
    assert.deepEqual(app.resumenPrestamo(prestamo), resumen(0, 0, 0));
  });

  await prueba('Se impide registrar cuotas adicionales en un préstamo saldado', () => {
    const cambios = app.cambiosPendientes();
    app.registrarPago(prestamo.codigo);
    assert.equal(prestamo.cuotasPagadas, 2);
    assert.equal(app.cambiosPendientes(), cambios);
    assert.deepEqual(app.resumenPrestamo(prestamo), resumen(0, 0, 0));
  });

  await prueba('Se rechaza un capital negativo', () => {
    assert.throws(() => app.agregarPrestamo('Prueba', -5000, 2));
  });

  await prueba('Se rechaza un capital no finito o cero', () => {
    for (const capital of [NaN, Infinity, 0]) {
      assert.throws(() => app.agregarPrestamo('Prueba', capital, 2));
    }
  });

  await prueba('Se rechazan las cuotas decimales', () => {
    assert.throws(() => app.agregarPrestamo('Prueba', 5000, 2.5));
  });

  await prueba('Se rechazan las cuotas fuera de 1 a 120', () => {
    for (const cuotas of [0, -1, 121]) {
      assert.throws(() => app.agregarPrestamo('Prueba', 5000, cuotas));
    }
  });

  await prueba('Se rechaza un nombre vacío y no se crean registros inválidos', () => {
    const cantidad = app.prestamos.length;
    assert.throws(() => app.agregarPrestamo('   ', 5000, 2));
    assert.equal(app.prestamos.length, cantidad);
  });

  await prueba('Compatibilidad con préstamo anterior: interés fijo conservado', () => {
    const anterior = app.prestamos.find(p => p.codigo === 'PRE-001');
    assert.ok(anterior);
    assert.equal(anterior.modalidad, undefined);
    assert.equal(anterior.intereses, 2000);
    assert.deepEqual(app.resumenPrestamo(anterior), resumen(6666.67, 1333.33, 1000));
  });

  await prueba('Tres cuotas de RD$12,000: interés total RD$4,800', () => {
    const p = app.agregarPrestamo('Prueba tres meses', 12000, 3);
    assert.equal(p.intereses, 4800);
    assert.deepEqual(app.resumenPrestamo(p), resumen(12000, 4800, 6400));
    app.registrarPago(p.codigo);
    assert.deepEqual(app.resumenPrestamo(p), resumen(8000, 2400, 5600));
    app.registrarPago(p.codigo);
    assert.deepEqual(app.resumenPrestamo(p), resumen(4000, 800, 4800));
    app.registrarPago(p.codigo);
    assert.deepEqual(app.resumenPrestamo(p), resumen(0, 0, 0));
  });

  await prueba('Redondeo: RD$100 a 3 cuotas sin perder ni agregar centavos', () => {
    const p = app.agregarPrestamo('Prueba centavos', 100, 3);
    assert.equal(p.intereses, 40);
    const cuotas = [];
    for (let i = 0; i < 3; i++) {
      cuotas.push(Math.round(app.resumenPrestamo(p).proximaCuota * 100));
      app.registrarPago(p.codigo);
    }
    assert.deepEqual(cuotas, [5334, 4666, 4000]);
    assert.equal(cuotas.reduce((a, b) => a + b, 0), 14000);
    assert.deepEqual(app.resumenPrestamo(p), resumen(0, 0, 0));
  });

  await prueba('El estado del préstamo y su modalidad sobreviven al reinicio simulado sin conexión', async () => {
    const codigo = prestamo.codigo;
    const cambios = app.cambiosPendientes();
    const limite = Date.now() + 3000;
    while (disco.get('ryr_datos_locales')?.cambiosPendientes !== cambios) {
      if (Date.now() > limite) throw new Error('No se completó el guardado simulado.');
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    app = await abrirApp();
    const recuperado = app.prestamos.find(p => p.codigo === codigo);
    assert.ok(recuperado);
    assert.equal(recuperado.modalidad, 'mensual');
    assert.equal(recuperado.estado, 'Pagado');
    assert.equal(recuperado.cuotasPagadas, 2);
    assert.deepEqual(app.resumenPrestamo(recuperado), resumen(0, 0, 0));
  });
} catch (error) {
  console.error('ERROR INESPERADO:', error);
  total++;
} finally {
  TestBed.resetTestingModule();
  dom.window.close();
}
console.log(`Resultado: ${correctas} de ${total} verificaciones correctas`);
process.exit(correctas === total && total === 15 ? 0 : 1);
