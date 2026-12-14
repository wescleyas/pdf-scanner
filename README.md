# PDF&Scanner

Leitor de PDF e scanner de documentos que rodam **inteiros no dispositivo**. O mesmo código vira site, app Android (APK) e programa para Windows.

## O que o leitor faz

O leitor é o centro do produto:

- **Rolagem contínua** com página inteira ou largura ajustada, zoom de 50% a 400% que **re-renderiza nítido** (sem esticar bitmap) e atalhos de teclado.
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

Pré-requisitos: JDK 21, Android SDK com `platforms;android-36` e `build-tools;36.0.0`.

```sh
npx cap add android        # só na primeira vez
npm run android:sync
cd android
gradlew.bat assembleRelease
```

O APK sai em `android/app/build/outputs/apk/release/`.

Para assinar a versão de release, crie `android/keystore.properties`:

```properties
storeFile=../pdfscanner.keystore
storePassword=...
keyAlias=pdfscanner
keyPassword=...
```

Sem esse arquivo o Gradle gera o APK sem assinatura de release (instalável apenas se assinado depois).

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
