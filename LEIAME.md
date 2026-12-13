# Sítio Palmeirinha 1.0 - passo a passo

Faça de preferência num computador. Siga na ordem.

## 1. Firebase (guarda os dados)
1. Entre em https://console.firebase.google.com com sua conta Google e crie um projeto chamado `sitio-palmeirinha` (pode desativar o Google Analytics).
2. **Authentication** > Vamos começar > método **E-mail/senha** > ativar e salvar.
3. **Firestore Database** > Criar banco de dados > local `southamerica-east1` > **modo de produção**.
4. Na aba **Regras**, apague tudo, cole o conteúdo do arquivo `firestore.rules` e clique em **Publicar**.
5. Engrenagem > **Configurações do projeto** > Seus apps > ícone **</>** (Web) > registre o app.
6. Aparece um bloco `firebaseConfig`. Copie `apiKey`, `authDomain`, `projectId` e `appId` para dentro das aspas no arquivo `config.js` (abra com o Bloco de Notas e salve).

## 2. GitHub (coloca o app no ar)
1. Crie uma conta em https://github.com.
2. **New repository** > nome `sitio-palmeirinha` > **Public** > Create.
3. Clique em **uploading an existing file**, arraste todos os arquivos de dentro da pasta (já com o `config.js` preenchido) e clique em **Commit changes**.
4. **Settings** > **Pages** > Source: *Deploy from a branch* > branch `main`, pasta `/ (root)` > **Save**.
5. Espere alguns minutos. O endereço aparece ali: `https://SEU-USUARIO.github.io/sitio-palmeirinha/`

## 3. Seu cadastro (faça na hora!)
Abra o endereço e crie o primeiro cadastro, que é o seu, de Gestão. Faça isso logo que o app entrar no ar: o primeiro que abrir é quem vira o dono.
Se ainda aparecer "MODO TESTE", o `config.js` não foi preenchido.

## 4. Instalar no celular
- Android (Chrome): menu de três pontos > **Instalar app** ou **Adicionar à tela inicial**.
- iPhone (Safari): botão compartilhar > **Adicionar à Tela de Início**.

## 5. Cadastrar o pessoal
No seu app: **Ajustes** > **Cadastros**. Crie o acesso do Campo e o do seu tio. Depois instale no celular de cada um e entre uma vez.

## 6. Teste antes de usar pra valer
No celular do Campo: Abrir dia > cadastrar um peixe > lançar uma venda > Fechar dia. Confira se apareceu no seu. Depois reabra o dia, exclua a venda e feche de novo.

## Se alguém esquecer a senha
No Firebase, **Authentication** > Users > apague o usuário. No app, desative o cadastro antigo e crie outro. Os lançamentos continuam.
Se for a SUA senha: apague também o documento `sistema/config` no Firestore e faça o passo 3 de novo.

## Versões novas
Troque os arquivos no GitHub, mantendo o seu `config.js`. Toda versão nova precisa de um número novo em `sw.js` e `app.js`. O aviso "Nova versão disponível" aparece no app (ou em Ajustes > Procurar atualização).
