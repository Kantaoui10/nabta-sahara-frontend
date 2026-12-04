import { ResetPassword } from "./components/reset-password/reset-password";
import { Routes } from "@angular/router";
import { authGuard, guestGuard } from "./guards/auth.guard";

export const routes: Routes = [
  {
    path: "login",
    canActivate: [guestGuard],
    loadComponent: () =>
      import("./components/login/login").then((m) => m.Login),
  },
  {
    path: "register",
    canActivate: [guestGuard],
    loadComponent: () =>
      import("./components/register/register").then((m) => m.Register),
  },
  {
    path: "",
    canActivate: [authGuard],
    loadComponent: () =>
      import("./components/dashboard/dashboard").then((m) => m.Dashboard),
  },
  {
    path: "plots",
    canActivate: [authGuard],
    loadComponent: () =>
      import("./components/plots-list/plots-list").then((m) => m.PlotsList),
  },
  {
    path: "irrigation",
    canActivate: [authGuard],
    loadComponent: () =>
      import("./components/irrigation-form/irrigation-form").then((m) => m.IrrigationForm),
  },
  {
    path: "weather",
    canActivate: [authGuard],
    loadComponent: () =>
      import("./components/weather/weather").then((m) => m.Weather),
  },
  {
    path: "recommendations",
    canActivate: [authGuard],
    loadComponent: () =>
      import("./components/recommendations/recommendations").then((m) => m.Recommendations),
  },
    {
    path: "profile",
    canActivate: [authGuard],
    loadComponent: () =>
      import("./components/profile/profile").then((m) => m.Profile),
  },
  {
    path: "assistant",
    canActivate: [authGuard],
    loadComponent: () =>
      import("./components/assistant/assistant").then((m) => m.Assistant),
  },
{ path: "reset-password", component: ResetPassword },
  {
    path: "**",
    redirectTo: "",
  },
];
