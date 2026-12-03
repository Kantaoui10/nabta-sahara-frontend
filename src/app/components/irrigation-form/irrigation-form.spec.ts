
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { IrrigationForm } from './irrigation-form';

describe('IrrigationForm', () => {
  let component: IrrigationForm;
  let fixture: ComponentFixture<IrrigationForm>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IrrigationForm],
      providers: [
        provideTranslateService(),
        provideHttpClient(),
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(IrrigationForm);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
