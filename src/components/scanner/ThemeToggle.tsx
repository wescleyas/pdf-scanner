import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

type Theme = "auto" | "light" | "dark";
const next: Record<Theme, Theme> = { auto: "light", light: "dark", dark: "auto" };
const labels: Record<Theme, string> = { auto: "Tema automático", light: "Tema claro", dark: "Tema escuro" };

export function applyTheme(theme: Theme) {
  if (theme === "auto") delete document.documentElement.dataset["theme"];
  else document.documentElement.dataset["theme"] = theme;
}

function storedTheme() {
  try {
    return localStorage.getItem("pdfscanner-theme") ?? localStorage.getItem("scanpdf-theme");
  } catch {
    return null;
  }
}

export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("auto");
  useEffect(() => {
    const saved = storedTheme();
    if (saved === "light" || saved === "dark") setTheme(saved);
  }, []);
  function change() {
    const value = next[theme];
    setTheme(value);
    applyTheme(value);
    try {
      localStorage.setItem("pdfscanner-theme", value);
    } catch {
      /* O tema recai no sistema quando o armazenamento está bloqueado. */
    }
  }
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <Button
      variant="ghost"
      size="icon"
      className={`theme-toggle ${className ?? ""}`}
      title={`${labels[theme]} — tocar para trocar`}
      aria-label={`${labels[theme]}. Trocar tema`}
      onClick={change}
    >
      <Icon />
    </Button>
  );
}
