
export type RecommendationType = "HEAT" | "WIND" | "RAIN" | "CROP";

export type RecommendationPriority = "HIGH" | "MEDIUM" | "LOW";

export type RecommendationStatus = "PENDING" | "APPLIED" | "DISMISSED";

export interface Recommendation {
  // ID الحقيقي للسجل في قاعدة البيانات بعد المزامنة
  id: string;

  // مفتاح منع التكرار الذي يولّده Angular
  deduplicationKey?: string;

  plotId: number;
  plotName: string;
  region: string;
  cityId: string;
  cityNameKey: string;
  crop: string;
  growthStage?: string;

  type: RecommendationType;
  priority: RecommendationPriority;
  status: RecommendationStatus;

  titleKey: string;
  descriptionKey: string;
  actionKey: string;

  temperatureC: number;
  humidityPercent: number;
  windSpeedKmh: number;
  rainProbability: number;
  evaporationMm: number;
}

export interface RecommendationFilter {
  cityId: string;
  plotId: string;
  type: string;
  priority: string;
}
