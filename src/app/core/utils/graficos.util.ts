import type ApexCharts from 'apexcharts';

export type OpcoesGrafico = ApexCharts.ApexOptions;

export const CORES_APEX = ['#b69af7', '#dfa0c1', '#80a7d8', '#a6a6af', '#63c6c3', '#e0b86e'];
export const CORES_APEX_CLARO = ['#7045c4', '#b34e85', '#4272a8', '#65656e', '#147c79', '#94621d'];

export const TEMA_APEX: NonNullable<OpcoesGrafico['theme']> = { mode: 'dark' };

export const GRID_APEX: NonNullable<OpcoesGrafico['grid']> = {
  borderColor: '#333338',
  strokeDashArray: 3,
  padding: { left: 6, right: 6 },
};

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const TOOLTIP_APEX: NonNullable<OpcoesGrafico['tooltip']> = {
  theme: 'dark',
  y: { formatter: (valor: number) => moeda.format(valor) },
};

/** Impede que rótulos de dados importados sejam interpretados como marcação HTML. */
export function rotuloSeguroGrafico(rotulo: string): string {
  return rotulo.replace(/[<>&]/g, (caractere) => {
    const substituicoes: Record<string, string> = { '<': '‹', '>': '›', '&': '＆' };
    return substituicoes[caractere] ?? caractere;
  });
}
