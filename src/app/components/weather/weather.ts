
import { CommonModule } from "@angular/common";
import {
  Component,
  OnDestroy,
  OnInit,
  inject,
  ChangeDetectorRef,
  NgZone,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { TranslatePipe } from "@ngx-translate/core";

import {
  Subject,
  EMPTY,
  switchMap,
  takeUntil,
  tap,
  catchError,
  finalize,
} from "rxjs";

import { Plot } from "../../models/plot.model";
import {
  WeatherAlertType,
  WeatherCity,
  WeatherData,
} from "../../models/weather.model";

import { PlotStore } from "../../services/plot-store";
import { WeatherService } from "../../services/weather";

@Component({
  selector: "app-weather",
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: "./weather.html",
  styleUrl: "./weather.css",
})
export class Weather implements OnInit, OnDestroy {

  private readonly plotStore = inject(PlotStore);
  private readonly weatherService = inject(WeatherService);

  private readonly cdr = inject(ChangeDetectorRef);
  private readonly ngZone = inject(NgZone);

  private readonly destroy$ = new Subject<void>();
  private readonly weatherRequest$ = new Subject<string>();

  // Cache previously loaded weather data.
  private readonly weatherCache = new Map<string, WeatherData>();

  cities: WeatherCity[] = [];
  plots: Plot[] = [];

  selectedCityId = "smara";
  selectedPlotId = "";

  weather: WeatherData | null = null;

  isLoading = false;
  weatherError = false;

  ngOnInit(): void {

    this.cities = this.weatherService.getCities();
    this.plots = this.plotStore.getPlots();

    this.weatherRequest$
      .pipe(
        switchMap((cityId) => {

          // Check cache first.
          const cachedWeather = this.weatherCache.get(cityId);

          if (cachedWeather) {
            this.ngZone.run(() => {
              this.weather = cachedWeather;
              this.isLoading = false;
              this.weatherError = false;

              this.cdr.detectChanges();
            });

            return EMPTY;
          }

          // Start loading the selected city.
          this.ngZone.run(() => {
            this.weather = null;
            this.isLoading = true;
            this.weatherError = false;

            this.cdr.detectChanges();
          });

          return this.weatherService.getWeather(cityId).pipe(

            // Receive and display weather data.
            tap((data) => {
              this.ngZone.run(() => {
                this.weatherCache.set(cityId, data);

                this.weather = data;
                this.weatherError = false;
                this.isLoading = false;

                this.cdr.detectChanges();
              });
            }),

            // Handle errors.
            catchError((error) => {
              this.ngZone.run(() => {
                console.error("Failed to load weather:", error);

                this.weather = null;
                this.weatherError = true;
                this.isLoading = false;

                this.cdr.detectChanges();
              });

              return EMPTY;
            }),

            // Finish loading after success, failure or cancellation.
            finalize(() => {
              this.ngZone.run(() => {
                this.isLoading = false;

                this.cdr.detectChanges();
              });
            })
          );
        }),

        takeUntil(this.destroy$)
      )
      .subscribe();

    // Load weather on first page entry.
    this.loadWeather();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.weatherRequest$.complete();
  }

  // Filter plots according to the selected city.
  get filteredPlots(): Plot[] {
    return this.plots.filter(
      (plot) =>
        this.weatherService.findCityByRegion(plot.region) ===
        this.selectedCityId
    );
  }

  // Load weather for the selected city.
  loadWeather(): void {
    this.weatherRequest$.next(this.selectedCityId);
  }

  // Handle city changes.
  onCityChange(): void {

    const selectedPlot = this.plots.find(
      (plot) => String(plot.id) === this.selectedPlotId
    );

    if (
      selectedPlot &&
      this.weatherService.findCityByRegion(selectedPlot.region) !==
        this.selectedCityId
    ) {
      this.selectedPlotId = "";
    }

    this.loadWeather();
  }

  // Handle plot changes.
  onPlotChange(): void {

    if (!this.selectedPlotId) {
      return;
    }

    const plot = this.plots.find(
      (item) => String(item.id) === this.selectedPlotId
    );

    if (!plot) {
      this.selectedPlotId = "";
      return;
    }

    const cityId = this.weatherService.findCityByRegion(plot.region);

    if (cityId && cityId !== this.selectedCityId) {
      this.selectedCityId = cityId;
      this.loadWeather();
    }
  }

  // Return the CSS class for the agricultural alert.
  getAlertClass(): string {
    switch (this.weather?.alertType) {
      case "HEAT":
        return "heat-alert";

      case "WIND":
        return "wind-alert";

      default:
        return "normal-alert";
    }
  }

  // Return the current alert type.
  getAlertType(): WeatherAlertType {
    return this.weather?.alertType ?? "NORMAL";
  }

  /**
   * Generate synthetic 24-hour temperature curve from current + forecast data.
   * Returns array of {hour, temp} objects.
   */
  get hourlyTemperatures(): { hour: number; temp: number; label: string }[] {
    if (!this.weather) return [];
    const base = this.weather.temperatureC;
    const forecast = this.weather.forecast;
    const minT = forecast[0]?.minTemperatureC ?? (base - 6);
    const maxT = forecast[0]?.maxTemperatureC ?? (base + 4);
    const result: { hour: number; temp: number; label: string }[] = [];
    for (let h = 0; h < 24; h++) {
      // Sinusoidal curve: min at ~5h, max at ~14h
      const phase = (h - 5) / 24 * 2 * Math.PI;
      const factor = (Math.cos(phase - Math.PI) + 1) / 2;
      const temp = minT + (maxT - minT) * factor;
      const label = h % 3 === 0 ? `${String(h).padStart(2,'0')}h` : '';
      result.push({ hour: h, temp: Math.round(temp * 10) / 10, label });
    }
    return result;
  }

  /**
   * Build SVG polyline points from hourly data.
   */
  get tempChartPoints(): string {
    const pts = this.hourlyTemperatures;
    if (!pts.length) return '';
    const minTemp = Math.min(...pts.map(p => p.temp));
    const maxTemp = Math.max(...pts.map(p => p.temp));
    const range = maxTemp - minTemp || 1;
    const W = 580, H = 100, padX = 10, padY = 12;
    return pts.map((p, i) => {
      const x = padX + (i / (pts.length - 1)) * (W - padX * 2);
      const y = padY + (1 - (p.temp - minTemp) / range) * (H - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  }

  get tempChartFillPath(): string {
    const pts = this.hourlyTemperatures;
    if (!pts.length) return '';
    const minTemp = Math.min(...pts.map(p => p.temp));
    const maxTemp = Math.max(...pts.map(p => p.temp));
    const range = maxTemp - minTemp || 1;
    const W = 580, H = 100, padX = 10, padY = 12;
    const coords = pts.map((p, i) => {
      const x = padX + (i / (pts.length - 1)) * (W - padX * 2);
      const y = padY + (1 - (p.temp - minTemp) / range) * (H - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const bottom = H - 1;
    const firstX = padX;
    const lastX = (W - padX).toFixed(1);
    return `M${firstX},${bottom} L${coords.join(' L')} L${lastX},${bottom} Z`;
  }
}
