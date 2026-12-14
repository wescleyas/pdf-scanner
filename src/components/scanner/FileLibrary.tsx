import { useBackButton } from "@/hooks/use-back-button";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownToLine, ArrowLeft, CheckSquare, Clock3, Copy, FileText, FolderInput, Loader2, Plus, ScanText, Search, Share2, Tags, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadPDF, saveDocument, type SavedPDF } from "@/lib/scanner/storage";
import { filterDocuments, folderOf, listFolders, listTags, parseTags } from "@/lib/scanner/library";

export function FileLibrary({ documents, onUpdate, onOpen, onShare, onRemove, onReport }: {
  documents: SavedPDF[];
  onUpdate: (doc: SavedPDF) => void;
  onOpen: (doc: SavedPDF) => void;
  onShare: (doc: SavedPDF) => void;
  onRemove: (doc: SavedPDF) => void;
  onReport: (text: string, error?: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState<string | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [organizing, setOrganizing] = useState<SavedPDF | null>(null);
  const [folderName, setFolderName] = useState("");
  const [tagNames, setTagNames] = useState("");
  const [saving, setSaving] = useState(false);
  useBackButton(!!organizing, () => setOrganizing(null));
  const [reading, setReading] = useState<{ id: string; done: number; total: number } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selecting, setSelecting] = useState(false);
  useBackButton(selecting, () => { setSelecting(false); setSelected(new Set()); });
  const [textOf, setTextOf] = useState<SavedPDF | null>(null);
  useBackButton(!!textOf, () => setTextOf(null));
  const folders = useMemo(() => listFolders(documents), [documents]);
  const tags = useMemo(() => listTags(documents), [documents]);
  const shown = useMemo(() => filterDocuments(documents, query, folder, tag), [documents, query, folder, tag]);

  function toggle(id: string) {
    setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }
  function removeSelected() {
    const docs = documents.filter((d) => selected.has(d.id));
    if (!docs.length || !window.confirm(`Excluir ${docs.length} ${docs.length === 1 ? "arquivo" : "arquivos"}?`)) return;
    docs.forEach(onRemove);
    setSelected(new Set()); setSelecting(false);
  }
  async function persist(doc: SavedPDF) {
    try { await saveDocument(doc); onUpdate(doc); } catch { onReport("NÃ£o foi possÃ­vel salvar a alteraÃ§Ã£o.", true); }
  }
  async function readText(doc: SavedPDF) {
    if (doc.text !== undefined) { setTextOf(doc); return; }
    setReading({ id: doc.id, done: 0, total: 0 });
    try {
      const { recognizePDF } = await import("@/lib/scanner/ocr");
      const text = await recognizePDF(doc.blob, (done, total) => setReading({ id: doc.id, done, total }));
      const updated = { ...doc, text };
      await persist(updated);
      setTextOf(updated);
    } catch { onReport("NÃ£o foi possÃ­vel ler o texto deste PDF. Verifique a conexÃ£o na primeira leitura e tente novamente.", true); }
    finally { setReading(null); }
  }
  async function organize() {
    if (!organizing) return;
    setSaving(true);
    try {
      const updated = { ...organizing, folder: folderName.trim() || "Scanner", tags: parseTags(tagNames) };
      await saveDocument(updated); onUpdate(updated); setOrganizing(null); onReport("OrganizaÃ§Ã£o salva.");
    } catch { onReport("NÃ£o foi possÃ­vel salvar a organizaÃ§Ã£o.", true); }
    finally { setSaving(false); }
  }

  return <section aria-label="Arquivos salvos">
    <div className="section-heading">
      <h2><Clock3 />{`Todos os PDFs (${documents.length})`}</h2>
      <div className="flex gap-2">
        {documents.length > 0 && <Button size="icon" variant={selecting ? "secondary" : "outline"} title={selecting ? "Cancelar seleÃ§Ã£o" : "Selecionar"} aria-label={selecting ? "Cancelar seleÃ§Ã£o" : "Selecionar"} onClick={() => { setSelecting(!selecting); setSelected(new Set()); }}>{selecting ? <X /> : <CheckSquare />}</Button>}
        <Button asChild size="icon" variant="outline" title="Novo documento"><Link to="/" aria-label="Novo documento"><Plus /></Link></Button>
      </div>
    </div>
    {selecting && <div className="mb-3 grid min-h-11 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1 rounded-md border border-border bg-muted/40 p-1.5" role="toolbar" aria-label="SeleÃ§Ã£o de arquivos">
      <span className="flex min-w-0 items-center gap-2 px-1.5 text-xs font-medium text-muted-foreground"><span className="tabular-nums text-foreground">{selected.size}</span><span>{selected.size === 1 ? "selecionado" : "selecionados"}</span></span>
      <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => setSelected(selected.size === shown.length ? new Set() : new Set(shown.map((d) => d.id)))}>{selected.size === shown.length && shown.length > 0 ? "Desmarcar todos" : "Selecionar todos"}</Button>
      <div className="border-l border-border pl-1"><Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive" title="Excluir selecionados" aria-label="Excluir selecionados" disabled={!selected.size} onClick={removeSelected}><Trash2 /></Button></div>
    </div>}
    {documents.length > 0 && <>
      <label className="search-box"><Search /><input type="search" placeholder="Buscar nome, texto, pasta ou etiqueta" aria-label="Buscar arquivos" value={query} onChange={(e) => setQuery(e.target.value)} />
        {query && <Button variant="ghost" size="icon" aria-label="Limpar busca" onClick={() => setQuery("")}><X size={16} /></Button>}</label>
      <div className="folder-chips" role="tablist" aria-label="Pastas">
        <Button variant="ghost" role="tab" aria-selected={folder === null} className={folder === null ? "active" : ""} onClick={() => setFolder(null)}>Todos <span>{documents.length}</span></Button>
        {folders.map((name) => <Button variant="ghost" role="tab" key={name} aria-selected={folder === name} className={folder === name ? "active" : ""} onClick={() => setFolder(name)}>
          {name} <span>{documents.filter((d) => folderOf(d) === name).length}</span></Button>)}
      </div>
      {tags.length > 0 && <label className="library-tag-filter"><Tags /><select aria-label="Filtrar por etiqueta" value={tag ?? ""} onChange={(e) => setTag(e.target.value || null)}><option value="">Todas as etiquetas</option>{tags.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>}
    </>}
    {documents.length === 0 ? <div className="empty-history"><div className="empty-icon"><FileText /></div><div><h3>Ainda nÃ£o hÃ¡ PDFs por aqui</h3><p>Seus documentos salvos aparecerÃ£o aqui.</p></div></div>
    : shown.length === 0 ? <div className="empty-history"><Search /><p>Nenhum PDF encontrado.</p></div>
    : <div className="history-list">{shown.map((doc) => <article className="document-row" key={doc.id}>
        {selecting && <input type="checkbox" className="h-5 w-5 shrink-0 accent-primary" aria-label={`Selecionar ${doc.name}`} checked={selected.has(doc.id)} onChange={() => toggle(doc.id)} />}
        {doc.thumbnail ? <img src={doc.thumbnail} alt="Capa do PDF" loading="lazy" decoding="async" /> : <FileText aria-hidden="true" />}
        <div className="document-info">
          <Button variant="link" className="h-auto p-0 max-w-full justify-start text-foreground" title={`Abrir ${doc.name}`} onClick={() => onOpen(doc)}><h3>{doc.name}</h3></Button>
          <p className="tabular-nums">{new Date(doc.created).toLocaleDateString("pt-BR")} Â· {doc.pages} {doc.pages === 1 ? "pÃ¡gina" : "pÃ¡ginas"} Â· {(doc.blob.size / 1024).toFixed(0)} KB</p>
          <span className="folder-tag">{folderOf(doc)}{doc.text ? " Â· texto lido" : ""}</span>
          {!!doc.tags?.length && <div className="document-tags">{doc.tags.map((value) => <Button key={value} variant="ghost" size="sm" onClick={() => setTag(value)}><Tags />{value}</Button>)}</div>}
        </div>
        <div className="row-actions">
          <Button variant="ghost" size="icon" title={doc.text !== undefined ? "Ver texto" : "Ler texto"} aria-label={`Ler texto de ${doc.name}`} disabled={!!reading} onClick={() => void readText(doc)}>
            {reading?.id === doc.id ? <Loader2 className="animate-spin" /> : <ScanText />}</Button>
          <Button variant="ghost" size="icon" title="Compartilhar PDF" aria-label={`Compartilhar ${doc.name}`} onClick={() => onShare(doc)}><Share2 /></Button>
          <Button variant="ghost" size="icon" title="Baixar PDF" aria-label={`Baixar ${doc.name}`} onClick={() => downloadPDF(doc.blob, doc.name)}><ArrowDownToLine /></Button>
          <Button variant="ghost" size="icon" title="Excluir PDF" aria-label={`Excluir ${doc.name}`} onClick={() => onRemove(doc)}><Trash2 /></Button>
        </div>
        {reading?.id === doc.id && <div className="reading-progress" role="status"><span className="tabular-nums">{reading.total ? `Lendo ${reading.done} de ${reading.total}` : "Preparando leituraâ€¦"}</span><progress className="ocr-progress" aria-label="Progresso da leitura" max={reading.total || 1} value={reading.total ? reading.done : 0} /></div>}
      </article>)}</div>}
    {textOf && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={`Texto de ${textOf.name}`}>
      <section className="crop-modal text-modal">
        <header><h2 className="truncate">Texto de {textOf.name}</h2><Button variant="ghost" size="icon" aria-label="Fechar texto" onClick={() => setTextOf(null)}><X /></Button></header>
        <textarea readOnly value={textOf.text || "Nenhum texto encontrado neste PDF."} aria-label="Texto reconhecido" />
        <footer><Button onClick={() => void navigator.clipboard.writeText(textOf.text ?? "").then(() => onReport("Texto copiado."), () => onReport("NÃ£o foi possÃ­vel copiar.", true))}><Copy />Copiar texto</Button></footer>
      </section>
    </div>}
    {organizing && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={`Organizar ${organizing.name}`} onKeyDown={(e) => { if (e.key === "Escape") setOrganizing(null); }}>
      <form className="crop-modal organize-modal" onSubmit={(e) => { e.preventDefault(); void organize(); }}>
        <header><Button type="button" variant="ghost" size="icon" aria-label="Voltar para Arquivos" onClick={() => setOrganizing(null)}><ArrowLeft /></Button><h2 className="truncate">Organizar {organizing.name}</h2></header>
        <div className="organize-fields">
          <label className="field"><span>Pasta</span><input autoFocus list="library-folders" aria-label="Pasta do PDF" value={folderName} onChange={(e) => setFolderName(e.target.value)} /></label>
          <datalist id="library-folders">{folders.map((value) => <option key={value} value={value} />)}</datalist>
          <label className="field"><span>Etiquetas (separadas por vÃ­rgula)</span><input aria-label="Etiquetas do PDF" value={tagNames} onChange={(e) => setTagNames(e.target.value)} placeholder="Trabalho, contratos, 2026" /></label>
          <div className="document-tags">{tags.map((value) => <Button type="button" variant="outline" size="sm" key={value} onClick={() => setTagNames(parseTags(`${tagNames},${value}`).join(", "))}><Plus />{value}</Button>)}</div>
        </div>
        <footer><Button type="button" variant="outline" onClick={() => setOrganizing(null)}>Cancelar</Button><Button type="submit" disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <FolderInput />}Salvar organizaÃ§Ã£o</Button></footer>
      </form>
    </div>}
  </section>;
}
