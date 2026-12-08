// Unidad V (Rafael Estevez): pantalla de conectividad.
// Buscar y conectar dispositivos (servicio de Aden), enviar y recibir datos e historial.
import { Component, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  AlertButton,
  IonAlert,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonMenuButton,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToast,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  arrowDownCircleOutline,
  arrowUpCircleOutline,
  bluetoothOutline,
  closeCircleOutline,
  flaskOutline,
  linkOutline,
  radioOutline,
  searchOutline,
  sendOutline,
  timeOutline,
  trashOutline,
  unlinkOutline,
} from 'ionicons/icons';

import { BluetoothService } from '../../services/bluetooth.service';
import { DISPOSITIVO_PRUEBA, ResultadoOperacion, TransferenciaService } from '../../services/transferencia.service';
import { NOMBRE_CONTENIDO, TipoContenido } from '../../utils/protocolo-transferencia';

interface Aviso {
  abierto: boolean;
  mensaje: string;
  color: 'success' | 'danger' | 'medium';
  icono: string;
}

@Component({
  selector: 'app-conectividad',
  templateUrl: './conectividad.page.html',
  styleUrls: ['./conectividad.page.scss'],
  standalone: true,
  imports: [
    DatePipe,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonTitle,
    IonContent,
    IonCard,
    IonCardContent,
    IonButton,
    IonIcon,
    IonSpinner,
    IonList,
    IonItem,
    IonLabel,
    IonBadge,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonToast,
    IonAlert,
  ],
})
export class ConectividadPage {
  readonly bluetooth = inject(BluetoothService);
  readonly transferencia = inject(TransferenciaService);

  readonly opcionesContenido = (Object.keys(NOMBRE_CONTENIDO) as TipoContenido[]).map(tipo => ({
    tipo,
    nombre: NOMBRE_CONTENIDO[tipo],
  }));
  readonly dispositivoPrueba = DISPOSITIVO_PRUEBA;

  readonly tipoSeleccionado = signal<TipoContenido>('resumen');
  readonly textoLibre = signal('');

  readonly conectando = signal<string | null>(null);
  readonly aviso = signal<Aviso>({ abierto: false, mensaje: '', color: 'medium', icono: 'bluetooth-outline' });
  readonly alertaBorrarAbierta = signal(false);

  readonly botonesBorrar: AlertButton[] = [
    { text: 'Cancelar', role: 'cancel' },
    {
      text: 'Borrar',
      role: 'destructive',
      handler: () => {
        void this.borrarHistorial();
      },
    },
  ];

  constructor() {
    addIcons({
      alertCircleOutline,
      arrowDownCircleOutline,
      arrowUpCircleOutline,
      bluetoothOutline,
      closeCircleOutline,
      flaskOutline,
      linkOutline,
      radioOutline,
      searchOutline,
      sendOutline,
      timeOutline,
      trashOutline,
      unlinkOutline,
    });

    // Avisos de datos recibidos (llegan en cualquier momento mientras se escucha).
    let ultimoAviso = 0;
    effect(() => {
      const aviso = this.transferencia.aviso();
      if (aviso && aviso.id !== ultimoAviso) {
        ultimoAviso = aviso.id;
        this.mostrar({ ok: aviso.ok, mensaje: aviso.mensaje });
      }
    });

    // Errores del servicio Bluetooth (escaneo, conexión, desconexión).
    effect(() => {
      const error = this.bluetooth.error();
      if (error) {
        this.mostrar({ ok: false, mensaje: `Bluetooth: ${this.textoErrorBluetooth(error)}` });
      }
    });
  }

  // ------------------------------------------------------------ dispositivos

  get nombreConectado(): string {
    const id = this.bluetooth.conectado();
    if (!id) return '';
    return this.bluetooth.dispositivos().find(d => d.id === id)?.nombre ?? 'Dispositivo Bluetooth';
  }

