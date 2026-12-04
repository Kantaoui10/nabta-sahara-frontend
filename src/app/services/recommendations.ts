import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import {
  Observable,
  Subject,
  BehaviorSubject,
  of,
  map,
  tap,
  finalize,
  shareReplay,
  switchMap,
} from "rxjs";

import { Plot } from "../models/plot.model";
import {
  Recommendation,
  UserRecommendationStatus,
} from "../models/recommendation.model";
import { WeatherData } from "../models/weather.model";

import { PlotStore } from "./plot-store";
import { WeatherService } from "./weather";
import { AuthService } from "./auth";
import {
  CropCategory,
  resolveCropCategory as resolveSharedCropCategory,
} from "../utils/crop";



type ClimateRecommendationType = "HEAT" | "WIND" | "RAIN" | "CROP";

interface RecommendationTranslationKeys {
  titleKey: string;
  descriptionKey: string;
  actionKey: string;
}

interface RecommendationSyncRequest {
  plotId: number;
  deduplicationKey: string;
  type: ClimateRecommendationType;
  priority: Recommendation["priority"];
  titleKey: string;
  descriptionKey: string;
  actionKey: string;
  cityId: string;
  cityNameKey: string;
  crop: string;
  growthStage: string;
  temperatureC: number;
  humidityPercent: number;
  windSpeedKmh: number;
  rainProbability: number;
  evaporationMm: number;
}

interface RecommendationApiResponse
  extends Omit<Recommendation, "id"> {
  id: number;
}

interface CachedWeather {
  data: WeatherData;
  fetchedAt: number;
}

@Injectable({
  providedIn: "root",
})
export class RecommendationsService {
  private readonly http = inject(HttpClient);
  private readonly plotStore = inject(PlotStore);
  private readonly weatherService = inject(WeatherService);
  private readonly authService = inject(AuthService);

  private readonly apiUrl =
    "/api/recommendations";

  // Weather older than this is refreshed in the background (the old value is used meanwhile).
  private readonly WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;

  private readonly weatherCache = new Map<string, CachedWeather>();
  private readonly pendingWeather = new Set<string>();

  readonly changes$ = new Subject<void>();

  private readonly savedRecommendationsSubject =
    new BehaviorSubject<Recommendation[]>([]);

  readonly savedRecommendations$ =
    this.savedRecommendationsSubject.asObservable();

  private savedRecommendationsLoaded = false;

  private savedRecommendationsRequest?: Observable<Recommendation[]>;

  // Incremented on every reset; responses from an older session are ignored.
  private sessionEpoch = 0;

  private readonly WIND_THRESHOLD = 30;
  private readonly RAIN_THRESHOLD = 60;

  private readonly CROP_HEAT_THRESHOLDS: Record<CropCategory, number> = {
    WHEAT: 32,
    TOMATO: 32,
    DATE_PALM: 45,
    UNKNOWN: 32,
  };

  private readonly SENSITIVE_CROP_STAGES = new Set<string>([
    "WHEAT_TILLERING",
    "WHEAT_STEM_ELONGATION",
    "WHEAT_HEADING_FLOWERING",
    "WHEAT_GRAIN_FILLING",

    "TOMATO_VEGETATIVE_GROWTH",
    "TOMATO_FLOWERING",
    "TOMATO_FRUIT_SET",
    "TOMATO_FRUIT_RIPENING",

    "DATE_PALM_VEGETATIVE_GROWTH",
    "DATE_PALM_FLOWERING_POLLINATION",
    "DATE_PALM_FRUIT_DEVELOPMENT",
    "DATE_PALM_FRUIT_RIPENING",
  ]);

  private readonly WEATHER_SENSITIVE_STAGES = new Set<string>([
    "WHEAT_HEADING_FLOWERING",
    "TOMATO_FLOWERING",
    "TOMATO_FRUIT_SET",
    "DATE_PALM_FLOWERING_POLLINATION",
    "DATE_PALM_FRUIT_DEVELOPMENT",
  ]);

  constructor() {
    this.authService.sessionChanged$.subscribe(() => this.reset());
  }

