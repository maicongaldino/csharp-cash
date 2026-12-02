import type ApexCharts from 'apexcharts';

export type OpcoesGrafico = ApexCharts.ApexOptions;

export const CORES_APEX = [
  '#a78bfa',
  '#f472b6',
  '#818cf8',
  '#c4b5fd',
  '#67e8f9',
  '#fbbf24',
];

export const TEMA_APEX: NonNullable<OpcoesGrafico['theme']> = { mode: 'dark' };

export const GRID_APEX: NonNullable<OpcoesGrafico['grid']> = {
  borderColor: '#30343d',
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
