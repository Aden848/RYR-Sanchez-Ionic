import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PruebaSensoresPage } from './prueba-sensores.page';

describe('PruebaSensoresPage', () => {
  let component: PruebaSensoresPage;
  let fixture: ComponentFixture<PruebaSensoresPage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(PruebaSensoresPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
