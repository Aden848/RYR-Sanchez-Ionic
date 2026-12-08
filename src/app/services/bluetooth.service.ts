
import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { BleClient } from '@capacitor-community/bluetooth-le';
import { SERVICIO_UART } from '../utils/protocolo-transferencia';

export interface DispositivoBluetooth {
  id: string;
  nombre: string;
  rssi?: number;
}

@Injectable({
  providedIn: 'root'
})
export class BluetoothService {

  readonly dispositivos = signal<DispositivoBluetooth[]>([]);
  readonly escaneando = signal(false);
  readonly conectado = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  private inicializado = false;

  async inicializar(): Promise<void> {
    if (!this.inicializado) {
      await BleClient.initialize();
      this.inicializado = true;
    }
  }

  async escanear(): Promise<void> {
    if (this.escaneando()) return;

    this.error.set(null);
    this.dispositivos.set([]);
    this.escaneando.set(true);

    let escaneoActivo = false;

    try {
      await this.inicializar();

      if (!Capacitor.isNativePlatform()) {

        // Windows y navegadores compatibles.
        // Rafael: en web hay que pedir permiso para el servicio de transferencia (UART BLE).
        const dispositivo = await BleClient.requestDevice({
          optionalServices: [SERVICIO_UART]
        });

        this.dispositivos.set([
          {
            id: dispositivo.deviceId,
            nombre: dispositivo.name
              || 'Dispositivo desconocido'
          }
        ]);

      } else {

        // Escaneo nativo en Android e iOS.
        await BleClient.requestLEScan({}, resultado => {

          const dispositivo: DispositivoBluetooth = {
            id: resultado.device.deviceId,
            nombre: resultado.device.name
              || resultado.localName
              || 'Dispositivo desconocido',
            rssi: resultado.rssi
          };

          this.dispositivos.update(lista => [
            ...lista.filter(d => d.id !== dispositivo.id),
            dispositivo
          ]);
        });

        escaneoActivo = true;

        await new Promise(resolve =>
          setTimeout(resolve, 5000)
        );
      }

    } catch (error) {
      this.error.set(String(error));

    } finally {

      if (escaneoActivo) {
        try {
          await BleClient.stopLEScan();
        } catch (error) {
          this.error.set(String(error));
        }
      }

      this.escaneando.set(false);
    }
  }

  async conectar(id: string): Promise<void> {
    this.error.set(null);

    try {
      await this.inicializar();

      if (this.conectado() === id) return;

      if (this.conectado()) {
        await BleClient.disconnect(this.conectado()!);
        this.conectado.set(null);
      }

      await BleClient.connect(id, () => {
        if (this.conectado() === id) {
          this.conectado.set(null);
        }
      });

      this.conectado.set(id);

    } catch (error) {
      this.error.set(String(error));
    }
  }

  async desconectar(): Promise<void> {
    const id = this.conectado();

    if (!id) return;

    this.error.set(null);

    try {
      await BleClient.disconnect(id);
      this.conectado.set(null);

    } catch (error) {
      this.error.set(String(error));
    }
  }
}
