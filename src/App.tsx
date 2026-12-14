import { Component, lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, HashRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";

// Each page keeps the same lazy boundary the app already had: the reader screens
// and PDF engines only load when a route (or a tool) actually needs them.
const ScanPage = lazy(() => import("./pages/scan").then((m) => ({ default: m.ScanPage })));
const FilesPage = lazy(() => import("./pages/files").then((m) => ({ default: m.FilesPage })));
const ToolsPage = lazy(() => import("./pages/tools").then((m) => ({ default: m.ToolsPage })));

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.error(error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash-screen">
        <div className="crash-card">
          <span className="eyebrow">PDF&Scanner</span>
          <h1>Não foi possível abrir esta tela</h1>
          <p>Seus arquivos continuam salvos neste dispositivo. Tente novamente ou volte ao início.</p>
          <div className="crash-actions">
            <button type="button" className="btn btn-primary" onClick={() => this.setState({ failed: false })}>
              Tentar novamente
            </button>
            <a className="btn btn-outline" href="./">
              Ir para o início
            </a>
          </div>
        </div>
      </div>
    );
  }
}

function NotFound() {
  return (
    <div className="crash-screen">
      <div className="crash-card">
        <span className="eyebrow">PDF&Scanner</span>
        <h1>Página não encontrada</h1>
        <p>Este endereço não existe ou foi movido.</p>
        <Link className="btn btn-primary" to="/">
          Ir para o início
        </Link>
      </div>
    </div>
  );
}

export function App() {
  // file:// (Electron) has no server-side route fallback, so packaged builds use hash routes.
  const Router = typeof window !== "undefined" && window.location.protocol === "file:" ? HashRouter : BrowserRouter;
  // GitHub Pages serve o app em /pdf-scanner/; o bundle local usa caminhos relativos.
  const base = import.meta.env.BASE_URL;
  const basename = base.startsWith("/") && base.length > 1 ? base.replace(/\/$/, "") : undefined;
  return (
    <Router basename={basename ?? "/"}>
      <ErrorBoundary>
        <Suspense fallback={<div className="boot-screen" role="status" aria-live="polite"><div><span className="boot-mark" />Carregando PDF&Scanner…</div></div>}>
          <Routes>
            <Route path="/" element={<ScanPage />} />
            <Route path="/arquivos" element={<FilesPage />} />
            {/* The old library URL keeps working for links and bookmarks. */}
            <Route path="/historico" element={<Navigate to="/arquivos" replace />} />
            <Route path="/ferramentas" element={<ToolsPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
      <Toaster position="bottom-center" closeButton />
    </Router>
  );
}
