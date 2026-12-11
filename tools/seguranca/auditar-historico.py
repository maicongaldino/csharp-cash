"""Triagem heurística do histórico alcançável; nunca imprime valores ou nomes de arquivos."""
import collections
import re
import subprocess

def git(*args):
    return subprocess.check_output(["git", *args])

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})")
CPF = re.compile(r"(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)")
FONE = re.compile(r"(?:\+55\s*)?\([1-9]\d\)\s*9?\d{4}[- ]\d{4}(?!\d)")
ARQUIVO = re.compile(
    r"(^|/)(?:\.env(?:\..*)?|.*\.(?:pem|key|pfx|p12|db|sqlite3?|cashbackup|kdbx))$",
    re.I,
)
EXEMPLO = re.compile(r"\.env\.(?:example|sample|template)$", re.I)

def cpf_valido(valor):
    digitos = [int(c) for c in valor if c.isdigit()]
    if len(set(digitos)) == 1:
        return False
    for n in (9, 10):
        soma = sum(digitos[i] * (n + 1 - i) for i in range(n))
        if (soma * 10 % 11) % 10 != digitos[n]:
            return False
    return True

def email_candidato(texto):
    return any(
        not (
            d.lower() in {"example.com", "example.org", "example.net", "users.noreply.github.com"}
            or d.lower().endswith((".test", ".invalid", ".example", ".localhost"))
        )
        for d in EMAIL.findall(texto)
    )

def main():
    objetos = git("rev-list", "--objects", "--all", "--no-object-names").splitlines()
    caminhos = set(git("log", "--all", "--format=", "--name-only", "-z").decode(
        "utf-8", errors="replace").split("\0"))
    suspeitos = sum(bool(ARQUIVO.search(p.strip()) and not EXEMPLO.search(p.strip())) for p in caminhos)
    contagem = collections.Counter()
    with subprocess.Popen(["git", "cat-file", "--batch"], stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE) as proc:
        for oid in objetos:
            proc.stdin.write(oid + b"\n")
            proc.stdin.flush()
            cabecalho = proc.stdout.readline().split()
            if len(cabecalho) != 3:
                raise RuntimeError("Objeto Git não disponível")
            _, tipo, tamanho = cabecalho
            tamanho = int(tamanho)
            dados = proc.stdout.read(tamanho)
            if len(dados) != tamanho or proc.stdout.read(1) != b"\n":
                raise RuntimeError("Leitura Git incompleta")
            if tipo != b"blob":
                continue
            contagem["blobs"] += 1
            if b"\x00" in dados or tamanho > 5 * 1024 * 1024:
                contagem["binarios_ou_grandes"] += 1
                continue
            try:
                texto = dados.decode("utf-8")
            except UnicodeDecodeError:
                contagem["binarios_ou_grandes"] += 1
                continue
            contagem["textos"] += 1
            contagem["email"] += bool(email_candidato(texto))
            contagem["cpf"] += any(cpf_valido(c) for c in CPF.findall(texto))
            contagem["telefone"] += bool(FONE.search(texto))
        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError("Falha ao consultar objetos Git")
    autores = set(git("log", "--all", "--format=%ae%n%ce").decode(
        "utf-8", errors="replace").splitlines())
    print(f"Blobs únicos: {contagem['blobs']}; textos examinados: {contagem['textos']}; "
          f"binários/grandes/não UTF-8: {contagem['binarios_ou_grandes']}")
    print(f"Candidatos por blob (não são confirmação): e-mail={contagem['email']}, "
          f"CPF formatado válido={contagem['cpf']}, telefone formatado={contagem['telefone']}")
    print(f"Caminhos candidatos a arquivos sensíveis: {suspeitos}")
    print(f"Endereços de autoria/committer não noreply ou fictícios: "
          f"{sum(email_candidato(a) for a in autores)}")
    print("Revisão humana necessária: documentos, binários, screenshots, logs, artefatos e falsos positivos.")

if __name__ == "__main__":
    main()
