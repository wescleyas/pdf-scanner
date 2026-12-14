import { useBackButton } from "@/hooks/use-back-button";
import { useEffect, useRef, useState } from "react";
import { Camera, X, ImagePlus, Check, Loader2, RotateCw, SwitchCamera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { vibrate } from "@/lib/scanner/feedback";
export function CameraCapture({
  onCapture,
  onClose,
  onImport,
  single = false,
}: {
  onCapture: (images: string[]) => void;
  onClose: () => void;
  onImport: () => void;
  single?: boolean;
}) {
  useBackButton(true, onClose);
  const video = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [batch, setBatch] = useState(false);
  const [front, setFront] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setError("");
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error("Câmera indisponível neste navegador.");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: front ? "user" : "environment",
            width: { ideal: 1920 },
            height: { ideal: 1440 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play();
          setReady(true);
        }
      } catch (e) {
        if (!cancelled) {
          const name = e instanceof DOMException ? e.name : "";
          setError(name === "NotAllowedError" || name === "SecurityError"
            ? "Acesso negado. No cadeado do navegador, permita a câmera e toque em Tentar novamente."
            : name === "NotFoundError" ? "Nenhuma câmera foi encontrada. Você pode importar fotos da galeria."
              : name === "NotReadableError" ? "A câmera está ocupada. Feche outros aplicativos que a estejam usando e tente novamente."
                : "Não foi possível acessar a câmera. Tente novamente ou importe suas imagens.");
        }
      }
    }
    void start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [front, retry]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  function capture() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d")?.drawImage(v, 0, 0);
    const image = canvas.toDataURL("image/jpeg", 0.92);
    vibrate(12);
    if (batch && !single) setImages((previous) => [...previous, image]);
    else onCapture([image]);
  }
  return (
    <div
      className="camera-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={single ? "Tirar foto" : "Escanear com câmera"}
    >
      <video ref={video} autoPlay playsInline muted className="camera-video" />
      <div className="camera-top">
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar câmera">
          <X />
        </Button>
        <span>{single ? "Tirar foto" : "Escanear documento"}</span>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setFront((v) => !v)}
          aria-label="Trocar câmera"
        >
          <SwitchCamera />
        </Button>
      </div>
      {error ? (
        <div className="camera-error" role="alert">
          <Camera size={48} />
          <h2>Câmera indisponível</h2>
          <p>{error}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => setRetry((value) => value + 1)}><RotateCw />Tentar novamente</Button>
            <Button variant="outline" onClick={onImport}><ImagePlus />Importar da galeria</Button>
          </div>
        </div>
      ) : !ready ? (
        <div className="camera-error">
          <Loader2 className="animate-spin" />
          <p>Abrindo câmera…</p>
        </div>
      ) : (
        <div className="viewfinder">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      <div className="camera-bottom">
        {!single && <div className="camera-modes">
          <Button variant={!batch ? "default" : "ghost"} onClick={() => setBatch(false)}>
            Página única
          </Button>
          <Button variant={batch ? "default" : "ghost"} onClick={() => setBatch(true)}>
            Várias páginas
          </Button>
        </div>}
        <div className="capture-controls">
          <div className="capture-thumb">
            {images.at(-1) && (
              <>
                <img src={images.at(-1)} alt="Última captura" />
                <span>{images.length}</span>
              </>
            )}
          </div>
          <Button
            className="capture-button"
            onClick={capture}
            disabled={!ready}
            aria-label={single ? "Tirar foto" : "Capturar página"}
          >
            <Camera />
          </Button>
          <Button variant="ghost" disabled={!images.length} onClick={() => onCapture(images)}>
            <Check />
            Concluir{images.length ? ` (${images.length})` : ""}
          </Button>
        </div>
      </div>
    </div>
  );
}
