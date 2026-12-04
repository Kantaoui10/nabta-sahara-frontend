import {
  ChangeDetectorRef,
  Component,
  NgZone,
  OnDestroy,
  OnInit,
  inject,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { TranslatePipe } from "@ngx-translate/core";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";
import { SVG_ICONS } from "../../shared/svg-icons";
import { EMPTY, Subject, Subscription, catchError, switchMap } from "rxjs";

import { Plot } from "../../models/plot.model";
import { WeatherData } from "../../models/weather.model";
import {
  Recommendation,
  RecommendationPriority,
} from "../../models/recommendation.model";
import { IrrigationRecord } from "../../models/irrigation-record.model";

import {
  IrrigationRecordService,
  IrrigationUsageSummary,
  IrrigationSourceStatistics,
} from "../../services/irrigation-record";
import { PlotStore } from "../../services/plot-store";
import { WeatherService } from "../../services/weather";
import { RecommendationsService } from "../../services/recommendations";
import { getCropTranslationKey as cropTranslationKey } from "../../utils/crop";

interface WaterChartPoint {
  date: Date;
  label: string;
  liters: number;
  showLabel: boolean;
}

interface DashboardPlotWaterUsage extends IrrigationUsageSummary {
  plot: Plot;
}

const PRIORITY_RANK: Record<RecommendationPriority, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

@Component({
  selector: "app-dashboard",
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe, RouterLink],
  templateUrl: "./dashboard.html",
  styleUrl: "./dashboard.css",
})
export class Dashboard implements OnInit, OnDestroy {
  plots: Plot[] = [];
  weather?: WeatherData;

  weatherCityNameKey = "WEATHER_PAGE.CITIES.SMARA";

  // Featured card: the most important PENDING saved recommendation.
  featuredRecommendation?: Recommendation;
  pendingRecommendationsCount = 0;

  // Saved recommendations (single source shared with the Recommendations page).
  savedRecommendations: Recommendation[] = [];

  // Statistics exclude EXPIRED (auto-generated, never acted on).
  totalRecommendationsCount = 0;

  highPriorityRecommendationsCount = 0;
  mediumPriorityRecommendationsCount = 0;
  lowPriorityRecommendationsCount = 0;

  pendingSavedRecommendationsCount = 0;
  appliedRecommendationsCount = 0;
  dismissedRecommendationsCount = 0;

  appliedRecommendationsPercentage = 0;

  recommendationsLoadError = false;

  irrigationRecords: IrrigationRecord[] = [];
  recentIrrigationRecords: IrrigationRecord[] = [];

  // General irrigation statistics
  totalWaterLiters = 0;
  totalAreaM2 = 0;
  totalIrrigationMinutes = 0;
  totalIrrigationOperations = 0;

  // Statistics by irrigation source
  manualUsageStatistics: IrrigationSourceStatistics = {
    source: "MANUAL",
    totalWaterLiters: 0,
    totalOperations: 0,
    totalDurationMinutes: 0,
  };

  recommendationUsageStatistics: IrrigationUsageSummary = {
    totalWaterLiters: 0,
    totalOperations: 0,
    totalDurationMinutes: 0,
  };

  // Actual water consumption for every plot, including plots with no records
  plotWaterStatistics: DashboardPlotWaterUsage[] = [];

  plotsLoadError = false;
  recordsLoadError = false;

  chartPeriod: "week" | "month" = "week";
  chartPoints: WaterChartPoint[] = [];

  chartPath = "";
  chartAreaPath = "";
  chartMaxLiters = 1;
  chartHasData = false;

  private readonly subscriptions = new Subscription();

  private weatherRequest?: Subscription;

  // Recommendation sync is only triggered after plots are loaded from the server.
  private plotsLoaded = false;
  private readonly syncRequests = new Subject<void>();

  private readonly sanitizer = inject(DomSanitizer);

  getIconSvg(key: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(SVG_ICONS[key] ?? '');
  }

