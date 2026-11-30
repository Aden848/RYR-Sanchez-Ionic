const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = 3002;
const archivo = path.join(__dirname, 'datos-sincronizados.json');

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

servidor.listen(PORT, '127.0.0.1', () => {
  console.log('Servidor R Y R Sanchez AP4');
  console.log('http://127.0.0.1:' + PORT);
  console.log('Esperando sincronizaciones...');
});