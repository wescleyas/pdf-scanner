import { Suspense, lazy, memo, useCallback, useEffect, useRef, useState } from "react";
import { useDocumentLibrary } from "@/hooks/use-document-library";
import { useScannerDocument } from "@/hooks/use-scanner-document";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Camera,
  ChevronRight,
  Clock3,
  Crop,
  Eye,
  FilePlus2,
  FileText,
  ImagePlus,
  Layers,
  Loader2,
  LockKeyhole,
  Plus,
  RotateCw,
  Save,
  ScanLine,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  ZoomIn,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
// Heavy, mode-specific screens load only when they are opened.
const CameraCapture = lazy(() => import("./Camera").then((m) => ({ default: m.CameraCapture })));
const CropEditor = lazy(() => import("./CropEditor").then((m) => ({ default: m.CropEditor })));
const PDFTools = lazy(() => import("./PDFTools").then((m) => ({ default: m.PDFTools })));
const PDFReader = lazy(() => import("./PDFReader").then((m) => ({ default: m.PDFReader })));
const FileLibrary = lazy(() => import("./FileLibrary").then((m) => ({ default: m.FileLibrary })));
const ImageLibrary = lazy(() => import("./ImageLibrary").then((m) => ({ default: m.ImageLibrary })));
const SortableArea = lazy(() => import("./Sortable").then((m) => ({ default: m.SortableArea })));
const SortableItem = lazy(() => import("./Sortable").then((m) => ({ default: m.SortableItem })));
import { ThemeToggle } from "./ThemeToggle";
import { defaultName, movePage, type Filter } from "@/lib/scanner/document";
import type { ImagesPerPage } from "@/lib/scanner/page-layout";
import { pdfFilename } from "@/lib/scanner/pdf-tools";
import { downloadPDF } from "@/lib/scanner/storage";
const filters: { value: Filter; label: string }[] = [
  { value: "original", label: "Original" },
  { value: "magic", label: "Mágico" },
];
const perPageOptions: ImagesPerPage[] = [1, 2, 3];

const BrandMark = memo(function BrandMark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M7.5 5.5h11l6 6v15h-17z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M18.5 5.5v6h6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="20" cy="20" r="4.2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="m23.2 23.2 3.3 3.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
});

const Brand = memo(function Brand() {
  return (
    <Link to="/" className="brand" aria-label="PDF&Scanner — ir para o início">
      <span className="brand-mark"><BrandMark /></span>
      <span className="brand-name">PDF<span className="brand-amp">&amp;</span>Scanner</span>
    </Link>
  );
});

const DocumentArtwork = memo(function DocumentArtwork() {
  return (
    <svg
      className="document-art"
      viewBox="0 0 212 177"
      role="img"
      aria-label="Documento digitalizado"
    >
      <ellipse className="soft" cx="106" cy="154" rx="72" ry="11" />
      <g transform="rotate(-10 100 90)">
        <rect className="paper" x="51" y="21" width="97" height="127" rx="5" />
        <rect className="paper-line" x="64" y="37" width="28" height="5" rx="2" />
        <rect className="paper-line" x="64" y="53" width="69" height="3" rx="1" />
        <rect className="paper-line" x="64" y="63" width="55" height="3" rx="1" />
      </g>
      <g transform="rotate(5 110 95)">
        <rect className="paper" x="65" y="29" width="96" height="126" rx="5" />
        <rect className="soft" x="80" y="44" width="24" height="18" rx="3" />
        <rect className="paper-line" x="112" y="46" width="34" height="4" rx="1" />
        <rect className="paper-line" x="112" y="55" width="24" height="3" rx="1" />
        <rect className="paper-line" x="80" y="76" width="66" height="3" rx="1" />
        <rect className="paper-line" x="80" y="86" width="66" height="3" rx="1" />
        <rect className="paper-line" x="80" y="96" width="48" height="3" rx="1" />
        <rect className="paper-line" x="80" y="115" width="30" height="3" rx="1" />
        <path className="scan-color" d="M113 132c4-15 3 1 9-7s4 8 11 0" strokeWidth="1.4" />
      </g>
      <path
        className="scan-color"
        d="M40 51V33a6 6 0 0 1 6-6h15M153 27h17a6 6 0 0 1 6 6v18M176 129v17a6 6 0 0 1-6 6h-17M61 152H46a6 6 0 0 1-6-6v-17"
      />
      <path className="scan-color" d="M35 91h147" opacity=".5" strokeWidth="1" />
      <circle className="seal" cx="164" cy="139" r="17" />
      <path className="seal-check" d="m157 139 5 5 9-10" />
    </svg>
  );
});

