const TIPOS_IMAGEM_PERMITIDOS = new Set(['image/jpeg', 'image/png', 'image/webp']);
const TAMANHO_MAXIMO_BRUTO_BYTES = 5 * 1024 * 1024;
const TAMANHO_MAXIMO_FINAL_BYTES = 32 * 1024;
const DIMENSAO_AVATAR = 128;

const FORMATOS_EXPORTACAO: readonly {
  readonly tipo: 'image/webp' | 'image/jpeg';
  readonly qualidades: readonly number[];
}[] = [
  { tipo: 'image/webp', qualidades: [0.82, 0.72, 0.6] },
  { tipo: 'image/jpeg', qualidades: [0.8, 0.65] },
];

interface ImagemCarregada {
  readonly fonte: CanvasImageSource;
  readonly largura: number;
  readonly altura: number;
  readonly liberar: () => void;
}

function carregarComElementoImagem(arquivo: File): Promise<ImagemCarregada> {
  return new Promise((resolver, rejeitar) => {
    const urlObjeto = URL.createObjectURL(arquivo);
    const imagem = new Image();

    imagem.onload = () => {
      resolver({
        fonte: imagem,
        largura: imagem.naturalWidth,
        altura: imagem.naturalHeight,
        liberar: () => URL.revokeObjectURL(urlObjeto),
      });
    };

    imagem.onerror = () => {
      URL.revokeObjectURL(urlObjeto);
      rejeitar(new Error('Não foi possível ler a imagem selecionada.'));
    };

    imagem.src = urlObjeto;
  });
}

async function carregarImagem(arquivo: File): Promise<ImagemCarregada> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(arquivo);
      return {
        fonte: bitmap,
        largura: bitmap.width,
        altura: bitmap.height,
        liberar: () => bitmap.close(),
      };
    } catch {
      // Fallback para elemento Image quando createImageBitmap não suportar o arquivo.
    }
  }
  return carregarComElementoImagem(arquivo);
}

function calcularBytesBase64(dataUrl: string): number {
  const indiceVirgula = dataUrl.indexOf(',');
  if (indiceVirgula < 0) return Number.POSITIVE_INFINITY;
  const base64 = dataUrl.slice(indiceVirgula + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export async function prepararFotoPerfil(arquivo: File): Promise<string> {
  if (!TIPOS_IMAGEM_PERMITIDOS.has(arquivo.type)) {
    throw new Error('Escolha uma imagem no formato JPG, PNG ou WebP.');
  }
  if (arquivo.size <= 0) {
    throw new Error('Não foi possível ler a imagem selecionada.');
  }
  if (arquivo.size > TAMANHO_MAXIMO_BRUTO_BYTES) {
    throw new Error('A imagem escolhida ultrapassa o limite de 5 MB.');
  }

  const imagem = await carregarImagem(arquivo);
  try {
    if (imagem.largura <= 0 || imagem.altura <= 0) {
      throw new Error('Não foi possível ler as dimensões da imagem selecionada.');
    }

    const lado = Math.min(imagem.largura, imagem.altura);
    const origemX = Math.floor((imagem.largura - lado) / 2);
    const origemY = Math.floor((imagem.altura - lado) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = DIMENSAO_AVATAR;
    canvas.height = DIMENSAO_AVATAR;

    const contexto = canvas.getContext('2d');
    if (!contexto) {
      throw new Error('Seu navegador não suporta o processamento de imagens.');
    }

    contexto.imageSmoothingEnabled = true;
    contexto.imageSmoothingQuality = 'high';
    contexto.drawImage(
      imagem.fonte,
      origemX,
      origemY,
      lado,
      lado,
      0,
      0,
      DIMENSAO_AVATAR,
      DIMENSAO_AVATAR,
    );

    for (const formato of FORMATOS_EXPORTACAO) {
      const prefixoEsperado = `data:${formato.tipo};base64,`;
      for (const qualidade of formato.qualidades) {
        const dataUrl = canvas.toDataURL(formato.tipo, qualidade);
        if (!dataUrl.startsWith(prefixoEsperado)) {
          break;
        }
        if (calcularBytesBase64(dataUrl) <= TAMANHO_MAXIMO_FINAL_BYTES) {
          return dataUrl;
        }
      }
    }

    throw new Error(
      'Não foi possível comprimir a imagem para o tamanho permitido. Tente escolher outra foto.',
    );
  } finally {
    imagem.liberar();
  }
}
