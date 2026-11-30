const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// AP4 (Rafael): PORT y ARCHIVO_DATOS se pueden cambiar (los usa la prueba automática).
const PORT = Number(process.env.PORT) || 3002;
const archivo = process.env.ARCHIVO_DATOS || path.join(__dirname, 'datos-sincronizados.json');

const servidor = http.createServer(async (req, res) => {

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'GET' && req.url === '/estado') {
    return res.end(JSON.stringify({
      activo: true,
      servidor: 'R Y R Sanchez AP4'
    }));
  }

  if (req.method === 'POST' && req.url === '/sincronizar') {
    try {
      let cuerpo = '';

      for await (const fragmento of req) {
        cuerpo += fragmento;

        if (Buffer.byteLength(cuerpo) > 1000000) {
          res.writeHead(413);
          return res.end(JSON.stringify({
            error: 'Datos demasiado grandes'
          }));
        }
      }

      const datos = JSON.parse(cuerpo);

      if (!Array.isArray(datos.clientes) ||
          !Array.isArray(datos.prestamos)) {
        res.writeHead(400);
        return res.end(JSON.stringify({
          error: 'Datos invalidos'
        }));
      }

      const registro = {
        fecha: new Date().toISOString(),
        clientes: datos.clientes,
        prestamos: datos.prestamos
      };

      fs.writeFileSync(
        archivo + '.tmp',
        JSON.stringify(registro, null, 2),
        'utf8'
      );

      fs.renameSync(archivo + '.tmp', archivo);

      console.log('Sincronizacion exitosa');
      console.log('Clientes:', datos.clientes.length);
      console.log('Prestamos:', datos.prestamos.length);

      return res.end(JSON.stringify({
        sincronizado: true,
        fecha: registro.fecha
      }));

    } catch (error) {
      console.error(error);
      res.writeHead(500);
      return res.end(JSON.stringify({
        error: 'Error de sincronizacion'
      }));
    }
  }

  res.writeHead(404);
  res.end(JSON.stringify({
    error: 'Ruta no encontrada'
  }));
});

// AP4 (Rafael): por defecto escucha en toda la red local (0.0.0.0) para que
// también puedan sincronizar el celular por WiFi y el emulador de Android (10.0.2.2).
// Para limitarlo a la PC: HOST=127.0.0.1 node servidor-ap4/server.cjs
const HOST = process.env.HOST || '0.0.0.0';

servidor.listen(PORT, HOST, () => {
  console.log('Servidor R Y R Sanchez AP4');
  console.log('En esta PC:      http://127.0.0.1:' + PORT);
  if (HOST === '0.0.0.0') {
    for (const lista of Object.values(require('node:os').networkInterfaces())) {
      for (const red of lista || []) {
        if (red.family === 'IPv4' && !red.internal) {
          console.log('En la red local: http://' + red.address + ':' + PORT);
        }
      }
    }
  }
  console.log('Esperando sincronizaciones...');
});