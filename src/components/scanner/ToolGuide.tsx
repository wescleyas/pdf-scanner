import { useId, useState } from "react";
import { ChevronDown, CircleHelp, Lightbulb, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export type GuideKey = "merge" | "reader" | "compress" | "split" | "images" | "sign" | "spreadsheet" | "annotate" | "searchable" | "redact" | "image-studio" | "video-studio" | "books" | "voice" | "capture";
type Guide = { benefit: string; steps: string[]; tip: string };

export const TOOL_SUMMARY: Record<GuideKey, string> = {
  merge: "Una vários PDFs em um só",
  reader: "Leia PDFs em tela cheia",
  compress: "Deixe o PDF mais leve",
  split: "Separe as páginas que quiser",
  images: "Transforme fotos em PDF",
  sign: "Assine com o dedo ou mouse",
  spreadsheet: "Converta planilhas em PDF",
  annotate: "Destaques, desenhos e comentários",
  searchable: "Reconhecimento de texto em português",
  redact: "Remoção definitiva de áreas sensíveis",
  "image-studio": "Recorte, ajustes, filtros e marcações",
  "video-studio": "Reprodução, cortes, PNG e áudio",
  books: "EPUB, TXT e marcadores de leitura",
  voice: "Textos e PDFs com vozes locais",
  capture: "Foto 3×4 e frente e verso",
};

export const GUIDES: Record<GuideKey, Guide> = {
  merge: {
    benefit: "Junte contratos, comprovantes ou capítulos em um único PDF organizado, pronto para enviar.",
    steps: ["Toque em “Adicionar PDFs” e escolha arquivos válidos e sem senha.", "Arraste pela alça ou use as setas para ordenar os PDFs; abra as páginas para girar, remover ou reordenar.", "Dê um nome ao arquivo e toque no ícone “Juntar PDF”. Depois, abra, compartilhe ou baixe o resultado."],
    tip: "Com um único PDF, você pode só reorganizar as páginas e salvar.",
  },
  reader: {
    benefit: "Leia qualquer PDF do seu aparelho em tela cheia, sem enviar o arquivo para lugar nenhum.",
    steps: ["Toque em “Abrir PDF” e escolha o arquivo do aparelho.", "Deslize para os lados ou use as setas para trocar de página. Com zoom ou altura preenchida, arraste até a borda da página e deslize de novo, ou toque nas setas laterais. Use os controles de zoom, dois dedos ou toque duplo para ampliar.", "Use a grade para escolher uma página; toque na página para esconder ou mostrar as barras.", "Use “Pesquisar e ouvir PDF” para texto e leitura em voz alta, ou “Baixar páginas em PNG” para escolher páginas e resolução. Várias imagens são baixadas em ZIP."],
    tip: "Ao reabrir o mesmo PDF, a leitura continua de onde você parou.",
  },
  compress: {
    benefit: "Reduza o tamanho do PDF para enviar por e-mail ou WhatsApp sem estourar o limite.",
    steps: ["Toque em “Escolher PDF”.", "Escolha o nível: baixa mantém mais qualidade, alta deixa o arquivo menor.", "Toque em “Comprimir” e confira o novo tamanho."],
    tip: "Comece pelo nível médio; ele costuma equilibrar qualidade e tamanho.",
  },
  split: {
    benefit: "Extraia só as páginas que importam, criando um PDF novo sem alterar o original.",
    steps: ["Toque em “Escolher PDF” e abra um arquivo sem senha.", "Marque as páginas na prévia ou digite um intervalo, como 1-3, 5. Desmarque as páginas que não quer incluir.", "Se necessário, gire e reordene as páginas selecionadas. Confira o nome e toque em “Dividir”.", "Use “Ver prévia” para conferir as páginas selecionadas sem salvar. Na mesma tela, “Dividir” salva em Arquivos; “Compartilhar” e “Baixar PDF” também geram o arquivo se necessário."],
    tip: "Use hífen para intervalos e vírgula para páginas separadas.",
  },
  images: {
    benefit: "Junte fotos da galeria — recibos, anotações, documentos — em um PDF fácil de compartilhar.",
    steps: ["Toque em “Adicionar fotos” e escolha as imagens; elas entram completas, sem recorte automático.", "Arraste pela alça para ordenar, ou use as setas. Em cada foto, use Girar, Recortar ou Remover. O recorte detecta bordas e permite ajustar os quatro cantos e conferir a perspectiva antes de aplicar.", "Escolha 1, 2 ou 3 fotos por página, a orientação e a margem. As fotos mantêm suas proporções.", "Dê um nome e toque em Prévia para abrir o PDF completo sem salvar. Feche o leitor para continuar editando.", "Salvar guarda uma cópia em Arquivos › Fotos em PDF e mantém as fotos na edição. Compartilhar e Baixar usam o documento atual, sem exigir um salvamento anterior."],
    tip: "O arquivo original não é alterado. A prévia, o PDF salvo e o download usam a mesma disposição; após editar, salve de novo para guardar uma nova cópia.",
  },
  sign: {
    benefit: "Assine documentos direto no aparelho, sem imprimir nem escanear de novo.",
    steps: ["Toque em “Escolher PDF”.", "Desenhe sua assinatura no quadro com o dedo ou mouse.", "Escolha a posição e as páginas, depois toque em “Assinar”."],
    tip: "Assine devagar e grande. Esta assinatura desenhada não é uma assinatura digital certificada.",
  },
  spreadsheet: {
    benefit: "Transforme abas e tabelas do Excel em um PDF, com a formatação disponível, sem alterar a planilha original.",
    steps: ["Toque em “Enviar” e selecione XLSX, XLS ou CSV; ou cole um link público do OneDrive e toque no ícone de link.", "Marque a aba desejada: a tela mostra só as tabelas da aba marcada, e só as abas marcadas entram no PDF.", "Em cada tabela, toque no nome das colunas para marcar ou desmarcar; “Marcar tudo” e “Desmarcar tudo” valem para o arquivo inteiro.", "Abra “Ordem das colunas” para reordenar pela alça ou pelas setas. Marque todas as colunas de uma mescla para preservá-la.", "Ajuste orientação e margem. Em “Centralizar”, marque Horizontal, Vertical ou as duas; elas começam desmarcadas. “Nome do arquivo” só dá nome ao arquivo; não é escrito no documento. Use “1 página” apenas se a tabela continuar legível.", "Com mais de uma tabela marcada na mesma aba, elas são agrupadas automaticamente no menor número de páginas, com o mesmo tamanho e margens menores.", "Toque em “Ver prévia” para conferir no leitor. Toque em “Salvar” para guardar o PDF em Arquivos. Em “Baixar”, escolha PDF ou imagem; cada página gera um PNG solto, sem perdas a 600 dpi e sem ZIP. Se o OneDrive bloquear o acesso, abra o link, baixe o Excel e use “Selecionar arquivo”."],
    tip: "Use “Marcar todas” para preservar as colunas e posições. No XLSX, células, espaços vazios, títulos, mesclas e alinhamento mantêm a disposição original, com redução proporcional para caber no papel. Fontes são substituídas por equivalentes; imagens e gráficos não entram. CSV não contém formatação. Confira no leitor antes de exportar; todo o processamento é local. No WhatsApp, anexe o PNG baixado como Documento para manter a qualidade original.",
  },
  annotate: {
    benefit: "Adicione destaques, desenhos e comentários às páginas de uma nova cópia do PDF.",
    steps: ["Toque em “Escolher PDF” e aguarde a página carregar.", "Escolha “Destacar” e arraste sobre uma área, ou “Desenhar” e trace com o dedo ou mouse. Para “Comentário”, escreva o texto e toque na página para posicioná-lo.", "Navegue pelas setas e use “Desfazer” para corrigir a última marca da página.", "Confira o nome e toque em “Salvar anotações”. Abra a nova cópia para revisar antes de baixar ou compartilhar."],
    tip: "A nova cópia usa as páginas visíveis, sem texto original selecionável, camadas ou anexos. Para assinatura desenhada, use Assinar PDF.",
  },
  searchable: {
    benefit: "Reconheça texto em português e crie um PDF em que é possível pesquisar e selecionar palavras.",
    steps: ["Toque em “Escolher PDF” e selecione o documento digitalizado.", "Confira o nome e toque em “Criar PDF pesquisável”. No primeiro uso, aguarde o download do idioma.", "Acompanhe o reconhecimento de cada página e aguarde o resultado sem fechar a ferramenta.", "Abra o PDF, confira o texto reconhecido e só depois compartilhe ou baixe."],
    tip: "Páginas nítidas e bem alinhadas melhoram o reconhecimento, mas podem ocorrer erros. Apenas o idioma é baixado; seu PDF fica no aparelho.",
  },
  redact: {
    benefit: "Remova definitivamente áreas sensíveis de uma nova cópia do PDF antes de compartilhá-la.",
    steps: ["Toque em “Escolher PDF” e aguarde a página carregar.", "Arraste sobre cada dado sensível para marcar toda a área. Use as setas para revisar também as repetições nas outras páginas.", "Corrija marcas com “Desfazer”, confira o nome e marque a confirmação de revisão de todas as páginas.", "Toque em “Criar cópia protegida”, abra o resultado e compartilhe somente a nova cópia."],
    tip: "O original não é alterado e continua contendo os dados. A nova cópia é reconstruída a partir das páginas visíveis, sem camadas, anexos ou texto original recuperável.",
  },
  "image-studio": {
    benefit: "Edite suas fotos no aparelho: recorte, gire, ajuste cores e adicione caneta ou texto.",
    steps: ["Toque em “Abrir” e escolha JPG, PNG ou WebP. Compare “Antes” e “Depois”.", "Em “Recorte”, arraste na imagem para criar uma seleção livre. Arraste dentro dela para mover ou puxe um canto para redimensionar; os campos permitem ajuste numérico. Toque em “Recortar”. Use “Orientação”, “Ajustes” e “Filtros” para editar.", "Em “Marcação”, escolha “Caneta” e desenhe; ou escreva em “Texto” e toque na imagem para posicionar. Toque num texto existente para selecioná-lo e arraste para movê-lo. A seta desfaz a última marca; “Restaurar original” desfaz todas as edições.", "Em “Saída”, escolha formato, largura, qualidade e fundo. Confira o nome e toque em “Baixar”, “Salvar Arquivos”, “Enviar PDF” ou “Compartilhar”. O PDF é salvo em Arquivos e aberto no leitor."],
    tip: "Tudo é processado localmente, sem IA. Metadados e localização são removidos. O tamanho com ≈ é estimado; após gerar, aparece o tamanho exato. Ampliar pode perder nitidez; saídas acima de 16 megapixels não são permitidas. JPG não aceita transparência; PNG e WebP aceitam.",
  },
  "video-studio": {
    benefit: "Exporte um trecho em MP4, remova seu áudio ou salve um quadro do vídeo como PNG.",
    steps: ["Toque em “Escolher vídeo” e selecione um arquivo de até 80 MB que o navegador consiga reproduzir. Use os controles do vídeo para assistir, avançar, ajustar volume e ampliar a tela.", "Confira o campo “Nome”. Pause no quadro desejado e toque em “Quadro PNG”.", "Informe início e fim em segundos. Confira a duração e toque em “Prévia”. Marque “Remover áudio” se desejar.", "Toque em “Exportar MP4” e acompanhe o progresso; “Cancelar” interrompe a exportação. Confira o nome, assista e baixe o vídeo pronto, ou toque em “Novo corte” para continuar no mesmo arquivo."],
    tip: "A exportação depende dos formatos suportados pelo navegador. Se falhar, tente MP4 ou WebM, um arquivo menor ou um trecho mais curto.",
  },
  books: {
    benefit: "Leia capítulos de EPUB ou textos TXT, ajuste a letra e marque capítulos para continuar depois.",
    steps: ["Toque em “Abrir EPUB ou TXT” e selecione um EPUB sem proteção ou um arquivo TXT.", "Escolha o capítulo na lista ou use as setas; ajuste a letra com os ícones de aumentar e diminuir.", "Toque em “Marcar capítulo” para guardar um marcador e use a lista “Marcadores” para retornar.", "Para ouvir o capítulo, escolha uma voz local, ajuste a velocidade e toque em “Ouvir texto”."],
    tip: "A leitura mostra apenas texto, sem imagens ou layout original do EPUB. A posição fica neste navegador quando o armazenamento está disponível; reabra o mesmo arquivo para retomar.",
  },
  voice: {
    benefit: "Ouça um texto colado, um TXT ou o texto selecionável de um PDF com vozes do aparelho.",
    steps: ["Cole seu texto ou toque em “Abrir PDF ou TXT” e escolha um documento de até 20 MB.", "Confira o texto. PDFs que contêm apenas imagens não têm texto disponível para leitura.", "Escolha uma voz local de português brasileiro (pt-BR) e selecione a velocidade exata na lista.", "Toque em “Ouvir texto”; use “Pausar leitura” para pausar e “Parar leitura” para encerrar."],
    tip: "Só são usadas vozes locais pt-BR. Uma gravação não pode ser convertida em voz de leitura pelo navegador; clonagem de voz não está disponível. Se não houver uma voz brasileira disponível, instale uma voz nas configurações de voz ou acessibilidade do aparelho e reabra o aplicativo.",
  },
  capture: {
    benefit: "Prepare fotos 3×4 e organize documentos frente e verso no aparelho.",
    steps: ["Escolha Foto 3 × 4 ou Frente e verso; use Tirar foto/Capturar ou Importar fotos.", "Na foto 3×4, arraste e ajuste o zoom no quadro ampliado para enquadrar o rosto nas guias. Em Fundo, escolha Branco para remover o ambiente, preservar rosto, cabelo, pescoço e ombros e simular uma parede branco-neve com luz suave. Aguarde a prévia, ajuste brilho e contraste e confirme. Baixe PNG/JPEG, refaça ou use no documento.", "Para imprimir fotos, escolha A4 ou 10 × 15 cm e a quantidade. Confira a prévia e baixe a prancha; imprima em tamanho real (100%) para manter 3 × 4 cm.", "Para frente e verso, capture a frente e, na mesma tela, o verso. Em Ajustar bordas, aguarde a detecção automática ou toque em Detectar bordas; arraste os quatro cantos da folha, confira em Prévia e aplique o recorte para corrigir a perspectiva. Use Girar se necessário. No PDF, frente e verso saem com o mesmo tamanho. Retrato coloca o par um abaixo do outro; Paisagem, lado a lado.", "Confira em Prévia, dê um nome e toque em Gerar PDF para guardar em Arquivos. Depois abra, compartilhe ou baixe."],
    tip: "Use boa iluminação. As guias não entram na foto. O fundo branco usa recorte automático no aparelho, sem enviar a foto; o primeiro uso pode demorar para carregar o modelo. Confira cabelos, ombros e contornos antes de confirmar. Cinza claro funciona melhor em fundos lisos. Se a câmera estiver bloqueada, permita seu acesso no navegador ou importe uma foto.",
  },
};

export function ToolGuide({ tool, collapsed = true, compact = false }: { tool: GuideKey; collapsed?: boolean; compact?: boolean }) {
  const bodyId = useId();
  const [open, setOpen] = useState(!collapsed);
  const guide = GUIDES[tool];
  return <aside className={`tool-guide ${open ? "open" : ""} ${compact ? "compact-guide" : ""}`} aria-label="Como usar">
    <Button type="button" variant="ghost" className="tool-guide-head" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((value) => !value)}>
      {compact ? <CircleHelp /> : <Sparkles />}<span>{compact ? "Ajuda" : guide.benefit}</span><ChevronDown className="chev" />
    </Button>
    <div id={bodyId} className="tool-guide-body" hidden={!open}>
      {compact && <p className="media-meta">{guide.benefit}</p>}
      <h3 className="mb-3 text-sm font-semibold">Passo a passo</h3>
      <ol>{guide.steps.map((step, i) => <li key={i}><b>{i + 1}</b><span>{step}</span></li>)}</ol>
      <p className="tool-guide-tip"><Lightbulb />{guide.tip}</p>
    </div>
  </aside>;
}
