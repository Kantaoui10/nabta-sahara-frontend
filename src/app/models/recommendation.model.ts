export type RecommendationType = "HEAT" | "WIND" | "RAIN" | "CROP";

export type RecommendationPriority = "HIGH" | "MEDIUM" | "LOW";

// EXPIRED is assigned by the server only (outdated weather day or growth stage).
export type RecommendationStatus = "PENDING" | "APPLIED" | "DISMISSED" | "EXPIRED";

// Statuses the user is allowed to set.
export type UserRecommendationStatus = Exclude<RecommendationStatus, "EXPIRED">;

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

  // Present on recommendations returned by the server.
  createdAt?: string;
  updatedAt?: string;
}

export interface RecommendationFilter {
  cityId: string;
  plotId: string;
  type: string;
  priority: string;
  status: string;
}