import { Injectable, inject } from "@angular/core";
import { BehaviorSubject, Observable, tap } from "rxjs";
import { Plot } from "../models/plot.model";
import { PlotService } from "./plot";

@Injectable({ providedIn: "root" })
export class PlotStore {
  private plotService = inject(PlotService);

  private readonly plotsSubject = new BehaviorSubject<Plot[]>([]);

  readonly plots$ = this.plotsSubject.asObservable();

  loadPlots(): Observable<Plot[]> {
    return this.plotService.getAllPlots().pipe(
      tap((plots) => this.plotsSubject.next(plots))
    );
  }

  getPlots(): Plot[] {
    return this.plotsSubject.value;
  }

  setPlots(plots: Plot[]): void {
    this.plotsSubject.next([...plots]);
  }

  addPlot(plot: Omit<Plot, "id">): Observable<Plot> {
    return this.plotService.createPlot(plot).pipe(
      tap((createdPlot) => {
        this.plotsSubject.next([
          ...this.plotsSubject.value,
          createdPlot,
        ]);
      })
    );
  }

  updatePlot(
    id: number,
    plot: Omit<Plot, "id">
  ): Observable<Plot> {
    return this.plotService.updatePlot(id, plot).pipe(
      tap((updatedPlot) => {
        const updatedPlots = this.plotsSubject.value.map((currentPlot) =>
          currentPlot.id === id ? updatedPlot : currentPlot
        );

        this.plotsSubject.next(updatedPlots);
      })
    );
  }

  deletePlot(id: number): Observable<void> {
    return this.plotService.deletePlot(id).pipe(
      tap(() => {
        this.plotsSubject.next(
          this.plotsSubject.value.filter((plot) => plot.id !== id)
        );
      })
    );
  }

  getPlotById(id: number): Plot | undefined {
    return this.plotsSubject.value.find((plot) => plot.id === id);
  }
}