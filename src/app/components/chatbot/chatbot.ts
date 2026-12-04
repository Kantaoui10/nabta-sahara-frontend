import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectorRef,
  NgZone,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { TranslateService } from "@ngx-translate/core";
import { Subscription, finalize } from "rxjs";
import { ChatbotService, ChatContext } from "../../services/chatbot";
import { ChatMessage } from "../../models/chatbot.model";
import { AuthService } from "../../services/auth";
import { PlotStore } from "../../services/plot-store";
import { RecommendationsService } from "../../services/recommendations";

@Component({
  selector: "app-chatbot",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./chatbot.html",
  styleUrl: "./chatbot.css",
})
export class Chatbot implements OnInit, OnDestroy {
  private chatbotService = inject(ChatbotService);
  private translate = inject(TranslateService);
  private authService = inject(AuthService);
  private plotStore = inject(PlotStore);
  private recommendationsService = inject(RecommendationsService);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);

  private readonly subs = new Subscription();

  isOpen = false;
  isSending = false;
  draftMessage = "";
  messages: ChatMessage[] = [];

  readonly quickPrompts: Record<string, string[]> = {
    ar: ["متى أفضل وقت للري؟", "كيف أتعامل مع التربة الرملية؟", "كيف أستفيد من التوصيات؟"],
    fr: ["Quand arroser de préférence ?", "Comment gérer un sol sableux ?", "Comment utiliser les recommandations ?"],
    en: ["When is the best time to irrigate?", "How to manage sandy soil?", "How to use recommendations?"],
  };

  ngOnInit(): void {
    // Seed a welcome message on startup.
    this.seedWelcomeMessage();

    // When the user changes, reset the conversation.
    this.subs.add(
      this.authService.sessionChanged$.subscribe(() => {
        this.ngZone.run(() => {
          this.messages = [];
          this.seedWelcomeMessage();
          this.cdr.detectChanges();
        });
      })
    );

    // When the language changes, replace the welcome message if no user messages exist yet.
    this.subs.add(
      this.translate.onLangChange.subscribe(() => {
        this.ngZone.run(() => {
          this.updateWelcomeForLangChange();
          this.cdr.detectChanges();
        });
      })
    );
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  get currentLang(): string {
    return this.translate.currentLang() || document.documentElement.lang || "ar";
  }

  get activeQuickPrompts(): string[] {
    return this.quickPrompts[this.currentLang] || this.quickPrompts["ar"];
  }

  toggleChat(): void {
    this.isOpen = !this.isOpen;
    this.cdr.detectChanges();
  }

  sendPrompt(text?: string): void {
    const content = (text ?? this.draftMessage).trim();
    if (!content || this.isSending) return;

    this.messages = [
      ...this.messages,
      {
        id: `u-${Date.now()}`,
        sender: "user",
        text: content,
        timestamp: this.formatTime(new Date()),
      },
    ];

    if (!text) {
      this.draftMessage = "";
    }

    this.isSending = true;
    this.cdr.detectChanges();

    const context = this.buildContext();

    this.chatbotService
      .sendMessage(content, context)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isSending = false;
            this.cdr.detectChanges();
          });
        }),
      )
      .subscribe((reply) => {
        this.ngZone.run(() => {
          this.messages = [
            ...this.messages,
            {
              id: `a-${Date.now()}`,
              sender: "assistant",
              text: this.cleanAssistantReply(reply),
              timestamp: this.formatTime(new Date()),
            },
          ];
          this.isSending = false;
          this.cdr.detectChanges();
        });
      });
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      this.sendPrompt();
    }
  }

  private buildContext(): ChatContext {
    // Find weather data for the first plot's city from the shared weather cache.
    const plots = this.plotStore.getPlots();
    let weather: ChatContext["weather"] = null;

    if (plots.length > 0) {
      const firstCityId = this.recommendationsService.getWeatherCacheEntry(
        plots[0].region
      );
      if (firstCityId) {
        weather = {
          cityId: firstCityId.cityId,
          temperatureC: firstCityId.temperatureC,
          humidityPercent: firstCityId.humidityPercent,
          windSpeedKmh: firstCityId.windSpeedKmh,
          rainProbability: firstCityId.rainProbability,
          conditionKey: firstCityId.conditionKey,
          alertType: firstCityId.alertType,
        };
      }
    }

    return {
      language: this.currentLang,
      weather,
    };
  }

  private getWelcomeText(): string {
    const user = this.authService.currentUser();
    const nameSuffix = user?.fullName ? ` (${user.fullName.trim()})` : "";

    if (this.currentLang === "fr") {
      return `Bonjour${nameSuffix}, je suis l'assistant de Nabta Sahara pour l'irrigation, les cultures et la météo.`;
    }
    if (this.currentLang === "en") {
      return `Hello${nameSuffix}, I am the Nabta Sahara assistant for irrigation, crops, and weather.`;
    }
    return `مرحباً${nameSuffix}؛ يمكنك سؤالي عن أراضيك أو الري أو الطقس أو التوصيات.`;
  }

  private seedWelcomeMessage(): void {
    this.messages = [
      {
        id: "welcome-1",
        sender: "assistant",
        text: this.getWelcomeText(),
        timestamp: this.formatTime(new Date()),
      },
    ];
  }

  private updateWelcomeForLangChange(): void {
    const hasUserMessages = this.messages.some((m) => m.sender === "user");
    if (!hasUserMessages) {
      this.seedWelcomeMessage();
    }
  }

  private cleanAssistantReply(raw: string): string {
    // Remove markdown bold markers and tidy whitespace.
    return (raw || "")
      .replace(/\*\*/g, "")
      .replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+/g, "")
      .replace(/^\s*[-*]\s+/gm, "• ")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  private formatTime(date: Date): string {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
}