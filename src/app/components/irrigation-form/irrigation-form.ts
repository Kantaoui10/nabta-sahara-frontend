
import {
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute } from "@angular/router";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { Subscription } from "rxjs";

import { Plot } from "../../models/plot.model";
import {
  IrrigationRecord,
  CreateIrrigationRecord,
} from "../../models/irrigation-record.model";

import { PlotStore } from "../../services/plot-store";
import { IrrigationRecordService } from "../../services/irrigation-record";
import { RecommendationsService } from "../../services/recommendations";
import { toCanonicalCropValue } from "../../utils/crop";
import { SVG_ICONS } from "../../shared/svg-icons";

import {
  IrrigationRequest,
  IrrigationResult,
  IrrigationService,
} from "../../services/irrigation";

@Component({
  selector: "app-irrigation-form",
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: "./irrigation-form.html",
  styleUrl: "./irrigation-form.css",
})
export class IrrigationForm implements OnInit, OnDestroy {
  private readonly plotStore = inject(PlotStore);
  private readonly irrigationService = inject(IrrigationService);
  private readonly irrigationRecordService = inject(IrrigationRecordService);
  private readonly recommendationsService = inject(RecommendationsService);
  private readonly route = inject(ActivatedRoute);
  private readonly translate = inject(TranslateService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly sanitizer = inject(DomSanitizer);

  private readonly subscriptions = new Subscription();

  /**
   * معرّف التوصية التي تم الانتقال منها إلى صفحة الري.
   * يبقى الربط صالحاً فقط للأرض المرتبطة بالتوصية.
   */
  recommendationId: string | null = null;
  private recommendationPlotId: string | null = null;

  readonly units = {
    duration: "IRRIGATION_PAGE.RECORD.MINUTES",
    water: "L",
    area: "m²",
  };

  plots: Plot[] = [];
  records: IrrigationRecord[] = [];

  selectedPlotId = "";
  dataMode: "saved" | "manual" = "saved";

  result: IrrigationResult | null = null;
  calculationHistory: IrrigationResult[] = [];
  isCalculating = false;
  estimateError = "";

  recordDate = this.getTodayDate();
  recordTime = this.getCurrentTime();
  recordDurationMinutes: number | null = null;
  recordWaterAmountLiters: number | null = null;
  recordIrrigationMethod = "";
  recordNotes = "";

  recordMessage = "";
  recordMessageType: "success" | "error" | "" = "";

  form: IrrigationRequest = this.createEmptyForm();

  readonly cropOptions = [
    { value: "Wheat", key: "PLOTS_PAGE.CROPS.WHEAT" },
    { value: "Dates", key: "PLOTS_PAGE.CROPS.DATES" },
    { value: "Tomato", key: "PLOTS_PAGE.CROPS.TOMATO" },
  ];

  readonly soilOptions = [
    { value: "Sandy", key: "PLOTS_PAGE.SOILS.SANDY" },
    { value: "Clay", key: "PLOTS_PAGE.SOILS.CLAY" },
    { value: "Loamy", key: "PLOTS_PAGE.SOILS.LOAMY" },
    { value: "Sandy Loam", key: "PLOTS_PAGE.SOILS.SANDY_LOAM" },
  ];

  readonly irrigationOptions = [
    { value: "Drip", key: "PLOTS_PAGE.IRRIGATION_TYPES.DRIP" },
    { value: "Sprinkler", key: "PLOTS_PAGE.IRRIGATION_TYPES.SPRINKLER" },
    { value: "Surface", key: "PLOTS_PAGE.IRRIGATION_TYPES.SURFACE" },
  ];

  ngOnInit(): void {
    // قراءة بيانات التوصية والأرض من الرابط.
    const queryPlotId =
      this.route.snapshot.queryParamMap.get("plotId");

    const queryRecommendationId =
      this.route.snapshot.queryParamMap.get("recommendationId");

    if (queryPlotId && queryRecommendationId) {
      this.recommendationPlotId = queryPlotId;
      this.recommendationId = queryRecommendationId;
    }

    this.subscriptions.add(
      this.plotStore.plots$.subscribe((plots) => {
        this.plots = plots;

        if (this.plots.length === 0) {
          this.dataMode = "manual";
          this.cdr.detectChanges();
          return;
        }

        if (queryPlotId && !this.selectedPlotId) {
          const plotExists = this.plots.some(
            (plot) => String(plot.id) === queryPlotId,
          );

          if (plotExists) {
            this.dataMode = "saved";
            this.selectPlot(queryPlotId);
          } else {
            this.clearRecommendationContext();
          }
        }

        this.cdr.detectChanges();
      }),
    );

    if (this.plotStore.getPlots().length === 0) {
      this.subscriptions.add(
        this.plotStore.loadPlots().subscribe({
          error: (error) => {
            console.error("Failed to load plots:", error);
          },
        }),
      );
    }

    this.subscriptions.add(
      this.irrigationRecordService.records$.subscribe((records) => {
        this.records = records;
        this.cdr.detectChanges();
      }),
    );

    this.subscriptions.add(
      this.irrigationRecordService.loadRecords().subscribe({
        error: (error) => {
          console.error("Failed to load irrigation records:", error);
          this.showRecordError("IRRIGATION_PAGE.RECORD.LOAD_ERROR");
          this.cdr.detectChanges();
        },
      }),
    );
  }

  get selectedPlot(): Plot | undefined {
    return this.plots.find((plot) => String(plot.id) === this.selectedPlotId);
  }

  get selectedPlotIdAsNumber(): number | null {
    const id = Number(this.selectedPlotId);

    return Number.isInteger(id) && id > 0 ? id : null;
  }

  /**
   * هل عملية الري الحالية مرتبطة بتوصية؟
   */
  get isRecommendationIrrigation(): boolean {
    return (
      !!this.recommendationId &&
      !!this.recommendationPlotId &&
      this.recommendationPlotId === this.selectedPlotId
    );
  }

  get recordsForSelectedPlot(): IrrigationRecord[] {
    const plotId = this.selectedPlotIdAsNumber;

    if (plotId === null) {
      return this.records;
    }

    return this.records.filter((record) => Number(record.plotId) === plotId);
  }

  // ─── Figma two-column layout helpers ───────────────────────────────────────

  /** FAO-56 component breakdown for the left-column detail panel */
  get faoBreakdown(): { label: string; value: string; icon: string }[] {
    if (!this.result) return [];
    const eto = this.result.baseMmPerDay;
    // Simple FAO-56 approximations from baseMmPerDay
    const kc = this.form.crop === 'Wheat' ? 1.05 : this.form.crop === 'Dates' ? 0.9 : 1.15;
    const ks = this.form.humidityPercent > 60 ? 1.0 : this.form.humidityPercent > 40 ? 0.85 : 0.65;
    return [
      { label: 'ETo', value: eto.toFixed(2) + ' mm/j', icon: 'sun' },
      { label: 'Kc', value: kc.toFixed(2), icon: 'plant' },
      { label: 'Ks', value: ks.toFixed(2), icon: 'drop' },
      { label: 'ETc', value: (eto * kc * ks).toFixed(2) + ' mm/j', icon: 'chart' },
    ];
  }

  /** Gauge fill percentage capped at 100 */
  get gaugeFillPercent(): number {
    if (!this.result) return 0;
    return Math.min(100, Math.round(this.result.estimatedLitersPerDay / 2000 * 100));
  }

  /** Planning du jour — today's records sorted by time */
  get todaySchedule(): { time: string; plot: string; volume: string; duration: string; method: string }[] {
    const today = this.getTodayDate();
    return this.records
      .filter(r => r.irrigationDate && r.irrigationDate.startsWith(today))
      .sort((a, b) => a.irrigationDate.localeCompare(b.irrigationDate))
      .map(r => ({
        time: r.irrigationDate.length > 10 ? r.irrigationDate.substring(11, 16) : '—',
        plot: r.plotName,
        volume: r.waterAmountLiters.toLocaleString() + ' L',
        duration: r.durationMinutes + ' min',
        method: r.irrigationMethod,
      }));
  }

  /** Next upcoming irrigation (first record after now on today's schedule) */
  get nextIrrigation(): string {
    const today = this.todaySchedule;
    return today.length > 0 ? today[0].plot + ' à ' + today[0].time : '—';
  }

  /** Estimate the total water for today's plan */
  get todayTotalVolume(): string {
    const today = this.getTodayDate();
    const total = this.records
      .filter(r => r.irrigationDate && r.irrigationDate.startsWith(today))
      .reduce((sum, r) => sum + r.waterAmountLiters, 0);
    return total > 0 ? total.toLocaleString() + ' L' : '0 L';
  }

  selectPlot(plotId: string): void {
    // إلغاء ربط التوصية إذا اختار المستخدم أرضاً مختلفة.
    if (
      this.recommendationPlotId &&
      this.recommendationPlotId !== plotId
    ) {
      this.clearRecommendationContext();
    }

    this.selectedPlotId = plotId;
    this.result = null;
    this.estimateError = "";
    this.clearRecordMessage();

    const plot = this.selectedPlot;

    if (!plot) {
      return;
    }

    this.form = {
      crop: toCanonicalCropValue(plot.crop),
      areaM2: plot.areaM2,
      temperatureC: plot.temperatureC,
      humidityPercent: 50,
      soil: plot.soil,
      irrigation: plot.irrigation,
    };

    this.recordIrrigationMethod = plot.irrigation;
  }

  switchToManual(): void {
    this.dataMode = "manual";
    this.selectedPlotId = "";
    this.clearRecommendationContext();

    this.form = this.createEmptyForm();
    this.result = null;
    this.estimateError = "";
    this.clearRecordMessage();
  }

  switchToSaved(): void {
    if (this.plots.length === 0) {
      return;
    }

    this.dataMode = "saved";
    this.result = null;
    this.estimateError = "";
    this.clearRecordMessage();
  }

  calculate(): void {
    if (!this.isFormValid() || this.isCalculating) {
      return;
    }

    this.isCalculating = true;
    this.estimateError = "";

    const payload: IrrigationRequest = {
      ...this.form,
      areaM2: Number(this.form.areaM2),
      temperatureC: Number(this.form.temperatureC),
      humidityPercent: Number(this.form.humidityPercent),
    };

    this.subscriptions.add(
      this.irrigationService.estimateIrrigation(payload).subscribe({
        next: (estimateResult) => {
          this.result = estimateResult;
          this.calculationHistory = [
            estimateResult,
            ...this.calculationHistory,
          ].slice(0, 5);
          this.isCalculating = false;
          this.cdr.detectChanges();
        },
        error: (error) => {
          console.error("Failed to estimate irrigation:", error);
          this.estimateError = "IRRIGATION_PAGE.FORM.ESTIMATE_ERROR";
          this.isCalculating = false;
          this.cdr.detectChanges();
        },
      }),
    );
  }

  resetForm(): void {
    this.result = null;
    this.estimateError = "";

    if (this.dataMode === "saved" && this.selectedPlotId) {
      this.selectPlot(this.selectedPlotId);
    } else {
      this.form = this.createEmptyForm();
    }
  }

  isFormValid(): boolean {
    return (
      !!this.form.crop &&
      !!this.form.soil &&
      !!this.form.irrigation &&
      Number(this.form.areaM2) > 0 &&
      Number(this.form.temperatureC) >= -10 &&
      Number(this.form.temperatureC) <= 60 &&
      Number(this.form.humidityPercent) >= 0 &&
      Number(this.form.humidityPercent) <= 100
    );
  }

  /**
   * تسجيل عملية ري فعلية.
   * لا يتم استدعاء هذه الدالة من calculate().
   */
  saveIrrigationRecord(): void {
    this.clearRecordMessage();

    const plot = this.selectedPlot;
    const plotId = this.selectedPlotIdAsNumber;

    if (this.dataMode !== "saved" || !plot || plotId === null) {
      this.showRecordError("IRRIGATION_PAGE.RECORD.ERROR_SELECT_PLOT");
      return;
    }

    if (!this.recordDate || !this.recordTime) {
      this.showRecordError("IRRIGATION_PAGE.RECORD.ERROR_DATE");
      return;
    }

    const duration = Number(this.recordDurationMinutes);
    const waterAmount = Number(this.recordWaterAmountLiters);

    if (!Number.isInteger(duration) || duration <= 0) {
      this.showRecordError("IRRIGATION_PAGE.RECORD.ERROR_DURATION");
      return;
    }

    if (!Number.isFinite(waterAmount) || waterAmount <= 0) {
      this.showRecordError("IRRIGATION_PAGE.RECORD.ERROR_WATER_AMOUNT");
      return;
    }

    if (!this.recordIrrigationMethod.trim()) {
      this.showRecordError("IRRIGATION_PAGE.RECORD.ERROR_METHOD");
      return;
    }

    const irrigationDate = new Date(`${this.recordDate}T${this.recordTime}`);

    if (Number.isNaN(irrigationDate.getTime())) {
      this.showRecordError("IRRIGATION_PAGE.RECORD.ERROR_DATE");
      return;
    }

    const trimmedNotes = this.recordNotes.trim();

    // نربط السجل بالتوصية فقط إذا كانت تخص الأرض المحددة حالياً.
    const linkedRecommendationId = this.isRecommendationIrrigation
      ? this.recommendationId
      : null;

    const recordData: CreateIrrigationRecord = {
      plotId,
      irrigationDate: irrigationDate.toISOString(),
      durationMinutes: duration,
      waterAmountLiters: waterAmount,
      irrigationMethod: this.recordIrrigationMethod,
      source: linkedRecommendationId ? "RECOMMENDATION" : "MANUAL",
      recommendationId: linkedRecommendationId,
      notes: trimmedNotes ? trimmedNotes : null,
    };

    this.subscriptions.add(
      this.irrigationRecordService.addRecord(recordData).subscribe({
        next: (createdRecord) => {
          // تم حفظ سجل الري بنجاح.
          this.recordMessageType = "success";
          this.recordMessage = "IRRIGATION_PAGE.RECORD.SAVE_SUCCESS";

          this.recordDurationMinutes = null;
          this.recordWaterAmountLiters = null;
          this.recordNotes = "";

          this.recordDate = this.getTodayDate();
          this.recordTime = this.getCurrentTime();

          if (
            createdRecord &&
            !this.records.some((r) => r.id === createdRecord.id)
          ) {
            this.records = [createdRecord, ...this.records];
          }

          this.cdr.detectChanges();

          // إذا كان السجل مرتبطاً بتوصية، نحدّث حالتها بعد نجاح حفظ السجل.
          if (linkedRecommendationId) {
            this.subscriptions.add(
              this.recommendationsService
                .updateStatus(linkedRecommendationId, "APPLIED")
                .subscribe({
                  error: (error) => {
                    console.error(
                      "Irrigation record was saved, but recommendation status update failed:",
                      error,
                    );
                  },
                }),
            );
          }

          this.subscriptions.add(
            this.irrigationRecordService.loadRecords().subscribe({
              next: () => this.cdr.detectChanges(),
            }),
          );
        },
        error: (error) => {
          console.error("Failed to save irrigation record:", error);
          this.showRecordError("IRRIGATION_PAGE.RECORD.SAVE_ERROR");
          this.cdr.detectChanges();
        },
      }),
    );
  }

  recordToDelete: IrrigationRecord | null = null;
  deletingRecord = false;

  get currentLang(): string {
    const rawLang =
      typeof this.translate.currentLang === "function"
        ? this.translate.currentLang()
        : (this.translate.currentLang as unknown as string) ||
          document?.documentElement?.lang ||
          "ar";
    const active = String(rawLang || "ar").toLowerCase();
    if (active.startsWith("fr")) return "fr";
    if (active.startsWith("en")) return "en";
    return "ar";
  }

  get isRtlLayout(): boolean {
    return this.currentLang === "ar";
  }

  getIconSvg(key: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(SVG_ICONS[key] ?? "");
  }

  deleteModalText(key: "title" | "warning" | "question" | "confirm" | "cancel" | "deleting"): string {
    const dict: Record<string, Record<"ar" | "fr" | "en", string>> = {
      title: {
        ar: "تأكيد حذف سجل الري",
        fr: "Confirmer la suppression",
        en: "Confirm Record Deletion",
      },
      warning: {
        ar: "لا يمكن التراجع عن هذا الإجراء بعد التنفيذ.",
        fr: "Cette action est irréversible.",
        en: "This action cannot be undone.",
      },
      question: {
        ar: "هل أنت متأكد من حذف سجل الري الخاص بالأرض",
        fr: "Voulez-vous vraiment supprimer l'opération d'irrigation de",
        en: "Are you sure you want to delete the irrigation record for",
      },
      confirm: {
        ar: "تأكيد الحذف",
        fr: "Supprimer",
        en: "Delete",
      },
      cancel: {
        ar: "إلغاء",
        fr: "Annuler",
        en: "Cancel",
      },
      deleting: {
        ar: "جاري الحذف...",
        fr: "Suppression...",
        en: "Deleting...",
      },
    };
    const lang = this.currentLang as "ar" | "fr" | "en";
    return dict[key]?.[lang] ?? dict[key]["ar"];
  }

  requestDeleteIrrigationRecord(record: IrrigationRecord, event?: Event): void {
    event?.stopPropagation();
    if (record.id === undefined || this.deletingRecord) return;
    this.recordToDelete = record;
    this.cdr.detectChanges();
  }

  cancelDeleteIrrigationRecord(event?: Event): void {
    event?.stopPropagation();
    if (this.deletingRecord) return;
    this.recordToDelete = null;
    this.cdr.detectChanges();
  }

  confirmDeleteIrrigationRecord(event?: Event): void {
    event?.stopPropagation();
    const record = this.recordToDelete;
    if (!record || record.id === undefined || this.deletingRecord) return;

    const targetId = Number(record.id);
    this.deletingRecord = true;
    this.cdr.detectChanges();

    const finishSuccess = (): void => {
      this.records = this.records.filter((item) => Number(item.id) !== targetId);
      this.deletingRecord = false;
      this.recordToDelete = null;
      this.cdr.detectChanges();
    };

    const finishError = (): void => {
      this.deletingRecord = false;
      this.recordToDelete = null;
      this.showRecordError("IRRIGATION_PAGE.RECORD.DELETE_ERROR");
      this.cdr.detectChanges();
    };

    this.subscriptions.add(
      this.irrigationRecordService.deleteRecord(targetId).subscribe({
        next: () => finishSuccess(),
        error: (error) => {
          console.error("Failed to delete irrigation record:", error);
          finishError();
        },
      }),
    );
  }

  getPlotName(record: IrrigationRecord): string {
    return record.plotName || "—";
  }

  getRecordSourceKey(record: IrrigationRecord): string {
    return record.source === "RECOMMENDATION"
      ? "IRRIGATION_PAGE.RECORD.SOURCE_RECOMMENDATION"
      : "IRRIGATION_PAGE.RECORD.SOURCE_MANUAL";
  }

  getRecordMethodKey(method: string): string {
    const option = this.irrigationOptions.find((item) => item.value === method);

    return option?.key ?? "PLOTS_PAGE.OPTIONS.UNKNOWN";
  }

  private clearRecommendationContext(): void {
    this.recommendationId = null;
    this.recommendationPlotId = null;
  }

  private showRecordError(key: string): void {
    this.recordMessageType = "error";
    this.recordMessage = key;
  }

  private clearRecordMessage(): void {
    this.recordMessage = "";
    this.recordMessageType = "";
  }

  private getTodayDate(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  private getCurrentTime(): string {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");

    return `${hours}:${minutes}`;
  }

  private createEmptyForm(): IrrigationRequest {
    return {
      crop: "Wheat",
      areaM2: 1000,
      temperatureC: 25,
      humidityPercent: 50,
      soil: "Sandy",
      irrigation: "Drip",
    };
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }
}
