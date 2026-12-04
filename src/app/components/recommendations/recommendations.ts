import {
  Component,
  OnDestroy,
  OnInit,
  ChangeDetectorRef,
  inject,
} from "@angular/core";

import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";
import { TranslatePipe } from "@ngx-translate/core";

import {
  EMPTY,
  Subject,
  Subscription,
  catchError,
  switchMap,
} from "rxjs";

import {
  Recommendation,
  RecommendationPriority,
  RecommendationStatus,
  RecommendationType,
  UserRecommendationStatus,
} from "../../models/recommendation.model";

import { Plot } from "../../models/plot.model";

import { IrrigationRecord } from "../../models/irrigation-record.model";

import { RecommendationsService } from "../../services/recommendations";
import { WeatherService } from "../../services/weather";
import { PlotStore } from "../../services/plot-store";
import { IrrigationRecordService } from "../../services/irrigation-record";
import { getCropTranslationKey as cropTranslationKey } from "../../utils/crop";
import { SVG_ICONS } from "../../shared/svg-icons";

@Component({
  selector: "app-recommendations",
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: "./recommendations.html",
  styleUrl: "./recommendations.css",
})
export class Recommendations implements OnInit, OnDestroy {
  private readonly recommendationsService =
    inject(RecommendationsService);

  private readonly weatherService =
    inject(WeatherService);

  private readonly plotStore =
    inject(PlotStore);

  private readonly irrigationRecordService =
    inject(IrrigationRecordService);

  private readonly router =
    inject(Router);

  private readonly cdr =
    inject(ChangeDetectorRef);

  private readonly sanitizer = inject(DomSanitizer);

  private readonly subscriptions = new Subscription();

  /**
   * طلبات المزامنة ثم إعادة التحميل.
   * switchMap يمنع اعتماد استجابة قديمة عند وصول طلب أحدث.
   */
  private readonly syncRequests = new Subject<void>();

  plots: Plot[] = [];

  // القائمة المحفوظة الكاملة (نفس المصدر الذي تستعمله لوحة التحكم).
  recommendations: Recommendation[] = [];

  irrigationRecords: IrrigationRecord[] = [];

  filteredRecommendations: Recommendation[] = [];
  uniquePlots: { id: number; name: string }[] = [];
  activeRecommendation: Recommendation | null = null;

  /**
   * تخزين معرفات التوصيات التي تم فتح سجل الري الخاص بها.
   */
  readonly expandedIrrigationHistories = new Set<string>();

  selectedCity = "all";
  selectedPlot = "all";
  selectedType = "all";
  selectedPriority = "all";

  // "active" = كل الحالات ما عدا EXPIRED.
  selectedStatus = "active";

  /** Figma tab bar: Toutes | HIGH | MEDIUM | LOW | Historique */
  activeTab: 'all' | 'HIGH' | 'MEDIUM' | 'LOW' | 'history' = 'all';

  setTab(tab: 'all' | 'HIGH' | 'MEDIUM' | 'LOW' | 'history'): void {
    this.activeTab = tab;
    if (tab === 'history') {
      this.selectedStatus = 'APPLIED';
      this.selectedPriority = 'all';
    } else if (tab === 'all') {
      this.selectedStatus = 'active';
      this.selectedPriority = 'all';
    } else {
      this.selectedStatus = 'active';
      this.selectedPriority = tab;
    }
    this.updateFilteredRecommendations();
  }

  loading = true;
  error = false;

  readonly cities = this.weatherService.getCities();