  /**
   * تفريغ كل البيانات الخاصة بالمستخدم (يُستدعى تلقائياً عند تغيّر المستخدم).
   */
  reset(): void {
    this.sessionEpoch++;

    this.savedRecommendationsSubject.next([]);
    this.savedRecommendationsLoaded = false;
    this.savedRecommendationsRequest = undefined;

    this.weatherCache.clear();
    this.pendingWeather.clear();
  }

  /**
   * تحميل جميع التوصيات المحفوظة من قاعدة البيانات.
   * يتم تنفيذ طلب واحد فقط ما دامت البيانات محملة أو قيد التحميل.
   */
  loadSavedRecommendations(): Observable<Recommendation[]> {
    if (this.savedRecommendationsLoaded) {
      return of(this.savedRecommendationsSubject.value);
    }

    if (this.savedRecommendationsRequest) {
      return this.savedRecommendationsRequest;
    }

    const epoch = this.sessionEpoch;

    const request$ = this.http
      .get<RecommendationApiResponse[]>(this.apiUrl)
      .pipe(
        map((items) =>
          items.map((item) => ({
            ...item,
            id: String(item.id),
          }))
        ),
        tap((recommendations) => {
          if (epoch !== this.sessionEpoch) {
            return;
          }

          // دمج نتائج GET مع القائمة الحالية لتجنب فقدان
          // التوصيات التي وصلت عبر المزامنة أثناء التحميل.
          this.mergeSavedRecommendations(recommendations);

          this.savedRecommendationsLoaded = true;
        }),
        finalize(() => {
          if (this.savedRecommendationsRequest === request$) {
            this.savedRecommendationsRequest = undefined;
          }
        }),
        shareReplay(1)
      );

    this.savedRecommendationsRequest = request$;

    return request$;
  }

  /**
   * تحديث قائمة التوصيات المحفوظة محلياً دون طلب HTTP إضافي.
   */
  private mergeSavedRecommendations(
    recommendations: Recommendation[]
  ): void {
    if (recommendations.length === 0) {
      return;
    }

    const current = this.savedRecommendationsSubject.value;

    const recommendationsMap = new Map(
      current.map((recommendation) => [
        recommendation.id,
        recommendation,
      ])
    );

    for (const recommendation of recommendations) {
      recommendationsMap.set(
        recommendation.id,
        recommendation
      );
    }

    const merged = Array.from(recommendationsMap.values());

    merged.sort((first, second) => {
      const firstDate = new Date(
        (first as Recommendation & { createdAt?: string }).createdAt ?? 0
      ).getTime();

      const secondDate = new Date(
        (second as Recommendation & { createdAt?: string }).createdAt ?? 0
      ).getTime();

      if (
        Number.isFinite(firstDate) &&
        Number.isFinite(secondDate) &&
        firstDate !== secondDate
      ) {
        return secondDate - firstDate;
      }

      return 0;
    });

    this.savedRecommendationsSubject.next(merged);
  }

  /**
   * إنشاء التوصيات المرشحة اعتماداً على الأراضي والطقس.
   * لا يتم حفظها هنا؛ الحفظ يتم عبر synchronizeRecommendations.
   */
  getRecommendations(
    plots: Plot[] = this.plotStore.getPlots()
  ): Recommendation[] {
    const recommendations: Recommendation[] = [];

    for (const plot of plots) {
      const cityId = this.resolveCityId(plot.region);

      if (!cityId) {
        console.warn(
          `[Recommendations] Region not mapped: "${plot.region}"`,
          "Plot ID:",
          plot.id
        );
        continue;
      }

      const cached = this.weatherCache.get(cityId);

      // Missing or stale: (re)load in the background; stale data is still used meanwhile.
      if (!cached || this.isWeatherStale(cached)) {
        this.loadWeather(cityId);
      }

      recommendations.push(
        ...this.createRecommendationsForPlot(
          plot,
          cityId,
          cached?.data
        )
      );
    }

    return recommendations;
  }

