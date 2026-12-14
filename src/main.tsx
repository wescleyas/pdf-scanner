import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { bootstrapLiveUpdate } from "./lib/live-update";
import "./styles.css";
import "./theme.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// No APK, busca a versão publicada em segundo plano; o app local abre na hora.
void bootstrapLiveUpdate();
