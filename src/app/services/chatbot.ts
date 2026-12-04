import { Injectable, inject } from "@angular/core";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { Observable, of, catchError, map, timeout, TimeoutError } from "rxjs";

export interface ChatPlot {
  name: string;
  crop: string;
  region: string;
  areaSqMeters?: number;
}

export interface ChatContext {
  language: string;
  plots?: ChatPlot[];
  weather?: {
    cityId: string;
    temperatureC: number;
    humidityPercent: number;
    windSpeedKmh: number;
    rainProbability: number;
    conditionKey: string;
    alertType: string;
  } | null;
}

@Injectable({
  providedIn: "root",
})
export class ChatbotService {
  private http = inject(HttpClient);
  private readonly apiEndpoint = "/api/chat";

  sendMessage(prompt: string, context: ChatContext): Observable<string> {
    const trimmed = prompt.trim();
    const lang = context?.language || "ar";

    return this.http
      .post<{ reply?: string; message?: string; response?: string }>(
        this.apiEndpoint,
        {
          message: trimmed,
          context: {
            lang,
            weather: context.weather ?? null,
            plots: context.plots ?? [],
            plotsCount: (context.plots ?? []).length,
          },
        },
      )
      .pipe(
        timeout(65000),
        map((res) => {
          const text = res?.reply || res?.response || res?.message;
          if (text && text.trim().length > 0) {
            return text.trim();
          }
          return this.buildErrorMessage(lang, "EMPTY");
        }),
        catchError((err: unknown) => {
          if (err instanceof TimeoutError) {
            return of(this.buildErrorMessage(lang, "TIMEOUT"));
          }
          if (err instanceof HttpErrorResponse && err.status === 401) {
            return of(this.buildErrorMessage(lang, "UNAUTHORIZED"));
          }
          return of(this.buildErrorMessage(lang, "NETWORK"));
        }),
      );
  }

  private buildErrorMessage(lang: string, reason: "TIMEOUT" | "UNAUTHORIZED" | "NETWORK" | "EMPTY"): string {
    if (lang === "fr") {
      if (reason === "UNAUTHORIZED") return "Votre session a expiré. Veuillez vous reconnecter pour utiliser l'assistant.";
      if (reason === "TIMEOUT") return "Le modèle IA met plus de temps que prévu à répondre. Réessayez dans un instant.";
      return "Impossible de joindre le serveur IA. Vérifiez que le backend Spring Boot est démarré.";
    }
    if (lang === "en") {
      if (reason === "UNAUTHORIZED") return "Your session has expired. Please log in again to use the assistant.";
      if (reason === "TIMEOUT") return "The AI model took too long to respond. Please try again shortly.";
      return "Cannot reach the AI server. Make sure the Spring Boot backend is running.";
    }
    if (reason === "UNAUTHORIZED") {
      return "انتهت صلاحية الجلسة؛ يرجى تسجيل الخروج ثم الدخول مجدداً لتفعيل المساعد الذكي.";
    }
    if (reason === "TIMEOUT") {
      return "استغرق نموذج الذكاء الاصطناعي وقتاً أطول من المعتاد للرد؛ أعد إرسال سؤالك الآن.";
    }
    return "تعذّر الاتصال بخادم الذكاء الاصطناعي؛ تأكد من تشغيل الباك إند.";
  }
}