  ngOnInit(): void {
    // القائمة المحفوظة هي مصدر العرض الوحيد.
    this.subscriptions.add(
      this.recommendationsService.savedRecommendations$.subscribe(
        (recommendations) => {
          this.recommendations = recommendations;
          this.updateFilteredRecommendations();
        }
      )
    );

    // وصول بيانات طقس جديدة قد يغيّر توصيات الطقس.
    this.subscriptions.add(
      this.recommendationsService.changes$.subscribe(() => {
        this.refreshRecommendations();
      })
    );

    // الاستماع إلى تغييرات سجلات الري.
    this.subscriptions.add(
      this.irrigationRecordService.records$.subscribe((records) => {
        this.irrigationRecords = [...records];

        this.cdr.markForCheck();
      })
    );

    // تحميل سجلات الري من Backend.
    this.loadIrrigationRecords();

    // مزامنة التوصيات ثم تحميل القائمة الكاملة المحدّثة.
    this.subscriptions.add(
      this.syncRequests
        .pipe(
          switchMap(() =>
            this.recommendationsService
              .syncAndRefresh(this.plots)
              .pipe(
                catchError((error) => {
                  console.error(
                    "[Recommendations] Synchronization failed:",
                    error
                  );

                  return EMPTY;
                })
              )
          )
        )
        .subscribe((savedRecommendations) => {
          console.log(
            "[Recommendations] Recommendations synchronized:",
            savedRecommendations.length
          );
        })
    );

    this.loadPlots();
  }

  /**
   * تحميل جميع سجلات الري.
   * في حالة فشل التحميل تبقى صفحة التوصيات متاحة.
   */
  private loadIrrigationRecords(): void {
    this.subscriptions.add(
      this.irrigationRecordService.loadRecords().subscribe({
        next: (records) => {
          this.irrigationRecords = [...records];

          console.log(
            "[Recommendations] Irrigation records loaded:",
            records.length
          );

          this.cdr.markForCheck();
        },

        error: (error) => {
          console.error(
            "[Recommendations] Failed to load irrigation records:",
            error
          );

          this.irrigationRecords = [];

          this.cdr.markForCheck();
        },
      })
    );
  }

  private loadPlots(): void {
    this.loading = true;
    this.error = false;

    this.cdr.markForCheck();

    this.subscriptions.add(
      this.plotStore.loadPlots().subscribe({
        next: (plots) => {
          this.plots = [...plots];

          this.updateUniquePlots();

          this.loading = false;
          this.error = false;

          this.refreshRecommendations();

          console.log(
            "[Recommendations] Plots loaded:",
            this.plots.length
          );

          this.cdr.markForCheck();
        },

        error: (error) => {
          console.error(
            "[Recommendations] Failed to load plots:",
            error
          );

          this.plots = [];
          this.filteredRecommendations = [];
          this.uniquePlots = [];

          this.loading = false;
          this.error = true;

          this.cdr.markForCheck();
        },
      })
    );
  }

  /**
   * تحديث قائمة الأراضي المستخدمة في الفلاتر.
   */
  private updateUniquePlots(): void {
    this.uniquePlots = this.plots
      .filter((plot) => plot.id !== undefined)
      .map((plot) => ({
        id: plot.id!,
        name: plot.name,
      }));
  }

  /**
   * طلب مزامنة جديدة (بعد تحميل الأراضي أو وصول بيانات طقس).
   */
  private refreshRecommendations(): void {
    if (this.loading || this.error) {
      return;
    }

    this.syncRequests.next();
  }

  updateFilteredRecommendations(): void {
    this.filteredRecommendations = this.recommendations.filter(
      (recommendation) => {
        const cityMatches =
          this.selectedCity === "all" ||
          recommendation.cityId === this.selectedCity;

        const plotMatches =
          this.selectedPlot === "all" ||
          String(recommendation.plotId) === this.selectedPlot;

        const typeMatches =
          this.selectedType === "all" ||
          recommendation.type === this.selectedType;

        const priorityMatches =
          this.selectedPriority === "all" ||
          recommendation.priority === this.selectedPriority;

        const statusMatches =
          this.selectedStatus === "all" ||
          (this.selectedStatus === "active"
            ? recommendation.status !== "EXPIRED"
            : recommendation.status === this.selectedStatus);

        return (
          cityMatches &&
          plotMatches &&
          typeMatches &&
          priorityMatches &&
          statusMatches
        );
      }
    );

    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.syncRequests.complete();
  }

  get pendingCount(): number {
    return this.recommendations.filter(
      (item) => item.status === "PENDING"
    ).length;
  }

