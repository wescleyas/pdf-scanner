import type { ScanPage } from "./document";
import type { ImagesPerPage } from "./page-layout";
import type { SavedPDF } from "./storage";

// Each page (Escanear, Arquivos, Ferramentas) mounts its own ScanApp, so the
// document being scanned and the loaded PDF list live here to survive navigation.
export const session: {
  pages: ScanPage[];
  selected: number;
  name: string;
  perPage: ImagesPerPage;
  documents: SavedPDF[] | null;
} = { pages: [], selected: 0, name: "", perPage: 1, documents: null };