  /**
   * إرسال التوصيات المرشحة إلى Backend وحفظها في MySQL.
   */
  synchronizeRecommendations(
    recommendations: Recommendation[]
  ): Observable<Recommendation[]> {
    const epoch = this.sessionEpoch;

    const requests: RecommendationSyncRequest[] =
      recommendations.map((recommendation) => ({
        plotId: recommendation.plotId,
        deduplicationKey:
          recommendation.deduplicationKey ?? recommendation.id,
        type: recommendation.type,
        priority: recommendation.priority,
        titleKey: recommendation.titleKey,
        descriptionKey: recommendation.descriptionKey,
        actionKey: recommendation.actionKey,
        cityId: recommendation.cityId,
        cityNameKey: recommendation.cityNameKey,
        crop: recommendation.crop,
        growthStage: recommendation.growthStage ?? "UNSPECIFIED",
        temperatureC: recommendation.temperatureC,
        humidityPercent: recommendation.humidityPercent,
        windSpeedKmh: recommendation.windSpeedKmh,
        rainProbability: recommendation.rainProbability,
        evaporationMm: recommendation.evaporationMm,
      }));

    return this.http
      .post<RecommendationApiResponse[]>(
        `${this.apiUrl}/sync`,
        requests
      )
      .pipe(
        map((savedRecommendations) =>
          savedRecommendations.map((item) => ({
            ...item,
            id: String(item.id),
          }))
        ),
        tap((savedRecommendations) => {
          if (epoch === this.sessionEpoch) {
            this.mergeSavedRecommendations(savedRecommendations);
          }
        })
      );
  }

  /**
   * إعادة تحميل كل التوصيات المحفوظة من الخادم واستبدال القائمة المحلية بها.
   * الخادم يطبّق حالة EXPIRED قبل الإرجاع، فتبقى القائمة متسقة بين الصفحات.
   */
  refreshSavedRecommendations(): Observable<Recommendation[]> {
    const epoch = this.sessionEpoch;

    return this.http
      .get<RecommendationApiResponse[]>(this.apiUrl)
      .pipe(
        map((items) =>
          items.map((item) => ({
            ...item,
            id: String(item.id),
          }))
        ),
        tap((recommendations) => {
          if (epoch !== this.sessionEpoch) {
            return;
          }

          this.savedRecommendationsSubject.next(
            this.sortNewestFirst(recommendations)
          );
          this.savedRecommendationsLoaded = true;
        })
      );
  }

  /**
   * توليد التوصيات المرشحة ومزامنتها، ثم تحميل القائمة الكاملة المحدّثة.
   * تستعملها لوحة التحكم وصفحة التوصيات معاً.
   */
  syncAndRefresh(
    plots: Plot[] = this.plotStore.getPlots()
  ): Observable<Recommendation[]> {
    const candidates = this.getRecommendations(plots);

    return this.synchronizeRecommendations(candidates).pipe(
      switchMap(() => this.refreshSavedRecommendations())
    );
  }

  private sortNewestFirst(list: Recommendation[]): Recommendation[] {
    const time = (value?: string): number => {
      const parsed = new Date(value ?? 0).getTime();
      return Number.isFinite(parsed) ? parsed : 0;
    };

    return [...list].sort(
      (first, second) => time(second.createdAt) - time(first.createdAt)
    );
  }

  /**
   * تحديث حالة التوصية في قاعدة البيانات.
   */
  updateStatus(
    recommendationId: string,
    status: UserRecommendationStatus
  ): Observable<Recommendation> {
    const epoch = this.sessionEpoch;

    return this.http
      .patch<RecommendationApiResponse>(
        `${this.apiUrl}/${recommendationId}/status`,
        { status }
      )
      .pipe(
        map((item) => ({
          ...item,
          id: String(item.id),
        })),
        tap((updatedRecommendation) => {
          if (epoch === this.sessionEpoch) {
            this.mergeSavedRecommendations([updatedRecommendation]);
          }
        })
      );
  }

  /**
   * تحديد المدينة انطلاقاً من اسم المنطقة.
   */
  private resolveCityId(region: string): string | undefined {
    const normalized = this.normalizeText(region);

    if (!normalized) {
      return undefined;
    }

    if (
      normalized.includes(this.normalizeText("كلميم")) ||
      normalized.includes("guelmim")
    ) {
      return "guelmim";
    }

    if (
      normalized.includes(this.normalizeText("السمارة")) ||
      normalized.includes(this.normalizeText("سمارة")) ||
      normalized.includes("smara") ||
      normalized.includes("semara")
    ) {
      return "smara";
    }

    if (
      normalized.includes(this.normalizeText("العيون")) ||
      normalized.includes("laayoune")
    ) {
      return "laayoune";
    }

    if (
      normalized.includes(this.normalizeText("طانطان")) ||
      normalized.includes("tantan")
    ) {
      return "tantan";
    }

    if (
      normalized.includes(this.normalizeText("الداخلة")) ||
      normalized.includes("dakhla")
    ) {
      return "dakhla";
    }

    return this.weatherService.findCityByRegion(region);
  }

