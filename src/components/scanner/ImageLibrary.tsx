import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDownToLine, ArrowLeft, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBackButton } from "@/hooks/use-back-button";
import { listImages, scheduleImageDeletion, imagePendingDeletion, IMAGE_LIBRARY_EVENT, type SavedImage } from "@/lib/media/image-storage";
import { downloadMedia } from "@/lib/media/files";
import { mediaSize } from "@/lib/media/image-editor";

function ImageThumbnail({ image }: { image: SavedImage }) {
  const [url, setUrl] = useState("");
  useEffect(() => { const source = URL.createObjectURL(image.blob); setUrl(source); return () => URL.revokeObjectURL(source); }, [image.blob]);
  return <img src={url || undefined} alt={image.name} loading="lazy" />;
}
export function ImageLibrary() {
  const [images, setImages] = useState<SavedImage[]>([]), [query, setQuery] = useState(""), [open, setOpen] = useState<SavedImage | null>(null), [error, setError] = useState("");
  useBackButton(!!open, () => setOpen(null));
  useEffect(() => {
    let active = true;
    const refresh = () => { void listImages().then((rows) => { if (active) setImages(rows.filter((image) => !imagePendingDeletion(image.id))); }).catch(() => { if (active) setError("Não foi possível abrir as imagens salvas."); }); };
    refresh(); window.addEventListener(IMAGE_LIBRARY_EVENT, refresh);
    return () => { active = false; window.removeEventListener(IMAGE_LIBRARY_EVENT, refresh); };
  }, []);
  if (!images.length && !error) return null;
  return <section className="image-library" aria-label="Imagens salvas"><div className="media-toolbar"><h2>Imagens</h2><label className="media-search"><Search /><input aria-label="Buscar imagens" placeholder="Buscar imagens" value={query} onChange={(e) => setQuery(e.target.value)} /></label></div>
    {error && <p role="alert" className="form-message error-message">{error}</p>}
    <div className="image-library-grid">{images.filter((image) => image.name.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR"))).map((image) => <article className="image-library-item" key={image.id}><Button variant="ghost" className="image-library-open" aria-label={`Abrir ${image.name}`} onClick={() => setOpen(image)}><ImageThumbnail image={image} /><strong>{image.name}</strong><span>{image.width} × {image.height} px · {mediaSize(image.blob.size)}</span></Button><div className="image-buttons"><Button variant="ghost" size="icon" title="Baixar" aria-label={`Baixar ${image.name}`} onClick={() => downloadMedia(image.blob, image.name)}><ArrowDownToLine /></Button><Button variant="ghost" size="icon" title="Excluir" aria-label={`Excluir ${image.name}`} onClick={() => { scheduleImageDeletion(image); setImages((old) => old.filter((entry) => entry.id !== image.id)); }}><Trash2 /></Button></div></article>)}</div>
    {open && createPortal(<div role="dialog" aria-modal="true" aria-label={open.name} className="image-library-view" onKeyDown={(e) => { if (e.key === "Escape") setOpen(null); }}><div className="media-toolbar"><Button autoFocus variant="ghost" size="icon" title="Voltar" aria-label="Fechar imagem" onClick={() => setOpen(null)}><ArrowLeft /></Button><h2>{open.name}</h2><Button variant="outline" size="icon" title="Baixar" aria-label="Baixar imagem aberta" onClick={() => downloadMedia(open.blob, open.name)}><ArrowDownToLine /></Button></div><ImageThumbnail image={open} /><p className="media-meta">{open.width} × {open.height} px · {mediaSize(open.blob.size)}</p></div>, document.body)}
  </section>;
}