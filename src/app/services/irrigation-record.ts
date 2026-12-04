import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { BehaviorSubject, Observable, tap } from "rxjs";

import {
  CreateIrrigationRecord,
  IrrigationRecord,
} from "../models/irrigation-record.model";

import { AuthService } from "./auth";

export interface IrrigationUsageSummary {
  totalWaterLiters: number;
  totalOperations: number;
  totalDurationMinutes: number;
}

export interface IrrigationSourceStatistics extends IrrigationUsageSummary {
  source: "MANUAL" | "RECOMMENDATION";
}

export interface PlotIrrigationStatistics extends IrrigationUsageSummary {
  plotId: number;
  plotName: string;
}

@Injectable({
  providedIn: "root",
})
export class IrrigationRecordService {
  private readonly apiUrl = "/api/irrigation-records";

  private readonly authService = inject(AuthService);

  private readonly recordsSubject = new BehaviorSubject<IrrigationRecord[]>([]);

  readonly records$ = this.recordsSubject.asObservable();

  // Incremented on every reset; responses from an older session are ignored.
  private sessionEpoch = 0;

  constructor(private readonly http: HttpClient) {
    this.authService.sessionChanged$.subscribe(() => this.reset());
  }

  // تفريغ السجلات المحفوظة في الذاكرة (يُستدعى تلقائياً عند تغيّر المستخدم)
  reset(): void {
    this.sessionEpoch++;
    this.recordsSubject.next([]);
  }

  // تحميل جميع سجلات الري من قاعدة البيانات
  loadRecords(): Observable<IrrigationRecord[]> {
    const epoch = this.sessionEpoch;

    return this.http.get<IrrigationRecord[]>(this.apiUrl).pipe(
      tap((records) => {
        if (epoch === this.sessionEpoch) {
          this.recordsSubject.next(records);
        }
      }),
    );
  }

  // جلب نسخة من السجلات الموجودة حالياً في الذاكرة
  getRecords(): IrrigationRecord[] {
    return [...this.recordsSubject.value];
  }

  // إزالة السجلات المكررة بالاعتماد على المعرف
  getUniqueRecords(): IrrigationRecord[] {
    const uniqueRecords = new Map<number, IrrigationRecord>();

    for (const record of this.recordsSubject.value) {
      if (
        record &&
        Number.isFinite(record.id) &&
        !uniqueRecords.has(record.id)
      ) {
        uniqueRecords.set(record.id, record);
      }
    }

    return Array.from(uniqueRecords.values());
  }

  // إضافة سجل ري جديد
  addRecord(data: CreateIrrigationRecord): Observable<IrrigationRecord> {
    const epoch = this.sessionEpoch;

    return this.http.post<IrrigationRecord>(this.apiUrl, data).pipe(
      tap((newRecord) => {
        if (epoch !== this.sessionEpoch) return;

        this.recordsSubject.next([
          newRecord,
          ...this.recordsSubject.value.filter(
            (record) => record.id !== newRecord.id,
          ),
        ]);
      }),
    );
  }

  // حذف سجل ري
  deleteRecord(recordId: number): Observable<void> {
    const epoch = this.sessionEpoch;

    return this.http.delete<void>(`${this.apiUrl}/${recordId}`).pipe(
      tap(() => {
        if (epoch !== this.sessionEpoch) return;

        const updatedRecords = this.recordsSubject.value.filter(
          (record) => record.id !== recordId,
        );

        this.recordsSubject.next(updatedRecords);
      }),
    );
  }

  private calculateSummary(
    records: IrrigationRecord[],
  ): IrrigationUsageSummary {
    return records.reduce(
      (summary, record) => ({
        totalWaterLiters:
          summary.totalWaterLiters +
          this.getValidNumber(record.waterAmountLiters),

        totalOperations: summary.totalOperations + 1,

        totalDurationMinutes:
          summary.totalDurationMinutes +
          this.getValidNumber(record.durationMinutes),
      }),
      {
        totalWaterLiters: 0,
        totalOperations: 0,
        totalDurationMinutes: 0,
      },
    );
  }

  private getValidNumber(value: number): number {
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  // الملخص العام لاستهلاك المياه
  getWaterUsageSummary(): IrrigationUsageSummary {
    return this.calculateSummary(this.getUniqueRecords());
  }

  // إحصائيات الري اليدوي
  getManualUsageStatistics(): IrrigationSourceStatistics {
    const records = this.getUniqueRecords().filter(
      (record) => record.source === "MANUAL",
    );

    return {
      source: "MANUAL",
      ...this.calculateSummary(records),
    };
  }

  // إحصائيات جميع سجلات الري الناتجة عن التوصيات
  getRecommendationUsageStatistics(): IrrigationSourceStatistics {
    const records = this.getUniqueRecords().filter(
      (record) => record.source === "RECOMMENDATION",
    );

    return {
      source: "RECOMMENDATION",
      ...this.calculateSummary(records),
    };
  }

  // إحصائيات سجلات التوصيات المرتبطة بمعرف توصية فعلي
  getLinkedRecommendationUsageStatistics(): IrrigationUsageSummary {
    const records = this.getUniqueRecords().filter(
      (record) =>
        record.source === "RECOMMENDATION" &&
        record.recommendationId != null &&
        String(record.recommendationId).trim().length > 0,
    );

    return this.calculateSummary(records);
  }

  // استهلاك المياه لكل أرض مع عدد العمليات ومدتها
  getUsageStatisticsByPlot(): PlotIrrigationStatistics[] {
    const groupedRecords = new Map<number, IrrigationRecord[]>();

    for (const record of this.getUniqueRecords()) {
      if (!Number.isFinite(record.plotId)) {
        continue;
      }

      const existingRecords = groupedRecords.get(record.plotId) ?? [];
      existingRecords.push(record);
      groupedRecords.set(record.plotId, existingRecords);
    }

    return Array.from(groupedRecords.entries()).map(
      ([plotId, records]) => ({
        plotId,
        plotName: records[0]?.plotName || `Plot ${plotId}`,
        ...this.calculateSummary(records),
      }),
    );
  }

  // مجموع استهلاك المياه باللتر
  getTotalWaterLiters(): number {
    return this.getWaterUsageSummary().totalWaterLiters;
  }

  // مجموع استهلاك المياه بالمتر المكعب
  getTotalWaterM3(): number {
    return this.getTotalWaterLiters() / 1000;
  }

  // استهلاك المياه لأرض محددة
  getWaterUsageByPlot(plotId: number): number {
    return this.getUniqueRecords()
      .filter((record) => record.plotId === plotId)
      .reduce(
        (total, record) =>
          total + this.getValidNumber(record.waterAmountLiters),
        0,
      );
  }

  // استهلاك المياه خلال فترة زمنية
  getWaterUsageBetween(startDate: Date, endDate: Date): number {
    const start = startDate.getTime();
    const end = endDate.getTime();

    if (Number.isNaN(start) || Number.isNaN(end) || start > end) {
      return 0;
    }

    return this.getUniqueRecords()
      .filter((record) => {
        const recordDate = new Date(record.irrigationDate).getTime();

        return (
          !Number.isNaN(recordDate) &&
          recordDate >= start &&
          recordDate <= end
        );
      })
      .reduce(
        (total, record) =>
          total + this.getValidNumber(record.waterAmountLiters),
        0,
      );
  }
}