  /**
   * توحيد النصوص العربية واللاتينية.
   */
  private normalizeText(value: string): string {
    return (value ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/\p{M}/gu, "")
      .replace(/[\p{Cf}\p{Cc}]/gu, "")
      .replace(/\u0640/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ک/g, "ك")
      .replace(/[یى]/g, "ي")
      .replace(/[^\p{L}\p{N}]/gu, "");
  }

  /**
   * تحديد نوع المحصول من اسمه (المصدر الموحّد في utils/crop.ts).
   */
  private resolveCropCategory(crop: string): CropCategory {
    return resolveSharedCropCategory(crop);
  }

  private getHeatThreshold(crop: string): number {
    const category = this.resolveCropCategory(crop);
    return this.CROP_HEAT_THRESHOLDS[category];
  }

  /**
   * الحصول على مرحلة النمو مع دعم الأراضي القديمة.
   */
  private getGrowthStage(plot: Plot): string {
    const stage = (plot.growthStage ?? "UNSPECIFIED")
      .trim()
      .toUpperCase();

    return stage || "UNSPECIFIED";
  }

  private getCropRecommendationPriority(
    plot: Plot
  ): Recommendation["priority"] {
    const growthStage = this.getGrowthStage(plot);

    return this.SENSITIVE_CROP_STAGES.has(growthStage)
      ? "MEDIUM"
      : "LOW";
  }

  private getRainRecommendationPriority(
    plot: Plot
  ): Recommendation["priority"] {
    const growthStage = this.getGrowthStage(plot);

    return this.WEATHER_SENSITIVE_STAGES.has(growthStage)
      ? "HIGH"
      : "MEDIUM";
  }

  private buildTranslationKeys(
    baseKey: string
  ): RecommendationTranslationKeys {
    return {
      titleKey: `${baseKey}.TITLE`,
      descriptionKey: `${baseKey}.DESCRIPTION`,
      actionKey: `${baseKey}.ACTION`,
    };
  }

  private getRecommendationTranslationKeys(
    plot: Plot,
    type: ClimateRecommendationType
  ): RecommendationTranslationKeys {
    const category = this.resolveCropCategory(plot.crop);

    if (category === "UNKNOWN") {
      return this.buildTranslationKeys(
        `RECOMMENDATIONS_PAGE.CARDS.${type}`
      );
    }

    if (type === "CROP") {
      const growthStage = this.getGrowthStage(plot);

      const baseKey =
        `RECOMMENDATIONS_PAGE.CROP_ADVICE.GROWTH_STAGES.${category}.${growthStage}`;

      return this.buildTranslationKeys(baseKey);
    }

    const baseKey =
      `RECOMMENDATIONS_PAGE.CROP_ADVICE.${category}.${type}`;

    return this.buildTranslationKeys(baseKey);
  }

  /**
   * تاريخ اليوم حسب توقيت المغرب.
   */
  private getMoroccoDate(): string {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Casablanca",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());

    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;

    return `${year}-${month}-${day}`;
  }

  /**
   * مفتاح فريد حسب نوع التوصية.
   * توصيات الطقس تتجدد يومياً.
   * توصية المحصول تتغير عند تغير مرحلة النمو.
   */
  private createDeduplicationKey(
    plot: Plot,
    type: ClimateRecommendationType
  ): string {
    const plotId = plot.id!;
    const date = this.getMoroccoDate();

    if (type === "CROP") {
      return `${plotId}:CROP:${this.getGrowthStage(plot)}`;
    }

    return `${plotId}:${type}:${date}`;
  }

  /**
   * Returns the cached weather entry for the city matching the given region,
   * or null if not cached yet. Used by the chatbot to include weather context.
   */
  getWeatherCacheEntry(region: string): (CachedWeather["data"] & { cityId: string }) | null {
    const cityId = this.resolveCityId(region);
    if (!cityId) return null;
    const entry = this.weatherCache.get(cityId);
    if (!entry || this.isWeatherStale(entry)) return null;
    return { ...entry.data, cityId };
  }

