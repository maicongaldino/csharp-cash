import { Injectable } from '@angular/core';
import { Transacao } from '../../shared/models/transacao.model';
import { paraCentavos, reaisComSinal, somarCentavos } from '../repositories/conversao-monetaria';

@Injectable({ providedIn: 'root' })
export class ServicoDeAnalytics {
  montarGraficoBarras(
    transacoes: Transacao[],
    filtroTodoPeriodo: boolean,
    anoMes: string,
  ): { label: string; valor: number; altura: number }[] {
    if (!transacoes.length) return [];
    if (filtroTodoPeriodo) {
      const porMes = new Map<string, number>();
      for (const t of transacoes) {
        if (t.tipo !== 'despesa') continue;
        const chave = t.data.slice(0, 7);
        porMes.set(chave, somarCentavos(porMes.get(chave) ?? 0, paraCentavos(t.valor)));
      }
      const ordenados = Array.from(porMes.entries()).sort((a, b) => a[0].localeCompare(b[0]));
      const valores = ordenados.map(([, v]) => v);
      const valorMaximo = valores.reduce((maximo, valor) => Math.max(maximo, valor), 100);
      return ordenados.map(([chave, valor]) => ({
        label: new Date(
          Number(chave.slice(0, 4)),
          Number(chave.slice(5)) - 1,
          1,
        ).toLocaleDateString('pt-BR', { month: 'short' }),
        valor: reaisComSinal(valor),
        altura: (valor / valorMaximo) * 100,
      }));
    }
    const porDia = new Map<string, number>();
    for (const t of transacoes) {
      if (t.tipo !== 'despesa') continue;
      const chaveDia = t.data.slice(8, 10);
      porDia.set(chaveDia, somarCentavos(porDia.get(chaveDia) ?? 0, paraCentavos(t.valor)));
    }
    const [anoStr, mesStr] = anoMes.split('-');
    const ano = Number(anoStr);
    const mes = Number(mesStr);
    const diasNoMes = new Date(ano, mes, 0).getDate();
    const valores: number[] = [];
    for (let d = 1; d <= diasNoMes; d++) {
      const key = String(d).padStart(2, '0');
      valores.push(porDia.get(key) ?? 0);
    }
    const valorMaximo = valores.reduce((maximo, valor) => Math.max(maximo, valor), 100);
    const resultado: { label: string; valor: number; altura: number }[] = [];
    for (let d = 1; d <= diasNoMes; d++) {
      const key = String(d).padStart(2, '0');
      const valor = porDia.get(key) ?? 0;
      resultado.push({
        label: `${key}/${String(mes).padStart(2, '0')}`,
        valor: reaisComSinal(valor),
        altura: (valor / valorMaximo) * 100,
      });
    }
    return resultado;
  }

  gastosPorCategoria(transacoes: Transacao[], topN = 8): { label: string; valor: number }[] {
    const mapa = new Map<string, number>();
    for (const t of transacoes) {
      if (t.tipo !== 'despesa') continue;
      mapa.set(t.categoria, somarCentavos(mapa.get(t.categoria) ?? 0, paraCentavos(t.valor)));
    }
    return Array.from(mapa.entries())
      .map(([label, valor]) => ({ label, valor: reaisComSinal(valor) }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, topN);
  }

  saldoAcumuladoMensal(transacoes: Transacao[]): { label: string; valor: number }[] {
    const dadosOrdenados = transacoes
      .filter((t) => t.data.length >= 10)
      .sort((a, b) => a.data.localeCompare(b.data));
    const porDia = new Map<string, number>();
    for (const t of dadosOrdenados) {
      const dia = t.data.slice(0, 10);
      const v = (t.tipo === 'despesa' ? -1 : 1) * paraCentavos(t.valor);
      porDia.set(dia, somarCentavos(porDia.get(dia) ?? 0, v));
    }
    const ordenados = Array.from(porDia.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    let acumulado = 0;
    return ordenados.map(([data, centavos]) => {
      acumulado = somarCentavos(acumulado, centavos);
      return { label: data.slice(8, 10) + '/' + data.slice(5, 7), valor: reaisComSinal(acumulado) };
    });
  }
}
