// Prueba de sincronización automática (AP4 - Rafael Estevez)
// Usa el DatosService REAL de la app (compilado) y el servidor REAL de Aden (servidor-ap4/server.cjs).
// Solo se simulan: el estado de la red (en línea / sin conexión) y el almacenamiento del teléfono.
import { JSDOM } from 'jsdom';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage });
Object.defineProperty(globalThis, 'location', { value: dom.window.location, configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });

await import('@angular/compiler');
const { signal } = await import('@angular/core');
const { TestBed } = await import('@angular/core/testing');
const { BrowserTestingModule, platformBrowserTesting } = await import('@angular/platform-browser/testing');
const { DatosService } = await import('./compilado/src/app/services/datos.service.js');
const { StorageService } = await import('./compilado/src/app/services/storage.service.js');
const { NetworkService } = await import('./compilado/src/app/services/network.service.js');

TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// La prueba usa su propio puerto y archivo para no tocar el servidor normal (puerto 3002).
const PUERTO = 3099;
const ARCHIVO_SERVIDOR = path.join(RAIZ, 'pruebas-ap4', 'compilado', 'datos-prueba.json');
localStorage.setItem('ryr_servidor', `http://127.0.0.1:${PUERTO}`);
const inicio = Date.now();
const lineas = [];
const log = (msg) => {
  const t = ((Date.now() - inicio) / 1000).toFixed(1).padStart(5);
  const linea = `[${t} s] ${msg}`;
  lineas.push(linea);
  console.log(linea);
};
let fallos = 0;
const verificar = (condicion, descripcion) => {
  if (!condicion) fallos++;
  log(`${condicion ? '  ✔ OK   ' : '  ✘ FALLA'} ${descripcion}`);
};
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
async function esperarHasta(fn, ms = 15000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    TestBed.tick();
    if (fn()) return true;
    await esperar(100);
  }
  return false;
}

