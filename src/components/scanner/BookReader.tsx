import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Minus,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToolGuide } from "./ToolGuide";
import { useBackButton } from "@/hooks/use-back-button";
import {
  getReadingState,
  keepReadingState,
  readBook,
  readingKey,
  type ReadingState,
} from "@/lib/media/reading";
import { SpeechControls } from "./SpeechControls";
export function BookReader({ onBack }: { onBack: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const restoreScroll = useRef(0);
  const [file, setFile] = useState<File | null>(null);
  const [chapters, setChapters] = useState<{ title: string; text: string }[]>([]);
  const [key, setKey] = useState("");
  const [state, setState] = useState<ReadingState>({
    chapter: 0,
    scroll: 0,
    font: 18,
    bookmarks: [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useBackButton(!!file, () => {
    setFile(null);
    setChapters([]);
  });
  useEffect(() => {
    if (!file) return;
    let active = true;
    setBusy(true);
    setError("");
    setKey("");
    setNotice("");
    setChapters([]);
    void (async () => {
      try {
        const [loaded, id] = await Promise.all([readBook(file), readingKey(file)]);
        let saved: ReadingState | undefined;
        try {
          saved = await getReadingState(id);
        } catch {
          if (active)
            setNotice(
              "A leitura está disponível, mas a posição não poderá ser guardada neste navegador.",
            );
        }
        if (active) {
          restoreScroll.current = saved?.scroll || 0;
          setState(
            saved
              ? { ...saved, chapter: Math.min(loaded.length - 1, saved.chapter) }
              : { chapter: 0, scroll: 0, font: 18, bookmarks: [] },
          );
          setChapters(loaded);
          setKey(id);
        }
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Não foi possível abrir este livro. Escolha um EPUB sem proteção ou TXT.",
          );
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [file]);
  useEffect(() => {
    if (!key || !chapters.length) return;
    const timer = setTimeout(() => {
      void keepReadingState(key, state).catch(() =>
        setNotice("Não foi possível guardar a posição de leitura neste navegador."),
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [key, state, chapters]);
  useEffect(() => {
    if (!chapters.length || !stage.current) return;
    stage.current.scrollTop = restoreScroll.current;
    restoreScroll.current = 0;
  }, [chapters, state.chapter]);
  const current = chapters[state.chapter];
  const go = (chapter: number) => setState((old) => ({ ...old, chapter, scroll: 0 }));
  return (
    <section className="pdf-tool" aria-label="Leitor de livros e textos">
      <div className="tool-section-heading">
        <div className="tool-title">
          <Button
            variant="ghost"
            size="icon"
            title="Voltar"
            aria-label="Voltar à etapa anterior"
            onClick={() => {
              if (file) {
                setFile(null);
                setChapters([]);
              } else onBack();
            }}
          >
            <ArrowLeft />
          </Button>
          <h2>Livros e textos</h2>
        </div>
        <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          <BookOpen />
          Abrir EPUB ou TXT
        </Button>
      </div>
      <ToolGuide tool="books" />
      <input
        ref={input}
        className="hidden"
        type="file"
        accept=".epub,.txt,application/epub+zip,text/plain"
        aria-label="Selecionar livro ou texto"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setFile(f);
          e.target.value = "";
        }}
      />
      {error && (
        <p className="form-message error-message" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="form-message" role="status">
          {notice}
        </p>
      )}
      {busy ? (
        <div className="lazy-fallback" aria-busy="true">
          <Loader2 className="animate-spin" />
        </div>
      ) : !current ? (
        <div className="empty-history">
          <BookOpen />
          <p>Nenhum livro ou texto aberto.</p>
        </div>
      ) : (
        <>
          <div className="media-toolbar">
            <label className="field">
              <span>Capítulo</span>
              <select value={state.chapter} onChange={(e) => go(Number(e.target.value))}>
                {chapters.map((c, index) => (
                  <option key={index} value={index}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="outline"
              size="icon"
              aria-label="Diminuir letra"
              title="Diminuir letra"
              disabled={state.font <= 14}
              onClick={() => setState((s) => ({ ...s, font: s.font - 2 }))}
            >
              <Minus />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Aumentar letra"
              title="Aumentar letra"
              disabled={state.font >= 30}
              onClick={() => setState((s) => ({ ...s, font: s.font + 2 }))}
            >
              <Plus />
            </Button>
            <Button
              variant={state.bookmarks.includes(state.chapter) ? "secondary" : "outline"}
              size="icon"
              title="Marcar capítulo"
              aria-label="Marcar capítulo"
              aria-pressed={state.bookmarks.includes(state.chapter)}
              onClick={() =>
                setState((s) => ({
                  ...s,
                  bookmarks: s.bookmarks.includes(s.chapter)
                    ? s.bookmarks.filter((b) => b !== s.chapter)
                    : [...s.bookmarks, s.chapter],
                }))
              }
            >
              <Bookmark />
            </Button>
          </div>
          {state.bookmarks.length > 0 && (
            <label className="field">
              <span>Marcadores</span>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) go(Number(e.target.value) - 1);
                }}
              >
                <option value="">Ir a um capítulo marcado</option>
                {state.bookmarks.map((index) => (
                  <option key={index} value={index + 1}>
                    {chapters[index]?.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div
            ref={stage}
            className={`book-stage book-font-${state.font}`}
            aria-label="Texto do livro"
            onScroll={(e) => {
              const scroll = e.currentTarget.scrollTop;
              setState((s) => ({ ...s, scroll }));
            }}
          >
            <h3>{current.title}</h3>
            {current.text.split(/\n\s*\n/).map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
          <div className="media-toolbar">
            <Button
              variant="outline"
              size="icon"
              title="Capítulo anterior"
              aria-label="Capítulo anterior"
              disabled={state.chapter === 0}
              onClick={() => go(state.chapter - 1)}
            >
              <ChevronLeft />
            </Button>
            <span>
              {state.chapter + 1} / {chapters.length}
            </span>
            <Button
              variant="outline"
              size="icon"
              title="Próximo capítulo"
              aria-label="Próximo capítulo"
              disabled={state.chapter + 1 >= chapters.length}
              onClick={() => go(state.chapter + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
          <SpeechControls text={current.text} />
        </>
      )}
    </section>
  );
}
