/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        preto: 'var(--fundo-aplicacao)',
        roxo: 'var(--acao-primaria)',
        rosa: 'var(--cor-rosa)',
      },
      boxShadow: {
        suave: '0 10px 25px -10px rgba(0,0,0,0.5)',
      },
      borderRadius: {
        xl: '1rem',
        '2xl': '1.25rem',
      },
      transitionTimingFunction: {
        elegante: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