  get highPriorityCount(): number {
    return this.recommendations.filter(
      (item) =>
        item.status === "PENDING" &&
        item.priority === "HIGH"
    ).length;
  }

  get appliedCount(): number {
    return this.recommendations.filter(
      (item) => item.status === "APPLIED"
    ).length;
  }

  get totalPlotsCount(): number {
    return this.plots.length;
  }

  /**
   * إرجاع سجلات الري المرتبطة بتوصية محددة فقط.
   * لا يتم إظهار السجلات اليدوية أو سجلات التوصيات الأخرى.
   */
  getLinkedIrrigationRecords(
    recommendation: Recommendation
  ): IrrigationRecord[] {
    return this.irrigationRecords
      .filter(
        (record) =>
          record.source === "RECOMMENDATION" &&
          record.recommendationId != null &&
          String(record.recommendationId) ===
            String(recommendation.id)
      )
      .sort(
        (a, b) =>
          new Date(b.irrigationDate).getTime() -
          new Date(a.irrigationDate).getTime()
      );
  }

  /**
   * عدد عمليات الري المرتبطة بالتوصية.
   */
  getLinkedIrrigationCount(
    recommendation: Recommendation
  ): number {
    return this.getLinkedIrrigationRecords(recommendation).length;
  }

  /**
   * إجمالي المياه المستعملة في عمليات الري المرتبطة بالتوصية.
   */
  getLinkedWaterTotal(
    recommendation: Recommendation
  ): number {
    return this.getLinkedIrrigationRecords(recommendation)
      .reduce(
        (total, record) =>
          total + Number(record.waterAmountLiters || 0),
        0
      );
  }

  /**
   * فتح أو إغلاق سجل الري الخاص بتوصية.
   */
  toggleIrrigationHistory(
    recommendation: Recommendation
  ): void {
    const recommendationId = String(recommendation.id);

    if (
      this.expandedIrrigationHistories.has(recommendationId)
    ) {
      this.expandedIrrigationHistories.delete(recommendationId);
    } else {
      this.expandedIrrigationHistories.add(recommendationId);
    }

    this.cdr.markForCheck();
  }

  /**
   * التحقق مما إذا كان سجل الري مفتوحاً.
   */
  isIrrigationHistoryExpanded(
    recommendation: Recommendation
  ): boolean {
    return this.expandedIrrigationHistories.has(
      String(recommendation.id)
    );
  }

  /**
   * تحديث الحالة في Backend أولاً.
   * الخدمة تدمج الرد في القائمة المحفوظة، والاشتراك يحدّث العرض.
   */
  private changeRecommendationStatus(
    recommendation: Recommendation,
    status: UserRecommendationStatus
  ): void {
    if (recommendation.status === "EXPIRED") {
      return;
    }

    this.subscriptions.add(
      this.recommendationsService
        .updateStatus(recommendation.id, status)
        .subscribe({
          next: (updatedRecommendation) => {
            console.log(
              "[Recommendations] Status updated:",
              updatedRecommendation.id,
              updatedRecommendation.status
            );
          },

          error: (error) => {
            console.error(
              "[Recommendations] Failed to update status:",
              error
            );
          },
        })
    );
  }

  applyRecommendation(recommendation: Recommendation): void {
    this.changeRecommendationStatus(
      recommendation,
      "APPLIED"
    );
  }

  dismissRecommendation(recommendation: Recommendation): void {
    this.changeRecommendationStatus(
      recommendation,
      "DISMISSED"
    );
  }

  restoreRecommendation(recommendation: Recommendation): void {
    this.changeRecommendationStatus(
      recommendation,
      "PENDING"
    );
  }

  /**
   * الانتقال إلى صفحة الري مع تمرير الأرض والتوصية.
   */
  goToIrrigation(recommendation: Recommendation): void {
    if (recommendation.status === "EXPIRED") {
      return;
    }

    this.router.navigate(["/irrigation"], {
      queryParams: {
        plotId: recommendation.plotId,
        recommendationId: recommendation.id,
      },
    });
  }

  // ─── Figma POURQUOI? detail panel ──────────────────────────────────────────

