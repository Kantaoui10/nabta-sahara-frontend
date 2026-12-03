export interface WeatherCity {
  id: string;
  nameKey: string;
  regionNames: string[];
}

export interface DailyForecast {
  dayKey: string;
  conditionKey: string;
  icon: "sun" | "cloud-sun" | "cloud" | "wind" | "cloud-rain";
  maxTemperatureC: number;
  minTemperatureC: number;
  rainProbability: number;
}

export type WeatherAlertType = "HEAT" | "WIND" | "NORMAL";

export interface WeatherData {
  cityId: string;
  temperatureC: number;
  humidityPercent: number;
  windSpeedKmh: number;
  rainProbability: number;
  evaporationMm: number;
  conditionKey: string;
  forecast: DailyForecast[];
  alertType: WeatherAlertType;
  alertMessageKey: string;
}
