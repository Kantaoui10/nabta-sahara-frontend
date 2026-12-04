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
}