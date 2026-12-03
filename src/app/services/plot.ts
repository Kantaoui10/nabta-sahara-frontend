import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Observable } from "rxjs";
import { Plot } from "../models/plot.model";

@Injectable({ providedIn: "root" })
export class PlotService {
  private http = inject(HttpClient);

  private readonly apiUrl = "/api/plots";

  getAllPlots(): Observable<Plot[]> {
    return this.http.get<Plot[]>(this.apiUrl);
  }

  getPlotById(id: number): Observable<Plot> {
    return this.http.get<Plot>(`${this.apiUrl}/${id}`);
  }

  createPlot(plot: Omit<Plot, "id">): Observable<Plot> {
    return this.http.post<Plot>(this.apiUrl, plot);
  }

  updatePlot(id: number, plot: Omit<Plot, "id">): Observable<Plot> {
    return this.http.put<Plot>(`${this.apiUrl}/${id}`, plot);
  }

  deletePlot(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}