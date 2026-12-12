import { Component, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardContent,
  IonButton,
} from '@ionic/angular';

import { SensoresService } from '../../services/sensores.service';

@Component({
  selector: 'app-prueba-sensores',
  templateUrl: './prueba-sensores.page.html',
  styleUrls: ['./prueba-sensores.page.scss'],
  standalone: true,
  imports: [
    DecimalPipe,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonButton,
  ],
})
export class PruebaSensoresPage {
  readonly sensores = inject(SensoresService);

  async iniciar(): Promise<void> {
    await this.sensores.iniciar();
  }

  async detener(): Promise<void> {
    await this.sensores.detener();
  }

  async ionViewWillLeave(): Promise<void> {
    await this.sensores.detener();
  }
}