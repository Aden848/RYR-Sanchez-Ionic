import { Injectable, signal } from '@angular/core';
import { Network } from '@capacitor/network';
import type { ConnectionStatus } from '@capacitor/network';

@Injectable({ providedIn: 'root' })
export class NetworkService {

  readonly conectado = signal<boolean | null>(null);
  readonly tipoConexion = signal<string>('unknown');

  constructor() {
    void this.inicializar();
  }

  private async inicializar(): Promise<void> {
    try {
      let huboCambio = false;

      await Network.addListener('networkStatusChange', estado => {
        huboCambio = true;
        this.actualizarEstado(estado);
      });

      const estado = await Network.getStatus();

      if (!huboCambio) {
        this.actualizarEstado(estado);
      }
    } catch (error) {
      console.error('Error al detectar la red:', error);
    }
  }

  private actualizarEstado(estado: ConnectionStatus): void {
    this.conectado.set(estado.connected);
    this.tipoConexion.set(estado.connectionType);

    console.log(
      estado.connected ? 'En línea' : 'Sin conexión',
      estado.connectionType
    );
  }
}