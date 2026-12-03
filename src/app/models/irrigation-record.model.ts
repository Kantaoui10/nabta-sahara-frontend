export type IrrigationRecordSource = "MANUAL" | "RECOMMENDATION";

// البيانات التي يستقبلها Frontend من Backend
export interface IrrigationRecord {
  id: number;
  plotId: number;
  plotName: string;
  irrigationDate: string;
  durationMinutes: number;
  waterAmountLiters: number;
  irrigationMethod: string;
  source: IrrigationRecordSource;
  recommendationId?: string | null;
  notes?: string | null;
  createdAt: string;
}

// البيانات التي نرسلها إلى Backend عند إنشاء سجل
// لا نرسل plotName أو id أو createdAt
export interface CreateIrrigationRecord {
  plotId: number;
  irrigationDate: string;
  durationMinutes: number;
  waterAmountLiters: number;
  irrigationMethod: string;
  source: IrrigationRecordSource;
  recommendationId?: string | null;
  notes?: string | null;
}
