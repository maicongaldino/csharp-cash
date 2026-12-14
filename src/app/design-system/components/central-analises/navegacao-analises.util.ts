export interface PaginaAnalise {
  id: string;
  rotulo: string;
}

export interface GrupoAnalises {
  id: string;
  rotulo: string;
  paginas: readonly PaginaAnalise[];
}

export function paginaAdjacente(
  paginas: readonly PaginaAnalise[],
  atual: string,
  direcao: -1 | 1,
): string {
  const indice = Math.max(
    0,
    paginas.findIndex((pagina) => pagina.id === atual),
  );
  return paginas[Math.max(0, Math.min(paginas.length - 1, indice + direcao))]?.id ?? atual;
}

export function direcaoDeslize(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}
