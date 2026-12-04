import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectorRef,
  NgZone,
  ViewChild,
  ElementRef,
  AfterViewChecked,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";
import { TranslateService } from "@ngx-translate/core";
import { Subscription, finalize } from "rxjs";

import { ChatbotService, ChatContext, ChatPlot } from "../../services/chatbot";
import { SVG_ICONS } from "../../shared/svg-icons";
import { ChatMessage } from "../../models/chatbot.model";
import { AuthService } from "../../services/auth";
import { PlotStore } from "../../services/plot-store";
import { RecommendationsService } from "../../services/recommendations";
import { IrrigationRecordService } from "../../services/irrigation-record";

export interface ChatSession {
  id: string;
  title: string;
  preview: string;
  timestamp: string;
  messages: ChatMessage[];
}

@Component({
  selector: "app-assistant",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./assistant.html",
  styleUrl: "./assistant.css",
})
export class Assistant implements OnInit, OnDestroy, AfterViewChecked {
  private chatbotService = inject(ChatbotService);
  private translate = inject(TranslateService);
  private authService = inject(AuthService);
  private plotStore = inject(PlotStore);
  private recommendationsService = inject(RecommendationsService);
  private irrigationRecordService = inject(IrrigationRecordService);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);
  private sanitizer = inject(DomSanitizer);

  @ViewChild("messagesEnd") messagesEndRef?: ElementRef<HTMLDivElement>;

  private readonly subs = new Subscription();
  private shouldScrollToBottom = false;

  isSending = false;
  draftMessage = "";
  messages: ChatMessage[] = [];

  sessions: ChatSession[] = [];
  activeSessionId = "current";

  // Quick suggestion chips by language
  readonly quickChips: Record<string, { icon: string; text: string }[]> = {
    ar: [
      { icon: "drop", text: "متى أفضل وقت للري؟" },
      { icon: "thermometer", text: "نصيحة للحرارة المرتفعة" },
      { icon: "plant", text: "كيف أتعامل مع التربة الرملية؟" },
      { icon: "chart", text: "كيف أستفيد من التوصيات؟" },
    ],
    fr: [
      { icon: "drop", text: "Quand arroser de préférence ?" },
      { icon: "thermometer", text: "Conseils pour forte chaleur" },
      { icon: "plant", text: "Comment gérer un sol sableux ?" },
      { icon: "chart", text: "Comment utiliser les recommandations ?" },
    ],
    en: [
      { icon: "drop", text: "When is the best time to irrigate?" },
      { icon: "thermometer", text: "Tips for high temperature stress" },
      { icon: "plant", text: "How to manage sandy soil?" },
      { icon: "chart", text: "How to use the recommendations?" },
    ],
  };

  get currentLang(): string {
    return this.translate.currentLang() || document.documentElement.lang || "ar";
  }

  get activeChips(): { icon: string; text: string }[] {
    return this.quickChips[this.currentLang] || this.quickChips["ar"];
  }

  get showWelcome(): boolean {
    return this.messages.filter((m) => m.sender === "user").length === 0;
  }

  // Context panel: plot count + recent irrigation + weather
  get contextPlots() {
    return this.plotStore.getPlots().slice(0, 3);
  }

  get contextIrrigationCount(): number {
    return (this.irrigationRecordService as any).recordsSubject?.value?.length ?? 0;
  }

  get userName(): string {
    return this.authService.currentUser()?.fullName?.split(" ")[0] || "";
  }

  ngOnInit(): void {
    this.seedWelcomeMessage();

    this.subs.add(
      this.translate.onLangChange.subscribe(() => {
        if (this.showWelcome) {
          this.seedWelcomeMessage();
          this.cdr.detectChanges();
        }
      })
    );

    // Seed a demo session in history
    this.sessions = [
      {
        id: "s1",
        title: this.currentLang === "ar" ? "الري في الصيف" : this.currentLang === "fr" ? "Irrigation estivale" : "Summer irrigation",
        preview: this.currentLang === "ar" ? "متى أفضل وقت للري؟" : "Quand arroser...",
        timestamp: "Aujourd'hui",
        messages: [],
      },
    ];
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  ngAfterViewChecked(): void {
    if (this.shouldScrollToBottom) {
      this.scrollToBottom();
      this.shouldScrollToBottom = false;
    }
  }

  sendMessage(text?: string): void {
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

    if (!text) this.draftMessage = "";
    this.isSending = true;
    this.shouldScrollToBottom = true;
    this.cdr.detectChanges();

    const context = this.buildContext();

    this.chatbotService
      .sendMessage(content, context)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isSending = false;
            this.shouldScrollToBottom = true;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe((reply) => {
        this.ngZone.run(() => {
          this.messages = [
            ...this.messages,
            {
              id: `a-${Date.now()}`,
              sender: "assistant",
              text: this.cleanReply(reply),
              timestamp: this.formatTime(new Date()),
            },
          ];
          this.isSending = false;
          this.shouldScrollToBottom = true;
          this.cdr.detectChanges();
        });
      });
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      this.sendMessage();
    }
  }

  startNewSession(): void {
    // Save current conversation to sessions
    if (this.messages.filter((m) => m.sender === "user").length > 0) {
      const firstUser = this.messages.find((m) => m.sender === "user");
      this.sessions = [
        {
          id: `s-${Date.now()}`,
          title: firstUser?.text.substring(0, 32) || "Conversation",
          preview: firstUser?.text || "",
          timestamp: this.formatTime(new Date()),
          messages: [...this.messages],
        },
        ...this.sessions,
      ].slice(0, 10);
    }
    this.messages = [];
    this.seedWelcomeMessage();
    this.cdr.detectChanges();
  }

  loadSession(session: ChatSession): void {
    if (session.messages.length > 0) {
      this.messages = [...session.messages];
      this.shouldScrollToBottom = true;
      this.cdr.detectChanges();
    }
  }

  private scrollToBottom(): void {
    try {
      this.messagesEndRef?.nativeElement.scrollIntoView({ behavior: "smooth" });
    } catch {}
  }

  private buildContext(): ChatContext {
    const plots = this.plotStore.getPlots();

    const chatPlots: ChatPlot[] = plots.map(p => ({
      name: p.name,
      crop: p.crop,
      region: p.region,
      areaSqMeters: p.areaM2,
    }));

    let weather: ChatContext["weather"] = null;
    if (plots.length > 0) {
      const firstCityId = this.recommendationsService.getWeatherCacheEntry(plots[0].region);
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
    return { language: this.currentLang, plots: chatPlots, weather };
  }

  private seedWelcomeMessage(): void {
    const user = this.authService.currentUser();
    const name = user?.fullName ? ` ${user.fullName.trim()}` : "";
    let text = "";
    if (this.currentLang === "fr") {
      text = `Bonjour${name} ! Je suis l'assistant agricole de Nabta Sahara. Posez-moi vos questions sur l'irrigation, les cultures, la météo ou vos parcelles.`;
    } else if (this.currentLang === "en") {
      text = `Hello${name}! I am the Nabta Sahara agricultural assistant. Ask me about irrigation, crops, weather, or your plots.`;
    } else {
      text = `مرحباً${name}! أنا المساعد الزراعي لنبتة صحراء. اسألني عن الري، المحاصيل، الطقس أو أراضيك.`;
    }
    this.messages = [
      { id: "welcome", sender: "assistant", text, timestamp: this.formatTime(new Date()) },
    ];
  }

  private cleanReply(text: string): string {
    return text.replace(/^(assistant|مساعد|AI):\s*/i, "").trim();
  }

  getIconSvg(key: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(SVG_ICONS[key] ?? "");
  }

  private formatTime(date: Date): string {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
}
