
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { PlotsList } from './plots-list';

describe('PlotsList', () => {
  let component: PlotsList;
  let fixture: ComponentFixture<PlotsList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlotsList],
      providers: [
        provideTranslateService(),
        provideHttpClient(),
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PlotsList);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
