import { lazy, Suspense } from "react";
import { Camera, Film, Volume2 } from "lucide-react";
import type { SavedPDF } from "@/lib/scanner/storage";
export type ProductivityTool =
  | "video-studio"
  | "voice"
  | "capture";
export const productivityChoices = [
  {
    id: "video-studio",
    title: "Estúdio de vídeos",
    subtitle: "Reprodução, cortes, PNG e áudio",
    icon: Film,
    category: "Vídeo",
  },
  {
    id: "voice",
    title: "Leitura em voz alta",
    subtitle: "Textos e PDFs com vozes locais",
    icon: Volume2,
    category: "Leitura",
  },
  {
    id: "capture",
    title: "Captura especializada",
    subtitle: "Foto 3×4 e frente e verso",
    icon: Camera,
    category: "Captura",
  },
] as const;
const VideoStudio = lazy(() => import("./VideoStudio").then((m) => ({ default: m.VideoStudio })));
const VoiceReader = lazy(() => import("./VoiceReader").then((m) => ({ default: m.VoiceReader })));
const SpecialCapture = lazy(() =>
  import("./SpecialCapture").then((m) => ({ default: m.SpecialCapture })),
);
export function ProductivityScreen({
  tool,
  onBack,
  onSaved,
}: {
  tool: ProductivityTool;
  onBack: () => void;
  onSaved: (doc: SavedPDF) => void;
}) {
  return (
    <Suspense fallback={<div className="lazy-fallback" aria-busy="true" />}>
      {tool === "video-studio" ? (
        <VideoStudio onBack={onBack} />
      ) : tool === "voice" ? (
        <VoiceReader onBack={onBack} />
      ) : (
        <SpecialCapture onBack={onBack} onSaved={onSaved} />
      )}
    </Suspense>
  );
}
