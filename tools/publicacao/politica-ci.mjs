import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const sha = /^[a-f0-9]{40}$/;
const visual =
  /^(?:public\/|src\/assets\/|src\/.*\.(?:html|css|scss|sass|less|svg|png|webp|jpg|woff2?)$|src\/.*\.(?:component|page)\.ts$|src\/(?:index\.html|styles\.[^/]+)$|(?:angular|package|package-lock|tailwind\.config|postcss\.config|\.postcssrc)\.[^/]+$)/i;
const publicacao = /^(?:\.github\/workflows\/|tools\/publicacao\/)/;

export function decidirValidacoes({ evento, destino, arquivos, solicitarCapturas = false }) {
  const release = evento === 'pull_request' && destino === 'master';
  return {
    capturas:
      evento === 'workflow_dispatch'
        ? solicitarCapturas
        : evento === 'pull_request' &&
          (release ||
            arquivos === null ||
            arquivos.some((arquivo) => visual.test(arquivo.replace(/^frontend\//, '')))),
    producao:
      release ||
      evento === 'workflow_dispatch' ||
      arquivos === null ||
      arquivos.some((arquivo) => publicacao.test(arquivo.replace(/^frontend\//, ''))),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const evento = process.env.GITHUB_EVENT_NAME;
  const base = process.env.CASH_BASE_DIFF;
  let arquivos = null;
  if (sha.test(base ?? '')) {
    try {
      arquivos = execFileSync('git', ['diff', '--name-only', '-z', '--no-renames', base, 'HEAD'], {
        encoding: 'utf8',
      })
        .split('\0')
        .filter(Boolean);
    } catch {
      console.log('Base indisponível: aplicar política conservadora de validação.');
    }
  }
  const decisoes = decidirValidacoes({
    evento,
    destino: process.env.GITHUB_BASE_REF,
    arquivos,
    solicitarCapturas: process.env.CASH_GERAR_CAPTURAS === 'true',
  });
  for (const [nome, valor] of Object.entries(decisoes)) {
    console.log(nome + '=' + valor);
    appendFileSync(process.env.GITHUB_OUTPUT, nome + '=' + valor + '\n');
  }
}