  constructor(
    private readonly plotStore: PlotStore,
    private readonly weatherService: WeatherService,
    private readonly recommendationsService: RecommendationsService,
    private readonly irrigationRecordService: IrrigationRecordService,
    private readonly ngZone: NgZone,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    // Observe plot changes.
    this.subscriptions.add(
      this.plotStore.plots$.subscribe((plots) => {
        this.ngZone.run(() => {
          this.plots = plots;

          this.totalAreaM2 = plots.reduce(
            (total, plot) => total + this.toValidNumber(plot.areaM2),
            0,
          );

          this.refreshPlotWaterStatistics();
          this.refreshWeather();

          this.cdr.markForCheck();
        });
      }),
    );

    // Observe irrigation record changes.
    // The service updates this stream after loading, adding or deleting records.
    this.subscriptions.add(
      this.irrigationRecordService.records$.subscribe(() => {
        this.ngZone.run(() => {
          this.refreshWaterUsage();
          this.cdr.markForCheck();
        });
      }),
    );

    // Saved recommendations: statistics + featured card.
    this.subscriptions.add(
      this.recommendationsService.savedRecommendations$.subscribe(
        (recommendations) => {
          this.ngZone.run(() => {
            this.savedRecommendations = recommendations;
            this.refreshRecommendationStatistics();
            this.refreshFeaturedRecommendation();
            this.cdr.markForCheck();
          });
        },
      ),
    );

    // Sync candidates and reload the saved list (switchMap drops outdated runs).
    this.subscriptions.add(
      this.syncRequests
        .pipe(
          switchMap(() =>
            this.recommendationsService
              .syncAndRefresh(this.plotStore.getPlots())
              .pipe(
                catchError((error) => {
                  console.error(
                    "Failed to synchronize dashboard recommendations:",
                    error,
                  );

                  this.ngZone.run(() => {
                    this.recommendationsLoadError = true;
                    this.cdr.markForCheck();
                  });

                  return EMPTY;
                }),
              ),
          ),
        )
        .subscribe(() => {
          this.ngZone.run(() => {
            this.recommendationsLoadError = false;
            this.cdr.markForCheck();
          });
        }),
    );

    // Weather data arrived for a city: weather recommendations may change.
    this.subscriptions.add(
      this.recommendationsService.changes$.subscribe(() => {
        if (this.plotsLoaded) {
          this.syncRequests.next();
        }
      }),
    );

    // Load real data whenever Dashboard is opened.
    this.subscriptions.add(
      this.plotStore.loadPlots().subscribe({
        next: () => {
          this.ngZone.run(() => {
            this.plotsLoadError = false;
            this.plotsLoaded = true;
            this.syncRequests.next();
            this.cdr.markForCheck();
          });
        },
        error: (error) => {
          console.error("Failed to load dashboard plots:", error);

          this.ngZone.run(() => {
            this.plotsLoadError = true;
            this.cdr.markForCheck();
          });
        },
      }),
    );

    this.subscriptions.add(
      this.irrigationRecordService.loadRecords().subscribe({
        next: () => {
          this.ngZone.run(() => {
            this.recordsLoadError = false;
            this.cdr.markForCheck();
          });
        },
        error: (error) => {
          console.error(
            "Failed to load dashboard irrigation records:",
            error,
          );

          this.ngZone.run(() => {
            this.recordsLoadError = true;
            this.cdr.markForCheck();
          });
        },
      }),
    );
  }

  get activePlotsCount(): number {
    return this.plots.length;
  }

  private toValidNumber(value: number | null | undefined): number {
    const numberValue = Number(value);

    return Number.isFinite(numberValue) && numberValue > 0
      ? numberValue
      : 0;
  }

  private refreshWaterUsage(): void {
    // Always use unique records to avoid counting the same irrigation twice.
    this.irrigationRecords =
      this.irrigationRecordService.getUniqueRecords();

    const summary =
      this.irrigationRecordService.getWaterUsageSummary();

    this.totalWaterLiters = summary.totalWaterLiters;
    this.totalIrrigationOperations = summary.totalOperations;
    this.totalIrrigationMinutes = summary.totalDurationMinutes;

    this.manualUsageStatistics =
      this.irrigationRecordService.getManualUsageStatistics();

    // Include all recommendation records consistently with manual & overall totals.
    this.recommendationUsageStatistics =
      this.irrigationRecordService.getRecommendationUsageStatistics();

    this.recentIrrigationRecords = [...this.irrigationRecords]
      .sort((first, second) => {
        const firstDate = new Date(first.irrigationDate).getTime();
        const secondDate = new Date(second.irrigationDate).getTime();

        return (
          (Number.isFinite(secondDate) ? secondDate : 0) -
          (Number.isFinite(firstDate) ? firstDate : 0)
        );
      })
      .slice(0, 5);

    this.refreshPlotWaterStatistics();
    this.refreshChart();
  }