  async buscar(): Promise<void> {
    await this.bluetooth.escanear();

    if (!this.bluetooth.error()) {
      const total = this.bluetooth.dispositivos().length;
      this.mostrar(
        total > 0
          ? { ok: true, mensaje: `Se encontraron ${total} dispositivo${total === 1 ? '' : 's'}` }
          : { ok: false, mensaje: 'No se encontraron dispositivos. Revisa que el Bluetooth esté encendido.' },
      );
    }
  }

  async conectar(id: string, nombre: string): Promise<void> {
    this.conectando.set(id);
    try {
      await this.bluetooth.conectar(id);
    } finally {
      this.conectando.set(null);
    }

    if (this.bluetooth.conectado() === id) {
      this.mostrar({ ok: true, mensaje: `Conectado a ${nombre}` });
    }
  }

  async desconectar(): Promise<void> {
    if (this.transferencia.escuchando()) {
      await this.transferencia.detenerRecepcion();
    }
    const nombre = this.nombreConectado;
    await this.bluetooth.desconectar();

    if (!this.bluetooth.conectado()) {
      this.mostrar({ ok: true, mensaje: `Se desconectó ${nombre}` });
    }
  }

  // ----------------------------------------------------------- transferencia

  async enviar(): Promise<void> {
    this.mostrar(await this.transferencia.enviar(this.tipoSeleccionado(), this.textoLibre()));
  }

  async alternarRecepcion(): Promise<void> {
    const resultado = this.transferencia.escuchando()
      ? await this.transferencia.detenerRecepcion()
      : await this.transferencia.iniciarRecepcion();
    this.mostrar(resultado);
  }

  async probar(): Promise<void> {
    this.mostrar(await this.transferencia.probarSinDispositivo(this.tipoSeleccionado(), this.textoLibre()));
  }

  async borrarHistorial(): Promise<void> {
    try {
      await this.transferencia.borrarHistorial();
      this.mostrar({ ok: true, mensaje: 'Historial borrado' });
    } catch {
      this.mostrar({ ok: false, mensaje: 'No se pudo borrar el historial' });
    }
  }

  cambiarTipo(valor: unknown): void {
    if (typeof valor === 'string' && valor in NOMBRE_CONTENIDO) {
      this.tipoSeleccionado.set(valor as TipoContenido);
    }
  }

  cambiarTexto(valor: unknown): void {
    this.textoLibre.set(typeof valor === 'string' ? valor : '');
  }

  textoRecibido(): string {
    const recibido = this.transferencia.ultimoRecibido();
    if (!recibido) return '';
    return typeof recibido.datos === 'string' ? recibido.datos : JSON.stringify(recibido.datos, null, 2);
  }

  nombreContenido(tipo: TipoContenido): string {
    return NOMBRE_CONTENIDO[tipo];
  }

  // ------------------------------------------------------------------ avisos

  private mostrar(resultado: ResultadoOperacion): void {
    const aviso: Aviso = {
      abierto: false,
      mensaje: resultado.mensaje,
      color: resultado.ok ? 'success' : 'danger',
      icono: resultado.ok ? 'bluetooth-outline' : 'alert-circle-outline',
    };
    // Si ya hay un aviso abierto, se cierra y se abre de nuevo con el mensaje nuevo.
    this.aviso.set(aviso);
    setTimeout(() => this.aviso.update(a => ({ ...a, abierto: true })));
  }

  cerrarAviso(): void {
    this.aviso.update(a => ({ ...a, abierto: false }));
  }

  private textoErrorBluetooth(error: string): string {
    const t = error.toLowerCase();
    if (t.includes('user cancelled') || t.includes('canceled') || t.includes('cancelled')) {
      return 'no se eligió ningún dispositivo';
    }
    if (t.includes('not supported') || t.includes('unavailable') || t.includes('not available')) {
      return 'este equipo o navegador no tiene Bluetooth disponible';
    }
    if (t.includes('disabled') || t.includes('not enabled')) {
      return 'el Bluetooth está apagado';
    }
    if (t.includes('permission') || t.includes('denied')) {
      return 'falta el permiso de Bluetooth';
    }
    return error;
  }
}
