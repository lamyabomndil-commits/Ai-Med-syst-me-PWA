import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Apply persisted theme before first paint to prevent light/dark flash
try {
  const savedTheme = window.localStorage.getItem("ai_med_systeme_theme");
  if (savedTheme === "dark") {
    document.documentElement.classList.add("dark");
  }
} catch {
  // Ignore storage access errors
}

createRoot(document.getElementById("root")!).render(<App />);
