// Unidad VI (Rafael Estevez): prueba de la fórmula de Haversine y del geofencing.
// Ejecutar: npm run test:geocercas
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const {
  distanciaHaversine,
  evaluarGeocercas,
  calcularEstado,
  esCoordenadaValida,
  formatearDistancia,
  MARGEN_SALIDA_METROS,
} = await import('../src/app/utils/geocercas.ts');

const lineas = [];
let total = 0;
let fallos = 0;
const verificar = (condicion, descripcion) => {
  total++;
  if (!condicion) fallos++;
  const linea = `${condicion ? '✔' : '✘'} ${descripcion}`;
  lineas.push(linea);
  console.log(linea);
};
const cerca = (a, b, tolerancia) => Math.abs(a - b) <= tolerancia;

// ---------------------------------------------------------------- Haversine
const santoDomingo = { latitud: 18.4861, longitud: -69.9312 };

verificar(distanciaHaversine(santoDomingo, santoDomingo) === 0, 'La distancia de un punto a sí mismo es 0 m');

const unGrado = distanciaHaversine({ latitud: 0, longitud: 0 }, { latitud: 1, longitud: 0 });
verificar(cerca(unGrado, 111195, 1), `1 grado de latitud mide ~111,2 km (${Math.round(unGrado)} m)`);

const paris = { latitud: 48.8566, longitud: 2.3522 };
const londres = { latitud: 51.5074, longitud: -0.1278 };
const parisLondres = distanciaHaversine(paris, londres);
verificar(cerca(parisLondres, 343_560, 500), `París → Londres ≈ 343,6 km (${(parisLondres / 1000).toFixed(1)} km)`);

verificar(
  cerca(distanciaHaversine(paris, londres), distanciaHaversine(londres, paris), 1e-6),
  'La distancia es la misma en los dos sentidos',
);

const cienMetrosNorte = { latitud: santoDomingo.latitud + 100 / 111195, longitud: santoDomingo.longitud };
const d100 = distanciaHaversine(santoDomingo, cienMetrosNorte);
verificar(cerca(d100, 100, 0.5), `Un punto 100 m al norte da ${d100.toFixed(1)} m`);

// ---------------------------------------------------------------- estados
verificar(calcularEstado(80, 100) === 'dentro', 'A 80 m de una zona de 100 m se está dentro');
verificar(calcularEstado(120, 100) === 'fuera', 'A 120 m de una zona de 100 m se está fuera');
verificar(
  calcularEstado(100 + MARGEN_SALIDA_METROS - 1, 100, 'dentro') === 'dentro',
  `Si ya se estaba dentro, se sigue dentro hasta pasar el margen de ${MARGEN_SALIDA_METROS} m`,
);
verificar(calcularEstado(100 + MARGEN_SALIDA_METROS + 1, 100, 'dentro') === 'fuera', 'Al pasar el margen se sale de la zona');

// ---------------------------------------------------------------- geofencing
const zona = { id: 'z1', nombre: 'Casa de Juan Pérez', radio: 100, creada: '', ...santoDomingo };
const lejos = { latitud: santoDomingo.latitud + 500 / 111195, longitud: santoDomingo.longitud };
const dentro = { latitud: santoDomingo.latitud + 30 / 111195, longitud: santoDomingo.longitud };

let r = evaluarGeocercas([zona], lejos, {});
verificar(r.estados.z1 === 'fuera' && r.eventos.length === 0, 'Al abrir la app lejos de la zona no se genera una salida falsa');

r = evaluarGeocercas([zona], dentro, r.estados);
verificar(r.eventos.length === 1 && r.eventos[0].tipo === 'entrada', 'Al acercarse a 30 m se genera un evento de ENTRADA');

r = evaluarGeocercas([zona], dentro, r.estados);
verificar(r.eventos.length === 0, 'Quedarse dentro no repite el evento');

r = evaluarGeocercas([zona], lejos, r.estados);
verificar(r.eventos.length === 1 && r.eventos[0].tipo === 'salida', 'Al alejarse a 500 m se genera un evento de SALIDA');

const r0 = evaluarGeocercas([zona], dentro, {});
verificar(r0.eventos.length === 1 && r0.eventos[0].tipo === 'entrada', 'Si se abre la app ya dentro, se avisa la entrada');

const zona2 = { id: 'z2', nombre: 'Oficina', radio: 50, creada: '', latitud: lejos.latitud, longitud: lejos.longitud };
const varias = evaluarGeocercas([zona, zona2], lejos, { z1: 'dentro', z2: 'fuera' });
verificar(
  varias.eventos.length === 2 && varias.estados.z1 === 'fuera' && varias.estados.z2 === 'dentro',
  'Con dos zonas, se sale de una y se entra en la otra a la vez',
);

// ---------------------------------------------------------------- ayudas
verificar(esCoordenadaValida(santoDomingo) && !esCoordenadaValida({ latitud: 95, longitud: 0 }), 'Se rechazan latitudes imposibles (95°)');
verificar(formatearDistancia(85.4) === '85 m' && formatearDistancia(2430) === '2,4 km', 'Las distancias se muestran como "85 m" y "2,4 km"');

const resumen = `Resultado: ${total - fallos} de ${total} verificaciones correctas`;
console.log('\n' + resumen);
lineas.push('', resumen);
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'resultado-prueba-geocercas.log'), lineas.join('\n') + '\n');
process.exit(fallos === 0 ? 0 : 1);
