import { Injectable, inject } from "@angular/core";
import { BehaviorSubject, Observable, tap } from "rxjs";
import { Plot } from "../models/plot.model";
import { PlotService } from "./plot";
import { AuthService } from "./auth";

@Injectable({ providedIn: "root" })
export class PlotStore {
  private plotService = inject(PlotService);
  private authService = inject(AuthService);

  private readonly plotsSubject = new BehaviorSubject<Plot[]>([]);

  readonly plots$ = this.plotsSubject.asObservable();

  // Incremented on every reset; responses from an older session are ignored.
  private sessionEpoch = 0;

  constructor() {
    this.authService.sessionChanged$.subscribe(() => this.reset());
  }

  /** Clears all cached plots (called automatically when the user changes). */
  reset(): void {
    this.sessionEpoch++;
    this.plotsSubject.next([]);
  }

  loadPlots(): Observable<Plot[]> {
    const epoch = this.sessionEpoch;

    return this.plotService.getAllPlots().pipe(
      tap((plots) => {
        if (epoch === this.sessionEpoch) {
          this.plotsSubject.next(plots);
        }
      })
    );
  }

  getPlots(): Plot[] {
    return this.plotsSubject.value;
  }

  setPlots(plots: Plot[]): void {
    this.plotsSubject.next([...plots]);
  }

  addPlot(plot: Omit<Plot, "id">): Observable<Plot> {
    const epoch = this.sessionEpoch;

    return this.plotService.createPlot(plot).pipe(
      tap((createdPlot) => {
        if (epoch !== this.sessionEpoch) return;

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
    const epoch = this.sessionEpoch;

    return this.plotService.updatePlot(id, plot).pipe(
      tap((updatedPlot) => {
        if (epoch !== this.sessionEpoch) return;

        const updatedPlots = this.plotsSubject.value.map((currentPlot) =>
          currentPlot.id === id ? updatedPlot : currentPlot
        );

        this.plotsSubject.next(updatedPlots);
      })
    );
  }

  deletePlot(id: number): Observable<void> {
    const epoch = this.sessionEpoch;

    return this.plotService.deletePlot(id).pipe(
      tap(() => {
        if (epoch !== this.sessionEpoch) return;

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