
import { Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Observable } from "rxjs";

export interface IrrigationRequest {
  crop: string;
  areaM2: number;
  temperatureC: number;
  humidityPercent: number;
  soil: string;
  irrigation: string;
}

export interface IrrigationResult {
  estimatedLitersPerDay: number;
  baseMmPerDay: number;
  efficiency: number;
  recommendation: string;
  disclaimer: string;
}

@Injectable({
  providedIn: "root",
})
export class IrrigationService {
  private readonly apiUrl = "/api";

  constructor(private http: HttpClient) {}

  estimateIrrigation(request: IrrigationRequest): Observable<IrrigationResult> {
    return this.http.post<IrrigationResult>(
      `${this.apiUrl}/irrigation/estimate`,
      request,
    );
  }

  /**
   * Estimation pédagogique temporaire côté Frontend.
   * À remplacer par l'algorithme Spring Boot.
   */
  estimateDemo(request: IrrigationRequest): IrrigationResult {
    const cropNeeds: Record<string, number> = {
      Wheat: 4,
      Dates: 5,
      Tomato: 5.5,
    };

    const soilFactors: Record<string, number> = {
      Sandy: 1.1,
      Clay: 0.95,
      Loamy: 1,
      "Sandy Loam": 1.05,
    };

    const irrigationEfficiency: Record<string, number> = {
      Drip: 0.9,
      Sprinkler: 0.75,
      Surface: 0.6,
    };

    const cropBase = cropNeeds[request.crop] ?? 4.5;
    const soilFactor = soilFactors[request.soil] ?? 1;
    const efficiency = irrigationEfficiency[request.irrigation] ?? 0.7;

    const temperatureFactor = Math.max(
      0.8,
      Math.min(1.4, 1 + (request.temperatureC - 25) * 0.02),
    );

    const humidityFactor = Math.max(
      0.75,
      Math.min(1.15, 1.1 - request.humidityPercent * 0.005),
    );

    const baseMmPerDay =
      cropBase * soilFactor * temperatureFactor * humidityFactor;

    // 1 mm d'eau sur 1 m² = 1 litre.
    // Le volume est ajusté selon l'efficacité indicative du système.
    const estimatedLitersPerDay = (request.areaM2 * baseMmPerDay) / efficiency;

    let recommendation = "IRRIGATION_PAGE.RESULT.NORMAL";

    if (baseMmPerDay >= 6) {
      recommendation = "IRRIGATION_PAGE.RESULT.HIGH";
    } else if (baseMmPerDay <= 3) {
      recommendation = "IRRIGATION_PAGE.RESULT.LOW";
    }

    return {
      estimatedLitersPerDay: Math.round(estimatedLitersPerDay),
      baseMmPerDay: Number(baseMmPerDay.toFixed(2)),
      efficiency,
      recommendation,
      disclaimer: "IRRIGATION_PAGE.RESULT.DISCLAIMER",
    };
  }
}
