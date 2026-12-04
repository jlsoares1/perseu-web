# Perseu Counterintelligence: site institucional

Site estático publicado em <https://perseucounterintelligence.com> pelo GitHub Pages.

## Estrutura

- `docs/`: o site publicado. O GitHub Pages serve esta pasta da branch `main`.
  - `index.html`, `styles.css`, `app.js`: página principal (PT/EN, casos em dossiê, globo em canvas).
  - `privacidade/`: página de privacidade.
  - `a-perseu/`, `metodo/`, `publicacoes/`, `casos/`: endereços do site anterior, que levam à seção correspondente. São gerados pelo build; não editar à mão.
  - `404.html`, `robots.txt`, `sitemap.xml` e as imagens.
  - `CNAME`: o domínio do site. Não apagar: sem ele o GitHub deixa de responder pelo domínio.
- `tools/build.mjs`: passo de build (Node 18 ou mais recente, sem dependências).

## Editar e publicar

1. Altere os arquivos em `docs/`.
2. Rode `node tools/build.mjs`. Ele redesenha o globo estático dentro de `styles.css`, regenera os redirecionamentos e monta `perseu-novo-site.html`, a página inteira em um arquivo só (fica fora do repositório).
3. Faça `git commit` e `git push` na branch `main`. O GitHub publica em cerca de um minuto.

## Ver no computador

```
python -m http.server 4173 --directory docs
```

Depois, abrir <http://localhost:4173/>.
