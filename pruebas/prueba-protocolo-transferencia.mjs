// Unidad V (Rafael Estevez): prueba del formato de envío y recepción de datos por Bluetooth.
// Comprueba que un mensaje dividido en fragmentos de 20 bytes se vuelve a unir igual,
// incluso con tildes, varios mensajes seguidos y datos dañados.
//
// Ejecutar: npm run test:transferencia
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const {
  crearMensaje,
  codificarMensaje,
  dividirEnFragmentos,
  ReensambladorMensajes,
  describirContenido,
  TAMANO_FRAGMENTO,
} = await import('../src/app/utils/protocolo-transferencia.ts');

const lineas = [];
let fallos = 0;
let total = 0;
const verificar = (condicion, descripcion) => {
  total++;
  if (!condicion) fallos++;
  const linea = `${condicion ? '✔' : '✘'} ${descripcion}`;
  lineas.push(linea);
  console.log(linea);
};

// 1. Un resumen con tildes y "ñ" se divide y se vuelve a unir sin cambios.
const resumen = crearMensaje('resumen', {
  negocio: 'R Y R Sánchez',
  clientesActivos: 5,
  prestamosActivos: 3,
  capitalPendiente: 45000,
});
const bytes = codificarMensaje(resumen);
const fragmentos = dividirEnFragmentos(bytes);
verificar(fragmentos.length === Math.ceil(bytes.length / TAMANO_FRAGMENTO), `El mensaje de ${bytes.length} bytes se divide en ${fragmentos.length} fragmentos`);
verificar(fragmentos.every(f => f.length <= TAMANO_FRAGMENTO), 'Ningún fragmento pasa de 20 bytes (límite de BLE)');

const receptor = new ReensambladorMensajes();
const recibidos = fragmentos.flatMap(f => receptor.agregar(f));
verificar(recibidos.length === 1 && recibidos[0].ok, 'Se recibe exactamente 1 mensaje válido');
verificar(JSON.stringify(recibidos[0].mensaje) === JSON.stringify(resumen), 'El mensaje recibido es idéntico al enviado (incluye "Sánchez")');
verificar(receptor.pendientes === 0, 'No quedan bytes pendientes después del mensaje');
verificar(describirContenido(recibidos[0].mensaje) === '5 clientes activos · 3 préstamos activos', 'El historial describe bien el resumen');

// 2. Antes del último fragmento no se entrega nada (el mensaje está incompleto).
const receptor2 = new ReensambladorMensajes();
const parciales = fragmentos.slice(0, -1).flatMap(f => receptor2.agregar(f));
verificar(parciales.length === 0 && receptor2.pendientes > 0, 'Un mensaje incompleto se queda esperando y no se procesa');
const finales = receptor2.agregar(fragmentos[fragmentos.length - 1]);
verificar(finales.length === 1 && finales[0].ok, 'Al llegar el último fragmento se completa el mensaje');

// 3. Dos mensajes seguidos, cortados en trozos de tamaño irregular.
const clientes = crearMensaje('clientes', [
  { codigo: 'CLI-001', nombre: 'Juan Pérez' },
  { codigo: 'CLI-002', nombre: 'María Rodríguez' },
]);
const juntos = new Uint8Array([...codificarMensaje(resumen), ...codificarMensaje(clientes)]);
const receptor3 = new ReensambladorMensajes();
const dos = dividirEnFragmentos(juntos, 7).flatMap(f => receptor3.agregar(f));
verificar(dos.length === 2 && dos.every(r => r.ok), 'Dos mensajes seguidos se separan correctamente');
verificar(dos[1].ok && describirContenido(dos[1].mensaje) === '2 registros', 'La lista de clientes llega con sus 2 registros');

// 4. Texto simple de otro dispositivo (por ejemplo, nRF Connect) se acepta como texto.
const receptor4 = new ReensambladorMensajes();
const texto = receptor4.agregar(new TextEncoder().encode('Hola desde el ESP32\n'));
verificar(texto.length === 1 && texto[0].ok && texto[0].mensaje.tipo === 'texto', 'Un texto simple se recibe como "Mensaje de texto"');

// 5. Un JSON con formato desconocido se reporta como error.
const receptor5 = new ReensambladorMensajes();
const malo = receptor5.agregar(new TextEncoder().encode('{"hola":1}\n'));
verificar(malo.length === 1 && !malo[0].ok, 'Un JSON con otro formato se marca como error');

// 6. Tamaño de fragmento inválido.
let lanzoError = false;
try {
  dividirEnFragmentos(bytes, 0);
} catch {
  lanzoError = true;
}
verificar(lanzoError, 'Un tamaño de fragmento de 0 se rechaza');

const resumenFinal = `Resultado: ${total - fallos} de ${total} verificaciones correctas`;
console.log('\n' + resumenFinal);
lineas.push('', resumenFinal);

const carpeta = path.dirname(fileURLToPath(import.meta.url));
fs.writeFileSync(path.join(carpeta, 'resultado-prueba-transferencia.log'), lineas.join('\n') + '\n');

process.exit(fallos === 0 ? 0 : 1);
