import "./styles/theme.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";

const rootElement = document.getElementById("root");

if (rootElement === null) {
  throw new Error("Не найден корневой элемент");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
