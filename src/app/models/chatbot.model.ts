export interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
}

export interface ChatContextPayload {
  language: string;
  plotsCount?: number;
  irrigationRecordsCount?: number;
  recommendationsCount?: number;
}
