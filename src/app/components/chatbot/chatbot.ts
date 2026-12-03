import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef, NgZone, ApplicationRef } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { TranslateService } from "@ngx-translate/core";
import { Subscription, finalize } from "rxjs";
import { ChatbotService } from "../../services/chatbot";
import { ChatMessage } from "../../models/chatbot.model";

interface StoredAuthSnapshot {
  id?: string | number;
  fullName?: string;
  email?: string;
  farmName?: string;
  role?: string;
}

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
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);
  private appRef = inject(ApplicationRef);
  private langSub?: Subscription;
  private sessionWatchTimer?: ReturnType<typeof setInterval>;

  private readonly authStorageKey = "nabta_sahara_auth_user";
  private activeUserKey = "";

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
    this.syncSessionWithCurrentUser(true);

    this.langSub = this.translate.onLangChange.subscribe(() => {
      this.ngZone.run(() => {
        this.updateWelcomeForLangChange();
        this.refreshView();
      });
    });

    this.sessionWatchTimer = setInterval(() => {
      const changed = this.syncSessionWithCurrentUser(false);
      if (changed) {
        this.ngZone.run(() => this.refreshView());
      }
    }, 800);
  }

  ngOnDestroy(): void {
    this.langSub?.unsubscribe();
    if (this.sessionWatchTimer) {
      clearInterval(this.sessionWatchTimer);
    }
  }

  get currentLang(): string {
    return this.translate.currentLang() || document.documentElement.lang || "ar";
  }

  get activeQuickPrompts(): string[] {
    return this.quickPrompts[this.currentLang] || this.quickPrompts["ar"];
  }

  toggleChat(): void {
    this.syncSessionWithCurrentUser(false);
    this.isOpen = !this.isOpen;
    if (this.isOpen && this.messages.length === 0) {
      this.seedWelcomeMessage();
    }
    this.refreshView();
  }

  private readAuthUser(): StoredAuthSnapshot | null {
    try {
      const raw = localStorage.getItem(this.authStorageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredAuthSnapshot;
      if (!parsed || (!parsed.email && !parsed.id && !parsed.fullName)) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private getUserKey(user: StoredAuthSnapshot | null): string {
    if (!user) return "";
    return String(user.id ?? user.email ?? user.fullName ?? "").trim().toLowerCase();
  }

  private syncSessionWithCurrentUser(initialLoad: boolean): boolean {
    const user = this.readAuthUser();
    const nextUserKey = this.getUserKey(user);

    if (!nextUserKey) {
      const hadActiveUser = Boolean(this.activeUserKey);
      this.activeUserKey = "";
      this.messages = [];
      if (initialLoad || hadActiveUser) {
        this.seedWelcomeMessage();
        return !initialLoad;
      }
      return false;
    }

    if (this.activeUserKey && this.activeUserKey !== nextUserKey) {
      this.activeUserKey = nextUserKey;
      this.messages = [];
      this.seedWelcomeMessage();
      return true;
    }

    this.activeUserKey = nextUserKey;
    if (this.messages.length === 0) {
      this.seedWelcomeMessage();
    }
    return false;
  }

  private getWelcomeText(): string {
    if (this.currentLang === "fr") {
      return "Bonjour, je suis l'assistant de Nabta Sahara pour l'irrigation, les cultures et la météo.";
    }
    if (this.currentLang === "en") {
      return "Hello, I am the Nabta Sahara assistant for irrigation, crops, and weather.";
    }
    return "مرحباً، أنا مساعد نبتة الصحراء للإجابة عن أسئلتك حول الري والمحاصيل والطقس والتوصيات.";
  }

  private seedWelcomeMessage(): void {
    this.messages = [
      { id: "welcome-1", sender: "assistant", text: this.getWelcomeText(), timestamp: this.formatTime(new Date()) },
    ];
  }

  private updateWelcomeForLangChange(): void {
    const hasUserMessages = this.messages.some((m) => m.sender === "user");
    if (!hasUserMessages) {
      this.seedWelcomeMessage();
    }
  }

  sendPrompt(text?: string): void {
    this.syncSessionWithCurrentUser(false);
    const content = (text ?? this.draftMessage).trim();
    if (!content || this.isSending) return;

    this.messages = [
      ...this.messages,
      { id: `u-${Date.now()}`, sender: "user", text: content, timestamp: this.formatTime(new Date()) },
    ];

    if (!text) {
      this.draftMessage = "";
    }
    this.isSending = true;
    this.refreshView();

    const currentUser = this.readAuthUser();

    this.chatbotService
      .sendMessage(content, {
        language: this.currentLang,
        ...(currentUser
          ? {
              userId: currentUser.id,
              userEmail: currentUser.email,
              userName: currentUser.fullName,
              farmName: currentUser.farmName,
            }
          : {}),
      } as never)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isSending = false;
            this.refreshView();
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
          this.refreshView();
        });
      });
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      this.sendPrompt();
    }
  }

  private refreshView(): void {
    this.cdr.markForCheck();
    this.cdr.detectChanges();
    try {
      this.appRef.tick();
    } catch {
      // Ignore tick errors during lifecycle transitions
    }
  }

  private formatTime(date: Date): string {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

    private cleanAssistantReply(raw: string): string {
    let text = (raw || "")
      .replace(/\*\*/g, "")
      .replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+/g, "")
      .replace(/^\s*[-*]\s+/gm, "• ")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (this.currentLang === "ar") {
      text = text
        .replace(/examination of recommendations\s*:?\s*/gi, "")
        .replace(/application of suitable actions\s*:?\s*/gi, "")
        .replace(/tracking results in management logs and control panel\s*:?\s*/gi, "")
        .replace(/\(KPIs\s*&\s*irrigation stats\)/gi, "(مؤشرات الأداء وإحصائيات الري)")
        .replace(/\(plots\)/gi, "(الأراضي الزراعية)")
        .replace(/\(irrigation logs & water estimation\)/gi, "(سجلات الري وتقدير المياه)")
        .replace(/irrigation logs & water estimation/gi, "سجلات الري وتقدير المياه")
        .replace(/\(estimation\b/gi, "(سجلات الري وتقدير المياه")
        .replace(/\balerts\s*&\s*recommendations\b/gi, "التنبيهات والتوصيات")
        .replace(/\balerts\b/gi, "التنبيهات")
        .replace(/\brecommendations\b/gi, "التوصيات")
        .replace(/\birrigation\b/gi, "الري")
        .replace(/\s+([.,؛:!?؟])/g, "$1")
        .trim();
    }

    return text;
  }
}