export function ScanApp({ history = false, tools = false }: { history?: boolean; tools?: boolean }) {
  const navigate = useNavigate();
  const [toolOpen, setToolOpen] = useState(false);
  const [toolsKey, setToolsKey] = useState(0);
  const [readerFile, setReaderFile] = useState<File | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const readerInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const report = useCallback((text: string, failed = false) => { setMessage(text); setError(failed); }, []);
  const { documents, loaded, addDocument, updateDocument, removeDocument } = useDocumentLibrary(report);
  const {
    pages, selected, name, perPage, page, camera, crop, batchFilter, busy, dragging, preview, scanResult,
    setPages, setSelected, setName, setPerPage, setCamera, setCrop, setBatchFilter, setDragging, setPreview,
    addImages, importFiles, applyFilter, rotate, applyCrop, removePage, inspectPage, previewPDF, exportPDF,
    shareSaved, discard, openResult,
  } = useScannerDocument({ report, onSaved: addDocument });
  useEffect(() => {
    if (camera) void import("@/lib/scanner/vision").then((m) => m.preloadVision());
  }, [camera]);
  useEffect(() => {
    document.title = tools
      ? "Ferramentas — PDF&Scanner"
      : history
        ? "Arquivos — PDF&Scanner"
        : "PDF&Scanner — leitor e scanner no seu dispositivo";
  }, [history, tools]);
  const editing = !history && !tools && pages.length > 0;
  const pdfPages = Math.ceil(pages.length / perPage);
  function back() {
    if (preview) setPreview(null);
    else if (crop) setCrop(false);
    else if (camera) setCamera(false);
    else if (toolOpen) window.history.back();
    else if (editing) setCamera(true);
    else if (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0) navigate(-1);
    else if (history || tools) navigate("/");
  }
  function openReader(file: File | null | undefined) {
    if (file) setReaderFile(file);
    readerInput.current?.click();
  }
  return (
    <div className="app-shell">
      <header className="app-bar">
        <div className="app-bar-inner">
          <Brand />
          <nav className="app-nav" aria-label="Navegação principal">
            <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
              <ScanLine />
              Escanear
            </NavLink>
            <NavLink to="/arquivos" className={({ isActive }) => (isActive ? "active" : "")}>
              <Clock3 />
              Arquivos
              {documents.length > 0 && <span className="nav-count">{documents.length}</span>}
            </NavLink>
            <NavLink
              to="/ferramentas"
              className={({ isActive }) => (isActive ? "active" : "")}
              onClick={() => { setToolsKey((k) => k + 1); setToolOpen(false); }}
            >
              <Wrench />
              Ferramentas
            </NavLink>
          </nav>
          <div className="app-bar-actions">
            <button type="button" className="reader-launch" onClick={() => openReader(null)}>
              <BookOpenText />
              <span>Ler PDF</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="app-body">
        <main className="app-main">
          <div className="page-heading">
            <div className="page-heading-text">
              {(history || tools || editing) && (
                <Button variant="ghost" size="icon" className="page-back" aria-label="Voltar" title="Voltar" disabled={busy} onClick={back}><ArrowLeft /></Button>
              )}
              <div>
                <span className="eyebrow">{tools ? "CAIXA DE FERRAMENTAS" : editing ? "REVISÃO" : history ? "BIBLIOTECA" : "PDF&SCANNER"}</span>
                <h1>{tools ? "Ferramentas" : editing ? "Revisar documento" : history ? "Arquivos" : "Novo documento"}</h1>
                {!(history && !editing) && <p className="heading-subtitle">
                  {tools ? "Documentos, imagens, vídeos e leitura. Tudo no seu dispositivo." : editing
                    ? perPage > 1
                      ? `${pages.length} ${pages.length === 1 ? "imagem" : "imagens"} em ${pdfPages} ${pdfPages === 1 ? "página" : "páginas"} do PDF.`
                      : `${pages.length} ${pages.length === 1 ? "página pronta" : "páginas prontas"} para o seu PDF.`
                    : history
                      ? "Sua papelada, em ordem."
                      : "Leia PDFs, digitalize papéis e organize tudo sem sair do aparelho."}
                </p>}
              </div>
            </div>
            {editing ? (
              <Button variant="ghost" size="icon" title="Descartar documento" aria-label="Descartar documento" onClick={discard}><X /></Button>
            ) : history || tools ? (
              <span className="privacy-pill"><ShieldCheck size={14} /> No dispositivo</span>
            ) : (
              <span className="format-tag"><FileText size={13} /> Formato PDF</span>
            )}
          </div>

          {message && <p role="status" className={`form-message ${error ? "error-message" : ""}`}>{message}</p>}

          <input ref={input} type="file" accept="image/*" multiple className="hidden" aria-label="Importar imagens"
            onChange={(e) => { if (e.target.files) void importFiles(e.target.files); e.target.value = ""; }} />
          <input ref={readerInput} type="file" accept="application/pdf,.pdf" className="hidden" aria-label="Escolher PDF para ler"
            onChange={(e) => { const chosen = e.target.files?.[0]; if (chosen) setReaderFile(chosen); e.target.value = ""; }} />

          {tools ? (
            <Suspense fallback={<div className="lazy-fallback" aria-busy="true" />}><PDFTools key={toolsKey} onToolChange={setToolOpen} onSaved={addDocument} /></Suspense>
          ) : editing ? (
            <>
              <div className="editor-layout">
                <div className="page-preview">
                  {page && <img src={page.image} alt={`Página ${selected + 1} do documento`} />}
                  <Button variant="outline" size="icon" className="scan-preview-zoom" title={perPage > 1 ? "Ver página agrupada" : "Ampliar página"} aria-label={perPage > 1 ? "Ver página agrupada no PDF" : "Ampliar página selecionada"} disabled={busy} onClick={() => void inspectPage(selected)}><ZoomIn /></Button>
                </div>
                <aside className="editor-panel">
                  <div className="editor-row" role="group" aria-label="Opções da página">
                    {filters.map((f) => (
                      <Button key={f.value} variant="outline" className={`editor-chip ${page?.filter === f.value ? "selected" : ""}`} aria-pressed={page?.filter === f.value} disabled={busy} onClick={() => void applyFilter(f.value)}>
                        {f.value === "magic" ? <Sparkles /> : <ImagePlus />}<span>{f.label}</span>
                      </Button>
                    ))}
                    <Button variant="outline" className="editor-chip" onClick={() => setCrop(true)} disabled={busy}><Crop /><span>Bordas</span></Button>
                    <Button variant="outline" className="editor-chip" onClick={() => void rotate()} disabled={busy}><RotateCw /><span>Girar</span></Button>
                    <Button variant="outline" className="editor-chip" onClick={() => setCamera(true)} disabled={busy}><Camera /><span>Câmera</span></Button>
                    <Button variant="outline" className="editor-chip" onClick={() => input.current?.click()} disabled={busy}><ImagePlus /><span>Galeria</span></Button>
                  </div>
                  <div className="per-page-row" role="group" aria-label="Imagens por página">
                    <span>Por página</span>
                    <div className="per-page-choices">
                      {perPageOptions.map((count) => (
                        <Button key={count} variant="outline" size="sm" className={`per-page-btn ${perPage === count ? "selected" : ""}`} aria-pressed={perPage === count} disabled={busy} onClick={() => setPerPage(count)}>
                          {count} {count === 1 ? "img" : "imgs"}
                        </Button>
                      ))}
                    </div>
                  </div>
                  {perPage > 1 && <p className="scan-quality-note"><Sparkles />As imagens entram no PDF sem nova compressão. Use Mágico para reforçar o contraste e melhorar a leitura.</p>}
                  <label className="batch-toggle">
                    <input type="checkbox" checked={batchFilter} onChange={(e) => setBatchFilter(e.target.checked)} />
                    Aparência em todas as páginas
                  </label>
                </aside>
              </div>
              <Suspense fallback={<div className="lazy-fallback" aria-busy="true" />}><SortableArea ids={pages.map((p) => p.id)} disabled={busy} onMove={(from, to) => { setPages((old) => movePage(old, from, to - from)); setSelected(to); }}>
                <div className="pdf-pages-grid scan-pages-grid" aria-label="Páginas do documento">
                  {pages.map((p, i) => (
                    <SortableItem id={p.id} label={`Página ${i + 1}, arraste para reordenar`} className={`pdf-page-tile scan-page-tile ${selected === i ? "active" : ""}`} key={p.id}>
                      <Button variant="ghost" className="pdf-page-image" disabled={busy} onClick={() => setSelected(i)} aria-label={`Selecionar página ${i + 1}`}>
                        <img src={p.image} alt={`Miniatura da página ${i + 1}`} loading="lazy" decoding="async" />
                      </Button>
                      <div className="pdf-page-caption"><strong>{perPage > 1 ? `Imagem ${i + 1}` : `Página ${i + 1}`}</strong><span>{perPage > 1 ? `Pág. ${Math.floor(i / perPage) + 1}` : p.filter === "magic" ? "Mágico" : "Original"}</span></div>
                      <div className="pdf-page-actions">
                        <Button variant="ghost" size="icon" disabled={i === 0 || busy} title="Mover para antes" aria-label={`Mover página ${i + 1} para antes`} onClick={() => { setPages((old) => movePage(old, i, -1)); setSelected(i - 1); }}><ArrowLeft /></Button>
                        <Button variant="ghost" size="icon" title="Girar página" aria-label={`Girar página ${i + 1}`} disabled={busy} onClick={() => void rotate(i)}><RotateCw /></Button>
                        <Button variant="ghost" size="icon" title="Excluir página" aria-label={`Excluir página ${i + 1}`} disabled={busy} onClick={() => removePage(i)}><Trash2 /></Button>
                        <Button variant="ghost" size="icon" disabled={i === pages.length - 1 || busy} title="Mover para depois" aria-label={`Mover página ${i + 1} para depois`} onClick={() => { setPages((old) => movePage(old, i, 1)); setSelected(i + 1); }}><ArrowRight /></Button>
                      </div>
                    </SortableItem>
                  ))}
                </div>
              </SortableArea></Suspense>
              <section className="sheet-settings-panel scan-name-card" aria-label="Nome do arquivo">
                <div className="sheet-settings-heading"><h3 className="text-sm font-semibold">Nome do arquivo</h3><FileText className="size-4 text-primary" /></div>
                <label className="scan-name-field"><span>Nome do PDF</span><input aria-label="Nome do documento" value={name} disabled={busy} onChange={(e) => setName(e.target.value)} onBlur={() => setName(pdfFilename(name || defaultName()))} /></label>
              </section>
              <section className="sheet-export scan-finalize" aria-label="Finalizar documento">
                <div className="sheet-export-heading"><div><h3>Finalize seu documento</h3><p>Confira o PDF completo antes de salvar, compartilhar ou baixar.</p></div><span>100% local</span></div>
                <div className="scan-final-actions" role="group" aria-label="Prévia e exportação do scanner">
                  <Button variant="outline" aria-label="Prévia" title="Ver prévia do PDF completo" disabled={busy} onClick={() => void previewPDF()}><Eye /><span>Prévia</span></Button>
                  <Button variant="outline" aria-label="Salvar PDF" title="Salvar e continuar editando" disabled={busy} onClick={() => void exportPDF("save")}>{busy ? <Loader2 className="animate-spin" /> : <Save />}<span>Salvar</span></Button>
                  <Button variant="outline" aria-label="Compartilhar PDF" title="Compartilhar PDF" disabled={busy} onClick={() => void exportPDF("share")}><Share2 /><span>Compartilhar</span></Button>
                  <Button aria-label="Baixar PDF" title="Baixar PDF" disabled={busy} onClick={() => void exportPDF("download")}><ArrowDownToLine /><span>Baixar</span></Button>
                </div>
              </section>
            </>
          ) : (
            <>
              {!history && (
                <>
                  {scanResult && !tools && (
                    <div className="merge-result scan-result">
                      <button type="button" className="scan-result-open" title="Abrir PDF" aria-label={`Abrir ${scanResult.name}`} onClick={() => openResult(scanResult)}>
                        <strong>{scanResult.name}</strong>
                        <span>{scanResult.pages} {scanResult.pages === 1 ? "página" : "páginas"} · {Math.max(1, Math.round(scanResult.blob.size / 1024))} KB</span>
                      </button>
                      <div className="tool-actions">
                        <Button variant="outline" size="icon" title="Abrir PDF" aria-label="Abrir PDF" onClick={() => openResult(scanResult)}><FileText /></Button>
                        <Button variant="outline" size="icon" title="Compartilhar PDF" aria-label="Compartilhar PDF" onClick={() => void shareSaved(scanResult)}><Share2 /></Button>
                        <Button size="icon" title="Baixar PDF" aria-label="Baixar PDF" onClick={() => downloadPDF(scanResult.blob, scanResult.name)}><ArrowDownToLine /></Button>
                      </div>
                    </div>
                  )}

                  <section className="reader-spotlight" aria-label="Leitor de PDF">
                    <div className="reader-spotlight-text">
                      <span className="eyebrow">LEITOR DE PDF</span>
                      <h2>Seu PDF, do seu jeito.</h2>
                      <p>Rolagem contínua, miniaturas, zoom nítido, busca no texto e leitura em voz alta. Nada sai do aparelho.</p>
                      <div className="reader-spotlight-actions">
                        <button type="button" className="btn-reader" onClick={() => openReader(null)}>
                          <BookOpenText />
                          Abrir PDF para ler
                        </button>
                        <Link className="reader-secondary" to="/arquivos"><Clock3 /> Continuar de um arquivo salvo</Link>
                      </div>
                    </div>
                    <ul className="reader-spotlight-list">
                      <li><Sparkles /> Zoom que re-renderiza a página, sem borrar</li>
                      <li><Layers /> Miniaturas e salto direto para qualquer página</li>
                      <li><ShieldCheck /> Leitura 100% local, sem conta e sem nuvem</li>
                    </ul>
                  </section>

                  <section
                    className={`scan-stage ${dragging ? "dragging" : ""}`}
                    aria-label="Novo escaneamento"
                    onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                    onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
                    onDrop={(e) => { e.preventDefault(); setDragging(false); if (!busy) void importFiles(e.dataTransfer.files); }}
                  >
                    <span className="stage-label"><span className="status-dot" />PRONTO PARA DIGITALIZAR</span>
                    <ScanLine className="stage-corner" size={16} />
                    <DocumentArtwork />
                    <h2 className="stage-title">{dragging ? "Importar imagens" : "O próximo PDF começa aqui"}</h2>
                    <p className="stage-format">JPG, PNG, WEBP e fotos da câmera</p>
                  </section>
                  <div className="action-row">
                    <Button className="main-action" onClick={() => setCamera(true)} disabled={busy}>
                      <Camera />
                      Escanear com câmera
                      <ArrowRight className="ml-auto" />
                    </Button>
                    <Button variant="outline" className="main-action action-secondary" onClick={() => input.current?.click()} disabled={busy}>
                      {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                      {busy ? "Importando…" : "Importar da galeria"}
                      <Plus className="ml-auto" />
                    </Button>
                  </div>
                  <div className="mini-benefits">
                    <span><Layers />Várias páginas</span>
                    <span><Sparkles />Qualidade nítida</span>
                    <span><ShieldCheck />Sem enviar à nuvem</span>
                  </div>
                </>
              )}
              {history && !loaded && <div className="lazy-fallback" aria-busy="true" />}
              {history && loaded && <Suspense fallback={<div className="lazy-fallback" aria-busy="true" />}><FileLibrary documents={documents} onReport={report}
                onUpdate={updateDocument}
                onOpen={openResult}
                onShare={(doc) => void shareSaved(doc)} onRemove={removeDocument} /><ImageLibrary /></Suspense>}
              <p className="footer-note"><LockKeyhole size={11} />Seus arquivos permanecem neste dispositivo.</p>
            </>
          )}
        </main>
      </div>

      <nav className="tabbar" aria-label="Navegação inferior">
        <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}><ScanLine /><span>Escanear</span></NavLink>
        <NavLink to="/arquivos" className={({ isActive }) => (isActive ? "active" : "")}><Clock3 /><span>Arquivos</span></NavLink>
        <NavLink to="/ferramentas" className={({ isActive }) => (isActive ? "active" : "")} onClick={() => { setToolsKey((k) => k + 1); setToolOpen(false); }}><Wrench /><span>Ferramentas</span></NavLink>
        <button type="button" className="tabbar-reader" onClick={() => openReader(null)} aria-label="Abrir PDF no leitor"><BookOpenText /><span>Ler PDF</span></button>
      </nav>

      <Suspense fallback={null}>
        {camera && (
          <CameraCapture
            onClose={() => setCamera(false)}
            onCapture={(images) => void addImages(images)}
            onImport={() => { setCamera(false); input.current?.click(); }}
          />
        )}
        {crop && page && (
          <CropEditor
            source={page.source}
            onClose={() => setCrop(false)}
            onApply={(image, source) => applyCrop(page.id, image, source)}
          />
        )}
        {preview && <PDFReader viewerOnly initialFile={preview} onBack={() => setPreview(null)} />}
        {readerFile && <PDFReader viewerOnly initialFile={readerFile} onBack={() => setReaderFile(null)} />}
      </Suspense>
    </div>
  );
}