  private refreshRecommendationStatistics(): void {
    const recommendations = this.savedRecommendations.filter(
      (recommendation) => recommendation.status !== "EXPIRED",
    );

    this.totalRecommendationsCount = recommendations.length;

    this.highPriorityRecommendationsCount =
      recommendations.filter(
        (recommendation) => recommendation.priority === "HIGH",
      ).length;

    this.mediumPriorityRecommendationsCount =
      recommendations.filter(
        (recommendation) => recommendation.priority === "MEDIUM",
      ).length;

    this.lowPriorityRecommendationsCount =
      recommendations.filter(
        (recommendation) => recommendation.priority === "LOW",
      ).length;

    this.pendingSavedRecommendationsCount =
      recommendations.filter(
        (recommendation) => recommendation.status === "PENDING",
      ).length;

    this.appliedRecommendationsCount =
      recommendations.filter(
        (recommendation) => recommendation.status === "APPLIED",
      ).length;

    this.dismissedRecommendationsCount =
      recommendations.filter(
        (recommendation) => recommendation.status === "DISMISSED",
      ).length;

    this.appliedRecommendationsPercentage =
      this.totalRecommendationsCount > 0
        ? Math.round(
            (this.appliedRecommendationsCount /
              this.totalRecommendationsCount) *
              100,
          )
        : 0;
  }

  /**
   * The featured card shows the most important pending saved recommendation:
   * highest priority first, then newest (the saved list is already newest first).
   */
  private refreshFeaturedRecommendation(): void {
    const pending = this.savedRecommendations.filter(
      (recommendation) => recommendation.status === "PENDING",
    );

    this.pendingRecommendationsCount = pending.length;

    this.featuredRecommendation = [...pending].sort(
      (first, second) =>
        PRIORITY_RANK[first.priority] - PRIORITY_RANK[second.priority],
    )[0];
  }

  private refreshPlotWaterStatistics(): void {
    const statisticsByPlot =
      this.irrigationRecordService.getUsageStatisticsByPlot();

    const statisticsMap = new Map(
      statisticsByPlot.map((statistics) => [
        statistics.plotId,
        statistics,
      ]),
    );

    this.plotWaterStatistics = this.plots.map((plot) => {
      const statistics = plot.id
        ? statisticsMap.get(plot.id)
        : undefined;

      return {
        plot,
        totalWaterLiters: statistics?.totalWaterLiters ?? 0,
        totalOperations: statistics?.totalOperations ?? 0,
        totalDurationMinutes:
          statistics?.totalDurationMinutes ?? 0,
      };
    });
  }

  onChartPeriodChange(period: "week" | "month"): void {
    this.chartPeriod = period;
    this.refreshChart();
  }

  private refreshChart(): void {
    const numberOfDays = this.chartPeriod === "week" ? 7 : 30;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const days: WaterChartPoint[] = [];

    for (let offset = numberOfDays - 1; offset >= 0; offset--) {
      const date = new Date(today);
      date.setDate(today.getDate() - offset);

      const dayStart = new Date(date);
      const dayEnd = new Date(date);
      dayEnd.setDate(dayEnd.getDate() + 1);

      const liters = this.irrigationRecords
        .filter((record) => {
          const recordDate = new Date(record.irrigationDate);

          return (
            !Number.isNaN(recordDate.getTime()) &&
            recordDate >= dayStart &&
            recordDate < dayEnd
          );
        })
        .reduce(
          (total, record) =>
            total + this.toValidNumber(record.waterAmountLiters),
          0,
        );

      const dayIndex = days.length;

      const showLabel =
        this.chartPeriod === "week" ||
        dayIndex % 5 === 0 ||
        offset === 0;

      days.push({
        date,
        label: this.formatChartDate(date),
        liters,
        showLabel,
      });
    }

    this.chartPoints = days;
    this.chartHasData = days.some((point) => point.liters > 0);

    const maximum = Math.max(
      ...days.map((point) => point.liters),
      0,
    );

    this.chartMaxLiters = maximum > 0 ? maximum * 1.15 : 1;

    this.buildChartPaths();
  }

