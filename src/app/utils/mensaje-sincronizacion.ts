import { ResultadoSincronizacion } from '../services/datos.service';

/** AP4 (Rafael): aviso que se muestra después de jalar para actualizar o tocar "Sincronizar ahora". */
export interface MensajeSincronizacion {
  abierto: boolean;
  texto: string;
  color: 'success' | 'warning' | 'danger';
  icono: string;
}

export const MENSAJE_CERRADO: MensajeSincronizacion = { abierto: false, texto: '', color: 'success', icono: '' };

export function mensajeSincronizacion(resultado: ResultadoSincronizacion): MensajeSincronizacion {
  switch (resultado) {
    case 'sincronizado':
      return {
        abierto: true,
        texto: 'Datos sincronizados con el servidor',
        color: 'success',
        icono: 'cloud-done-outline',
      };
    case 'sin-conexion':
      return {
        abierto: true,
        texto: 'Sin conexión: trabajando con los datos guardados en el teléfono',
        color: 'warning',
        icono: 'cloud-offline-outline',
      };
    default:
      return {
        abierto: true,
        texto: 'El servidor no respondió. La app reintentará automáticamente',
        color: 'danger',
        icono: 'alert-circle-outline',
      };
  }
}