  private isWeatherStale(entry: CachedWeather): boolean {
    return Date.now() - entry.fetchedAt > this.WEATHER_CACHE_TTL_MS;
  }

  /**
   * تحميل بيانات الطقس وتخزينها مؤقتاً.
   */
  private loadWeather(cityId: string): void {
    const cached = this.weatherCache.get(cityId);

    if (
      this.pendingWeather.has(cityId) ||
      (cached && !this.isWeatherStale(cached))
    ) {
      return;
    }

    this.pendingWeather.add(cityId);

    this.weatherService.getWeather(cityId).subscribe({
      next: (weather) => {
        this.weatherCache.set(cityId, {
          data: weather,
          fetchedAt: Date.now(),
        });
        this.pendingWeather.delete(cityId);

        this.changes$.next();
      },

      error: (error) => {
        this.pendingWeather.delete(cityId);

        console.error(
          `[Recommendations] Weather request failed for ${cityId}:`,
          error
        );
      },
    });
  }

  private getMaximumForecastTemperature(
    weather: WeatherData
  ): number {
    const forecastTemperatures = (weather.forecast ?? [])
      .map((day) => day.maxTemperatureC)
      .filter((temperature) => Number.isFinite(temperature));

    return Math.max(
      weather.temperatureC,
      ...forecastTemperatures
    );
  }

  private getMaximumRainProbability(
    weather: WeatherData
  ): number {
    const forecastProbabilities = (weather.forecast ?? [])
      .map((day) => day.rainProbability)
      .filter((probability) => Number.isFinite(probability));

    return Math.max(
      weather.rainProbability,
      ...forecastProbabilities
    );
  }

  /**
   * إنشاء التوصيات الخاصة بكل أرض.
   */
  private createRecommendationsForPlot(
    plot: Plot,
    cityId: string,
    weather?: WeatherData
  ): Recommendation[] {
    if (plot.id === undefined) {
      return [];
    }

    const city = this.weatherService
      .getCities()
      .find((item) => item.id === cityId);

    if (!city) {
      console.warn(
        "[Recommendations] City not found in WeatherService:",
        cityId
      );
      return [];
    }

    const recommendations: Recommendation[] = [];

    const addRecommendation = (
      type: ClimateRecommendationType,
      priority: Recommendation["priority"]
    ): void => {
      const deduplicationKey =
        this.createDeduplicationKey(plot, type);

      const translationKeys =
        this.getRecommendationTranslationKeys(plot, type);

      recommendations.push({
        // سيستبدل هذا المعرّف بالمعرّف الرقمي بعد المزامنة.
        id: deduplicationKey,
        deduplicationKey,

        plotId: plot.id!,
        plotName: plot.name,
        region: plot.region,
        cityId,
        cityNameKey: city.nameKey,
        crop: plot.crop,
        growthStage: this.getGrowthStage(plot),

        type,
        priority,
        status: "PENDING",

        titleKey: translationKeys.titleKey,
        descriptionKey: translationKeys.descriptionKey,
        actionKey: translationKeys.actionKey,

        temperatureC: weather?.temperatureC ?? 0,
        humidityPercent: weather?.humidityPercent ?? 0,
        windSpeedKmh: weather?.windSpeedKmh ?? 0,
        rainProbability: weather?.rainProbability ?? 0,
        evaporationMm: weather?.evaporationMm ?? 0,
      });
    };

    if (weather) {
      const maximumTemperature =
        this.getMaximumForecastTemperature(weather);

      const heatThreshold = this.getHeatThreshold(plot.crop);

      if (maximumTemperature >= heatThreshold) {
        addRecommendation("HEAT", "HIGH");
      }

      if (weather.windSpeedKmh >= this.WIND_THRESHOLD) {
        addRecommendation("WIND", "HIGH");
      }

      const maximumRainProbability =
        this.getMaximumRainProbability(weather);

      if (maximumRainProbability >= this.RAIN_THRESHOLD) {
        addRecommendation(
          "RAIN",
          this.getRainRecommendationPriority(plot)
        );
      }
    }

    addRecommendation(
      "CROP",
      this.getCropRecommendationPriority(plot)
    );

    return recommendations;
  }
}