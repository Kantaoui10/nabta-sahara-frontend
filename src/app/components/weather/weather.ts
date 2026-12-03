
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
}
