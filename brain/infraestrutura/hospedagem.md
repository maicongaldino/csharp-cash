# Hospedagem
GitHub Pages, branch gh-pages existente. README contém scripts build:ghpages e deploy:ghpages; funcionamento não verificado. Validar base href, rotas SPA, cache, MIME WASM se aplicável e ausência de headers especiais exigidos. Não publicar nesta tarefa.

SQLite WASM/OPFS aprovado; iniciar com opfs-sahpool sem COOP/COEP. Validar HTTPS, MIME application/wasm, caminhos de Worker/assets e cache PWA. A investigação validou localhost/subdiretório simulado, não Pages real. Avaliar futuramente hospedagem estática com controle de headers; nenhuma contratação autorizada. Mudança de origem exige exportar .db e restaurar no destino.