  /**
   * Returns 3 color-coded reason rows for the POURQUOI? section
   * derived from the recommendation's weather data and type.
   */
  getPourquoiReasons(rec: Recommendation): { color: 'danger' | 'warn' | 'info'; icon: string; text: string }[] {
    const reasons: { color: 'danger' | 'warn' | 'info'; icon: string; text: string }[] = [];

    if (rec.temperatureC > 36) {
      reasons.push({ color: 'danger', icon: 'thermometer', text: `Température critique : ${rec.temperatureC}°C — stress thermique probable` });
    } else if (rec.temperatureC > 30) {
      reasons.push({ color: 'warn', icon: 'sun', text: `Température élevée : ${rec.temperatureC}°C — surveiller l'évaporation` });
    }

    if (rec.humidityPercent < 35) {
      reasons.push({ color: 'danger', icon: 'drop', text: `Humidité faible : ${rec.humidityPercent}% — risque de déficit hydrique` });
    } else if (rec.humidityPercent < 55) {
      reasons.push({ color: 'warn', icon: 'drop', text: `Humidité modérée : ${rec.humidityPercent}% — maintenir l'irrigation` });
    } else {
      reasons.push({ color: 'info', icon: 'drop', text: `Humidité favorable : ${rec.humidityPercent}%` });
    }

    if (rec.windSpeedKmh > 30) {
      reasons.push({ color: 'warn', icon: 'wind', text: `Vent fort : ${rec.windSpeedKmh} km/h — éviter l'irrigation par aspersion` });
    } else if (rec.evaporationMm > 6) {
      reasons.push({ color: 'warn', icon: 'chart', text: `Évaporation élevée : ${rec.evaporationMm} mm/j — besoins accrus` });
    } else {
      reasons.push({ color: 'info', icon: 'plant', text: `Stade cultural : ${rec.growthStage || 'non précisé'} — recommandation adaptée` });
    }

    return reasons.slice(0, 3);
  }

  /**
   * Estimates volume to add (L) and crop yield protected (%) for the detail metrics
   */
  getDetailMetrics(rec: Recommendation): { volumeL: string; rendement: string } {
    // Rough estimate: plot area unknown here, use type-based heuristics
    const baseVol = rec.priority === 'HIGH' ? 1200 : rec.priority === 'MEDIUM' ? 700 : 350;
    const tempFactor = rec.temperatureC > 35 ? 1.4 : rec.temperatureC > 28 ? 1.15 : 1.0;
    const volume = Math.round(baseVol * tempFactor / 10) * 10;
    const rendement = rec.priority === 'HIGH' ? '85–95%' : rec.priority === 'MEDIUM' ? '70–80%' : '60–70%';
    return { volumeL: volume.toLocaleString() + ' L', rendement };
  }

  resetFilters(): void {
    this.selectedCity = "all";
    this.selectedPlot = "all";
    this.selectedType = "all";
    this.selectedPriority = "all";
    this.selectedStatus = "active";

    this.updateFilteredRecommendations();
  }

  getTypeTranslation(type: RecommendationType): string {
    return `RECOMMENDATIONS_PAGE.TYPES.${type}`;
  }

  getPriorityTranslation(
    priority: RecommendationPriority
  ): string {
    return `RECOMMENDATIONS_PAGE.PRIORITIES.${priority}`;
  }

  getStatusTranslation(
    status: RecommendationStatus
  ): string {
    return `RECOMMENDATIONS_PAGE.STATUSES.${status}`;
  }

  getPriorityClass(priority: RecommendationPriority): string {
    return priority.toLowerCase();
  }

  getStatusClass(status: RecommendationStatus): string {
    return status.toLowerCase();
  }

  getIconSvg(key: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(SVG_ICONS[key] ?? "");
  }

  getTypeIcon(type: RecommendationType): string {
    const icons: Record<RecommendationType, string> = {
      HEAT: "heat",
      WIND: "wind",
      RAIN: "rain",
      CROP: "crop",
    };

    return icons[type];
  }

  getCropTranslationKey(crop: string): string {
    return cropTranslationKey(crop);
  }
}