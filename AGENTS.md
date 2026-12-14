# PDF&Scanner — arquitetura

- SPA Vite + React Router 7 (`src/App.tsx`); sem SSR, sem servidor. Rotas: `/`, `/arquivos`, `/ferramentas` e `/historico` redireciona para `/arquivos`. Build empacotado (Electron) usa `HashRouter` automaticamente porque `file://` não tem fallback de rota.
- Mantenha o leitor em `src/components/scanner/PDFReader.tsx` com a API `{ onBack, initialFile, viewerOnly, initialPage, initialRotation }`: várias ferramentas abrem a prévia por ela.
- O leitor é uma grade `pdfr-*`: barra, miniaturas, palco e rodapé. Cada página é um `PageSurface` com `IntersectionObserver`; só páginas próximas renderizam, e páginas distantes liberam o canvas. Zoom re-renderiza na escala final em vez de aplicar transform no bitmap.
- O leitor tem uma única porta de entrada: o botão "Ler PDF" (barra e rodapé) em `ScanApp`. Não exponha o leitor como ferramenta em `PDFTools` nem como card na tela Escanear.
- `.pdfr-pages` usa `width: max-content` + `min-width: 100%` e `.pdfr-page` não tem `max-width`: com zoom, o conteúdo precisa exceder o palco para o `.pdfr-scroll` rolar nos dois eixos. Ao mudar a largura, o leitor reajusta `scrollLeft`/`scrollTop` para manter o centro da leitura; `.pdfr-scroll` define `touch-action: pan-x pan-y` porque o pinch é tratado em JS.
- No APK, `src/lib/pdf-intent.ts` escuta `getLaunchUrl`/`appUrlOpen` do `@capacitor/app` e abre o PDF recebido (o Capacitor serve `content://` via `convertFileSrc`). O `AndroidManifest.xml` declara os filtros `VIEW` de PDF.
- PDF.js é carregado uma vez por sessão (`pdfEngine`) e o worker é configurado nessa carga. Sempre passe o canvas em `page.render({ canvas, viewport, transform })` e cancele a tarefa na limpeza.
- Toda análise de documento (texto, OCR, imagens, planilhas) continua no navegador e sob demanda; nunca em módulo de nível superior.
- Guarde PDFs gerados em IndexedDB; a última página lida fica em `localStorage` com chave por nome/tamanho/data do arquivo.
- Telas pesadas (câmera, recorte, ferramentas, leitor, biblioteca) entram por `React.lazy` no `ScanApp` para não pesar o primeiro carregamento.
- `useBackButton` usa `history.pushState` + pilha própria; cada tela aberta registra uma etapa e o voltar do celular fecha a mais recente. Efeitos repetidos não podem empilhar duas etapas.
- Tema manual em `data-theme` no `<html>`, aplicado por script inline antes da pintura; a chave é `pdfscanner-theme`.
- O leitor tem paleta própria (`--reader-*`), aplicada no contêiner `.pdfr`.
- Electron só carrega `dist/index.html`; `contextIsolation` ligado e nenhum acesso a Node exposto no preload. Links externos vão para o navegador do sistema.
- Capacitor empacota o mesmo `dist` (`webDir`), com `appId com.wescleyas.pdfscanner`. Não adicione service worker.
- Atualizações ao vivo: `src/lib/live-update.ts` só roda na WebView (`https://localhost`), compara `BUILD_VERSION` (gerado por `scripts/prepare-build.mjs`) com `version.json` do Pages e redireciona para a versão publicada quando ela é mais nova. O bundle local continua sendo o fallback offline. Nunca ative esse redirecionamento no site publicado nem no Electron.
- O deploy do Pages é feito por `scripts/deploy-pages.ps1` (branch `gh-pages`), porque o token do GitHub CLI local não tem o escopo `workflow`. Mantenha o build de Pages com `--base=/pdf-scanner/` e `App.tsx` lendo `import.meta.env.BASE_URL` como `basename`.
- Ícones são gerados por `scripts/make-icons.ps1` (`build/icon.ico` e `public/`).