  private buildChartPaths(): void {
    if (!this.chartHasData || this.chartPoints.length === 0) {
      this.chartPath = "";
      this.chartAreaPath = "";
      return;
    }

    const width = 600;
    const height = 220;
    const bottom = height;
    const topPadding = 12;
    const usableHeight = height - topPadding;

    const points = this.chartPoints.map((point, index) => {
      const x =
        this.chartPoints.length === 1
          ? width / 2
          : (index / (this.chartPoints.length - 1)) * width;

      const y =
        bottom -
        (point.liters / this.chartMaxLiters) * usableHeight;

      return { x, y };
    });

    this.chartPath = points
      .map((point, index) => {
        const command = index === 0 ? "M" : "L";

        return `${command}${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
      })
      .join(" ");

    const first = points[0];
    const last = points[points.length - 1];

    this.chartAreaPath =
      `${this.chartPath} ` +
      `L${last.x.toFixed(2)} ${bottom} ` +
      `L${first.x.toFixed(2)} ${bottom} Z`;
  }

  private formatChartDate(date: Date): string {
    return date.toLocaleDateString(this.getCurrentLocale(), {
      day: "2-digit",
      month: "2-digit",
    });
  }

  getRecordDateLabel(dateValue: string): string {
    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return "—";
    }

    const locale = this.getCurrentLocale();
    const day = String(date.getDate()).padStart(2, "0");
    const monthName = date.toLocaleDateString(locale, { month: "short" }).replace(/،/g, "").trim();
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");

    return `${day} ${monthName} ${year} · ${hours}:${minutes}`;
  }

  private getCurrentLocale(): string {
    const language = document.documentElement.lang || "en";

    if (language.startsWith("ar")) return "ar-MA";
    if (language.startsWith("fr")) return "fr-FR";

    return "en-GB";
  }

  private refreshWeather(): void {
    const firstPlot = this.plots[0];

    const cityId = firstPlot
      ? this.weatherService.findCityByRegion(firstPlot.region)
      : undefined;

    const selectedCityId = cityId ?? "smara";

    const city = this.weatherService
      .getCities()
      .find((item) => item.id === selectedCityId);

    this.weatherCityNameKey =
      city?.nameKey ?? "WEATHER_PAGE.CITIES.SMARA";

    // Cancel the previous request if the selected city changes.
    this.weatherRequest?.unsubscribe();

    this.weather = undefined;

    this.weatherRequest = this.weatherService
      .getWeather(selectedCityId)
      .subscribe({
        next: (data) => {
          this.ngZone.run(() => {
            this.weather = data;
            this.cdr.markForCheck();
          });
        },
        error: (error) => {
          console.error("Failed to load dashboard weather:", error);

          this.ngZone.run(() => {
            this.weather = undefined;
            this.cdr.markForCheck();
          });
        },
      });
  }

  getCropTranslationKey(crop: string): string {
    return cropTranslationKey(crop);
  }

  getWeatherSymbol(): string {
    if (!this.weather) return "☀";

    if (this.weather.conditionKey.includes("WINDY")) {
      return "💨";
    }

    if (
      this.weather.conditionKey.includes("CLOUDY") ||
      this.weather.conditionKey.includes("RAINY")
    ) {
      return "☁";
    }

    return "☀";
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.weatherRequest?.unsubscribe();
    this.syncRequests.complete();
  }

  getDurationLabel(minutes: number | null | undefined): string {
    const safeMin = Math.max(0, Math.round(Number(minutes) || 0));
    const lang = (document.documentElement.lang || "en").toLowerCase();

    if (lang.startsWith("ar")) {
      if (safeMin === 1) return "دقيقة واحدة";
      if (safeMin === 2) return "دقيقتان";
      if (safeMin >= 3 && safeMin <= 10) return "دقائق";
      return "دقيقة";
    }

    if (lang.startsWith("fr")) {
      return safeMin === 1 ? "minute" : "minutes";
    }

    return safeMin === 1 ? "min" : "mins";
  }
}