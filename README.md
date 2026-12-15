# PDF&Scanner

Leitor de PDF e scanner de documentos que rodam **inteiros no dispositivo**. O mesmo código vira site, app Android (APK) e programa para Windows.

## O que o leitor faz

O leitor é o centro do produto:

- **Rolagem contínua** com página inteira ou largura ajustada, zoom de 50% a 400% que **re-renderiza nítido** (sem esticar bitmap) e atalhos de teclado. Depois do zoom, a página cresce de verdade e o palco rola nos dois eixos, mantendo o ponto central da leitura.
- **Leitor padrão no Android**: o APK responde a `VIEW` de `application/pdf`, aparece em "Abrir com" (inclusive em gerenciadores que enviam `content://` ou binário genérico) e pode ser marcado como padrão.
- **Baixar e compartilhar no celular**: o APK grava em `Downloads/PDF&Scanner` (MediaStore, sem permissão no Android 10+) e abre a folha nativa de compartilhamento com o arquivo anexado; no navegador continuam o download e o `navigator.share`.
- **Miniaturas** com carregamento sob demanda: a barra lateral no computador e uma gaveta no celular.
- **Contador e salto de página**, barra de progresso, retomada automática da última página lida.
- **Busca no texto** e **leitura em voz alta** com as vozes locais do aparelho.
- **Exportar páginas em PNG** (sem perdas), compartilhar e baixar o PDF original.
- **Tela cheia/imersivo**, rotação de visualização, gesto de pinça e deslize para trocar de página.
- Renderização **preguiçosa e limitada por orçamento de pixels**, para abrir PDFs grandes em celular sem travar.

## Stack

React 19 · TypeScript · Vite · Tailwind CSS v4 · shadcn/ui (Radix) · React Router 7 · PDF.js · pdf-lib · Electron (Windows) · Capacitor (Android).

O projeto original do Lovable foi migrado de TanStack Start para uma SPA Vite + React Router. Todo o processamento (PDF, OCR, planilhas, imagens, vídeo, leitura) continua **somente no navegador**, sem servidor.

## Rodar

```sh
npm install
npm run dev
```

Build de produção:

```sh
npm run build
npm run preview
```

Testes e tipagem:

```sh
npm test
npm run typecheck
```

## Programa para computador (Windows)

```sh
npm run desktop:build
```

Gera em `release/`:

- `PDF-Scanner-Setup-<versão>.exe` — instalador (NSIS, atalho na área de trabalho);
- `PDF-Scanner-Portable-<versão>.exe` — versão portátil, sem instalação.

Para abrir em modo desenvolvimento:

```sh
npm run desktop:dev
```

## APK Android

O projeto nativo já está em `android/` (Capacitor 8). Pré-requisitos: JDK 21, Android SDK com `platforms;android-36` e `build-tools;36.0.0`.

```sh
npm run android:sync
cd android
gradlew.bat assembleRelease
```

O APK sai em `android/app/build/outputs/apk/release/app-release.apk`.

Para assinar a versão de release, crie `android/keystore.properties` (fora do Git):

```properties
storeFile=../pdfscanner-release.keystore
storePassword=...
keyAlias=pdfscanner
keyPassword=...
```

Sem esse arquivo o Gradle gera o APK sem assinatura de release.

## Site publicado e atualizações em tempo real

O site fica em **https://wescleyas.github.io/pdf-scanner/** (branch `gh-pages`). Para publicar uma nova versão:

```sh
powershell -ExecutionPolicy Bypass -File scripts/deploy-pages.ps1
```

O script roda `npm run build:pages` (base `/pdf-scanner/` + cópia `404.html` para as rotas) e envia o `dist` para o branch `gh-pages`.

**Como o APK recebe as atualizações:** ele abre com o bundle local (funciona offline) e, em segundo plano, consulta `version.json` publicado no Pages. Se a versão publicada for mais nova que a instalada, o app troca automaticamente para a versão publicada (`?v=<versão>`). Basta publicar de novo — quem tem o APK recebe a atualização na próxima abertura, sem reinstalar. A lógica está em `src/lib/live-update.ts` e só é ativada dentro da WebView do Capacitor.

## Privacidade

Nenhum documento sai do aparelho: PDFs, imagens e OCR são processados no navegador/WebView e guardados em IndexedDB. Não há conta, telemetria de documentos nem upload.

## Estrutura

```
src/
  App.tsx                  rotas React Router
  pages/                   telas (Scan, Arquivos, Ferramentas)
  components/scanner/      scanner, ferramentas e o leitor (PDFReader.tsx)
  styles.css               base Tailwind + telas herdadas
  theme.css                novo sistema visual, shell e leitor
  lib/scanner, lib/media    processamento local
electron/                  main + preload do app desktop
scripts/                   ícones e utilidades de build
```
