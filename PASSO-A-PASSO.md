# Fresta Checklist — passo a passo para publicar

## 1. Subir os arquivos no GitHub
Repositório: `frestachecklist-prog/fresta-checklist` (ele está vazio, por isso a Vercel reclamou).

1. Abra o repositório no GitHub.
2. Clique em **Add file → Upload files**.
3. Arraste **todo o conteúdo** desta pasta `site/` (não a pasta em si): `package.json`, `app`, `components`, `lib`, `public`, `schema.sql` e os demais arquivos.
4. Clique em **Commit changes**.

> Se arrastar pasta não funcionar, use **Add file → Create new file**, digite o caminho completo com barras (ex.: `app/page.tsx`) e cole o conteúdo do arquivo.

## 2. Criar o banco no Supabase
1. Supabase → **New project** → nome `fresta-checklist`, guarde a senha do banco.
2. **SQL Editor** → cole o conteúdo de `schema.sql` → **Run**. Ele cria tabelas novas, não altera nada existente.
3. **Project Settings → API**: copie a **Project URL** e a chave pública (`anon` / `publishable`). A chave secreta nunca vai para o chat nem para o GitHub.

## 3. Importar na Vercel
1. Vercel → **Add New → Project** → importe `frestachecklist-prog/fresta-checklist`.
2. Em **Environment Variables**, adicione (Production):
   - `NEXT_PUBLIC_SUPABASE_URL` = URL do projeto Supabase
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = chave pública
3. Clique em **Deploy** e aguarde ficar **Ready**.

Pronto: o site abre em modo demonstração até o login ser ligado na próxima etapa.