// ---- servidor real ----
let servidor = null;
async function iniciarServidor() {
  servidor = spawn(process.execPath, [path.join(RAIZ, 'servidor-ap4', 'server.cjs')], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(PUERTO), ARCHIVO_DATOS: ARCHIVO_SERVIDOR },
  });
  servidor.stdout.on('data', (d) => {
    for (const l of d.toString().split('\n').filter(Boolean)) {
      if (/Sincronizacion|Clientes|Prestamos/.test(l)) log(`      servidor> ${l}`);
    }
  });
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PUERTO}/estado`);
      if (r.ok) return;
    } catch {}
    await esperar(100);
  }
  throw new Error('El servidor no arrancó');
}
async function detenerServidor() {
  if (!servidor) return;
  const s = servidor;
  servidor = null;
  await new Promise((r) => {
    s.once('exit', r);
    s.kill();
  });
}
const datosServidor = () => (fs.existsSync(ARCHIVO_SERVIDOR) ? JSON.parse(fs.readFileSync(ARCHIVO_SERVIDOR, 'utf8')) : null);

// ---- teléfono simulado: red y almacenamiento ----
const discoDelTelefono = new Map();
class AlmacenamientoFalso {
  async guardar(clave, datos) {
    discoDelTelefono.set(clave, JSON.parse(JSON.stringify(datos)));
  }
  async obtener(clave) {
    return discoDelTelefono.has(clave) ? JSON.parse(JSON.stringify(discoDelTelefono.get(clave))) : null;
  }
  async eliminar(clave) {
    discoDelTelefono.delete(clave);
  }
}
const red = { conectado: signal(null), tipoConexion: signal('unknown') };

function abrirApp() {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: StorageService, useClass: AlmacenamientoFalso },
      { provide: NetworkService, useValue: red },
    ],
  });
  return TestBed.inject(DatosService);
}
const resumen = (d) =>
  `estado=${d.estadoSincronizacion()} · pendientes=${d.cambiosPendientes()} · intentosFallidos=${d.intentosFallidos()} · última=${
    d.ultimaSincronizacion() ? d.ultimaSincronizacion().toLocaleTimeString('es-DO') : '—'
  }`;

// =====================================================================
try {
  if (fs.existsSync(ARCHIVO_SERVIDOR)) fs.unlinkSync(ARCHIVO_SERVIDOR);
  await iniciarServidor();
  log(`Servidor de sincronización iniciado (servidor-ap4/server.cjs, puerto ${PUERTO})`);

  log('');
  log('PRUEBA 1 · Registrar datos SIN conexión');
  red.conectado.set(false);
  let app = abrirApp();
  await app.listo;
  TestBed.tick();
  app.agregarCliente('Pedro Gómez', '809-555-0201');
  app.agregarCliente('Laura Peña', '829-555-0202');
  app.registrarPago('PRE-001');
  await esperar(2000);
  TestBed.tick();
  log(`  App: ${resumen(app)}`);
  verificar(app.cambiosPendientes() === 3, 'Los 3 cambios quedan pendientes en el teléfono');
  verificar(app.estadoSincronizacion() === 'pendiente', 'Estado "pendiente" (no intenta enviar sin conexión)');
  verificar(datosServidor() === null, 'El servidor todavía no recibió nada');
  verificar(discoDelTelefono.get('ryr_datos_locales')?.clientes.length === 8, 'Los 8 clientes están guardados en el almacenamiento local');

  log('');
  log('PRUEBA 2 · Cerrar y volver a abrir la app sin conexión');
  app = abrirApp();
  await app.listo;
  TestBed.tick();
  log(`  App: ${resumen(app)}`);
  verificar(app.clientes.length === 8, 'Se recuperan los 8 clientes después de reiniciar');
  verificar(app.cambiosPendientes() === 3, 'Se recuerdan los 3 cambios pendientes después de reiniciar');

  log('');
  log('PRUEBA 3 · Recuperar la conexión → sincronización automática');
  red.conectado.set(true);
  log('  (la red cambia a "En línea"; nadie toca ningún botón)');
  const ok3 = await esperarHasta(() => app.estadoSincronizacion() === 'al-dia' && app.ultimaSincronizacion() !== null);
  log(`  App: ${resumen(app)}`);
  verificar(ok3, 'La app sincroniza sola al volver la conexión');
  const s3 = datosServidor();
  verificar(s3?.clientes.length === 8, `El servidor recibió los 8 clientes (recibió ${s3?.clientes.length})`);
  verificar(s3?.prestamos.find((p) => p.codigo === 'PRE-001')?.cuotasPagadas === 5, 'El servidor recibió el pago registrado sin conexión (PRE-001: 5 cuotas)');
  verificar(discoDelTelefono.get('ryr_datos_locales')?.pendientes === false, 'El teléfono marca los datos como sincronizados');
  verificar(!!discoDelTelefono.get('ryr_datos_locales')?.ultimaSincronizacion, 'La hora de la última sincronización queda guardada');

  log('');
  log('PRUEBA 4 · Cambio hecho EN LÍNEA → se envía solo en ~1,5 s');
  const antes4 = app.ultimaSincronizacion().getTime();
  app.agregarCliente('Marta Díaz', '849-555-0203');
  TestBed.tick();
  log(`  App justo después del cambio: ${resumen(app)}`);
  const ok4 = await esperarHasta(() => app.estadoSincronizacion() === 'al-dia' && app.ultimaSincronizacion().getTime() > antes4, 8000);
  log(`  App: ${resumen(app)}`);
  verificar(ok4, 'El cambio se sincronizó automáticamente');
  verificar(datosServidor()?.clientes.length === 9, `El servidor tiene 9 clientes (tiene ${datosServidor()?.clientes.length})`);

  log('');
  log('PRUEBA 5 · El servidor se cae → reintentos automáticos');
  await detenerServidor();
  log('  (servidor detenido)');
  app.agregarCliente('Jorge Ruiz', '809-555-0204');
  const ok5a = await esperarHasta(() => app.estadoSincronizacion() === 'error', 8000);
  log(`  App: ${resumen(app)}`);
  verificar(ok5a, 'La app detecta que el servidor no responde (estado "error")');
  const espera = app.proximoReintento() ? Math.round((app.proximoReintento().getTime() - Date.now()) / 1000) : null;
  verificar(espera !== null && espera <= 5, `Hay un reintento automático programado (en ~${espera} s)`);
  const ok5b = await esperarHasta(() => app.intentosFallidos() >= 2, 9000);
  log(`  App: ${resumen(app)}`);
  verificar(ok5b, 'Se hizo el 2.º intento solo; el siguiente espera más (10 s)');
  log('  (se vuelve a encender el servidor)');
  await iniciarServidor();
  const ok5c = await esperarHasta(() => app.estadoSincronizacion() === 'al-dia', 15000);
  log(`  App: ${resumen(app)}`);
  verificar(ok5c, 'Al volver el servidor, el reintento automático sincroniza los datos');
  verificar(datosServidor()?.clientes.length === 10, `El servidor tiene los 10 clientes (tiene ${datosServidor()?.clientes.length})`);
  verificar(app.intentosFallidos() === 0, 'El contador de intentos fallidos vuelve a 0');

  log('');
  log('PRUEBA 6 · Se pierde la conexión con un reintento pendiente');
  await detenerServidor();
  app.agregarCliente('Sofía Mena', '829-555-0205');
  await esperarHasta(() => app.estadoSincronizacion() === 'error', 8000);
  red.conectado.set(false);
  TestBed.tick();
  await esperar(200);
  log(`  App: ${resumen(app)} · próximoReintento=${app.proximoReintento() ? 'sí' : 'no'}`);
  verificar(app.proximoReintento() === null, 'Sin conexión se cancela el reintento (espera a que vuelva la red)');
  verificar(app.cambiosPendientes() === 1, 'El cambio sigue guardado como pendiente');
  await iniciarServidor();
  red.conectado.set(true);
  const ok6 = await esperarHasta(() => app.estadoSincronizacion() === 'al-dia', 8000);
  log(`  App: ${resumen(app)}`);
  verificar(ok6 && datosServidor()?.clientes.length === 11, 'Al reconectar se envía el pendiente (11 clientes en el servidor)');
} catch (e) {
  fallos++;
  log('ERROR INESPERADO: ' + (e && e.stack ? e.stack : e));
} finally {
  await detenerServidor();
  log('');
  log(fallos === 0 ? 'RESULTADO: TODAS LAS PRUEBAS PASARON ✔' : `RESULTADO: ${fallos} verificación(es) fallaron ✘`);
  fs.writeFileSync(path.join(RAIZ, 'pruebas-ap4', 'resultado-prueba.log'), lineas.join('\n') + '\n');
  process.exit(fallos === 0 ? 0 : 1);
}
