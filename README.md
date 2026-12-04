# Veris Saúde — Prontuário Digital com Conformidade LGPD

Plataforma web de **Prontuário Digital** projetada para gestão segura de fichas médicas, diagnósticos (CID-10), alergias, receitas digitais, dispensação farmacêutica, exames/OCR, documentos criptografados, geração de PDFs e auditoria de acessos em conformidade com a **LGPD (Lei nº 13.709/2018)**.

---

## Perfis de Acesso

| Perfil (`type`) | Permissões e Escopo (Minimização LGPD) |
| :--- | :--- |
| **`usuario`** (Paciente) | Visualiza resumo sem dados clínicos na tela inicial, consulta sua ficha médica (CNS mascarado em tela), acompanha receitas na farmácia, envia exames/documentos, gera PDFs, gerencia autorizações de acesso e audita quem acessou seus dados (Art. 18). |
| **`medico`** | Localiza apenas pacientes com consentimento ativo (por e-mail ou CNS via hash HMAC), gerencia ficha médica/CID-10/alergias, emite receitas digitais, acessa exames/OCR e gera PDFs clínicos autorizados. |
| **`farmacia`** | Acesso estritamente limitado ao escopo **`receitas`** mediante consentimento do paciente. Atualiza o status de separação/retirada dos itens, imprime receitas e gerencia o catálogo de medicamentos (sem acesso a prontuário, CIDs ou exames). |
| **`rh`** | Cadastra e gerencia contas (Paciente, Médico, Farmácia e RH), acompanha chamados de suporte/DPO e audita **somente** eventos administrativos e de segurança (sem acesso a dados clínicos). |

---

## Arquitetura do Projeto

O projeto adota **MVC (Model–View–Controller)** no back-end (Flask) e **MVVM (Model–View–ViewModel)** no front-end (HTML/CSS/JS):

```text
Projeto_Bruno_A3/
├── README.md
├── .vscode/settings.json               # Configuração Poetry + Live Server (/frontend)
│
├── src/                                # BACK-END — Arquitetura MVC (Flask + SQLAlchemy)
│   ├── pyproject.toml                  # Dependências gerenciadas via Poetry
│   ├── poetry.lock
│   ├── migrations/                     # Migrações Alembic (Flask-Migrate)
│   └── app/
│       ├── __init__.py                 # App Factory (extensões e registro dos controllers)
│       ├── config.py                   # Configurações (ProductionConfig / DevelopmentConfig)
│       ├── models/                     # [M] Model — Entidades do banco e criptografia LGPD
│       │   ├── base.py                 # Instância SQLAlchemy (DeclarativeBase)
│       │   ├── crypto.py               # EncryptedText (Fernet AES+HMAC) e gerar_hash_sensivel
│       │   └── models.py               # 22 tabelas no singular (perfis, clínica, OCR, auditoria)
│       ├── views/                      # [V] View — Serialização e validação JSON (Marshmallow)
│       │   └── schemas.py              # Schemas de entrada/saída com ocultação de campos internos
│       ├── controllers/                # [C] Controller — Blueprints HTTP e controle de acesso
│       │   ├── auth.py                 # /auth (login, register, refresh, logout, recover, termos)
│       │   ├── users.py                # /users (dashboard, ficha, autorizações LGPD, histórico)
│       │   ├── medicos.py              # /medicos (pacientes autorizados, ficha, CID-10, alergias)
│       │   ├── receitas.py             # /receitas (catálogo, prescrições, status na farmácia)
│       │   ├── documentos.py           # /documentos (upload/download criptografado, exames, OCR)
│       │   ├── impressao.py            # /impressao (geração de PDFs via ReportLab)
│       │   ├── rh.py                   # /rh (gestão de contas e auditoria admin/segurança)
│       │   └── suporte.py              # /suporte (chamados técnicos e canal DPO/LGPD)
│       └── services/                   # Camada de serviços auxiliares ao MVC
│           ├── bootstrap.py            # Seed dos 4 perfis base e conta RH padrão da empresa
│           ├── utils.py                # require_roles, verificar_autorizacao_ativa, auditoria, HMAC
│           ├── storage.py              # Validação de magic bytes, SHA-256 e storage Fernet
│           └── pdf_generator.py        # Geração de PDFs (receita, prontuário, exame/OCR, RH)
│
└── frontend/                           # FRONT-END — Arquitetura MVVM (HTML / CSS / JS)
    ├── index.html                      # Ponto de entrada (redireciona para views/index.html)
    ├── assets/
    │   └── css/
    │       └── style.css               # Estilos globais (tema claro/escuro)
    ├── models/                         # [M] Model — Sessão JWT, HTTP, validações e serviços de API
    │   ├── validators.js               # Validações de formulário, formatação e máscara de CNS
    │   ├── apiClient.js                # fetch autenticado, auto-refresh em 401 e download de PDF
    │   └── services.js                 # Repositórios de domínio (AuthModel, PacienteModel, ...)
    ├── viewmodels/                     # [VM] ViewModel — Estado em memória, ações e binding com Views
    │   ├── uiHelpers.js                # Toasts, alertas, tema, header, logout e card de receita
    │   ├── authViewModel.js            # Login, recuperação de senha, cadastro e aceite de termos
    │   ├── pacienteViewModel.js        # Dashboard, prontuário, autorizações, exames e documentos
    │   ├── medicoViewModel.js          # Busca de pacientes, ficha/CID-10/alergias e prescrições
    │   ├── farmaciaViewModel.js        # Receitas autorizadas, dispensação e catálogo
    │   ├── rhViewModel.js              # Gestão de contas, chamados e auditoria RH
    │   ├── suporteViewModel.js         # Abertura e consulta de chamados
    │   └── appBootstrap.js             # Proteção de rotas e inicialização por página
    └── views/                          # [V] View — Páginas HTML puras
        ├── index.html                  # Login
        ├── recuperar-senha.html        # Recuperação de senha em 2 etapas
        ├── cadastro.html               # Cadastro de contas (RH)
        ├── dashboard.html              # Início do paciente (sem dados clínicos)
        ├── prontuario.html             # Ficha médica, consentimento LGPD e histórico
        ├── medicamentos.html           # Receitas e status na farmácia (paciente)
        ├── exames.html                 # Exames e processamento OCR
        ├── documentos.html             # Upload e download de documentos criptografados
        ├── medico.html                 # Portal clínico do médico
        ├── farmacia.html               # Painel de dispensação farmacêutica
        ├── rh.html                     # Painel administrativo e auditoria do RH
        ├── suporte.html                # Suporte e canal DPO (LGPD)
        ├── termos.html                 # Termos de Uso e Política de Privacidade
        ├── ajuda.html                  # Central de ajuda
        └── sobre.html                  # Sobre a plataforma
```

---

## Segurança e Conformidade com a LGPD

- **Criptografia em repouso (Art. 46):** CNS, tipo sanguíneo, diagnósticos, alergias, orientações de receita, textos de OCR e arquivos enviados em disco são criptografados com **Fernet (AES + HMAC)**.
- **Busca segura sem exposição:** o CNS possui índice determinístico (`cns_hash`, HMAC-SHA256) para busca sem armazenar o valor em texto claro.
- **Privacidade em tela e minimização (Art. 6º, III):** nenhum dado clínico é salvo no `localStorage`; o dashboard do paciente não exibe dados clínicos; o CNS é mascarado por padrão em `prontuario.html`; e `DocumentsSchema` oculta caminhos internos do servidor.
- **Consentimento granular e revogável (Art. 8º e 11):** médicos e farmácias só acessam dados de pacientes com registro ativo em `autorizacao_acesso`, respeitando o escopo concedido e validade opcional.
- **Auditoria imutável e segregada (Art. 18 e 37):** todos os acessos e tentativas bloqueadas são gravados exclusivamente no servidor; o RH vê apenas `administrativo`/`seguranca` e o paciente audita acessos clínicos na própria tela de prontuário.
- **Sessões revogáveis:** logout, redefinição de senha e inativação de conta revogam imediatamente os refresh tokens na tabela `sessao_token`.

---

## Como Rodar Localmente (Desenvolvimento)

### Pré-requisitos
- **Python 3.12+** e **Poetry**
- **PostgreSQL** (ou outro banco configurado em `DATABASE_URI` no arquivo `src/.env`)

### 1. Instalar dependências do Back-end
```powershell
cd src
poetry install
```

### 2. Configurar variáveis de ambiente (`src/.env`)
Crie o arquivo `src/.env` com a conexão do banco (e chaves adicionais em produção):
```env
DATABASE_URI=postgresql+psycopg://usuario:senha@localhost:5432/nome_do_banco
UPLOAD_FOLDER=uploads
```

### 3. Aplicar migrações do banco de dados
```powershell
cd src
$env:ENVIRONMENT = "development"
.\.venv\Scripts\flask.exe --app app db upgrade
```

### 4. Conta padrão do RH da empresa (Bootstrap de Credenciais)
Como apenas o perfil **`rh`** pode cadastrar e gerenciar contas (`POST /auth/register`, `/rh/contas`), cada empresa que implanta o sistema precisa de uma conta inicial padrão do RH:

- **Automático em desenvolvimento:** com `$env:ENVIRONMENT = "development"`, ao receber a primeira requisição HTTP a API cria automaticamente (de forma idempotente) os 4 perfis base (`usuario`, `medico`, `rh`, `farmacia`) e a conta padrão do RH:
  - **E-mail:** `rh@verissaude.com.br`
  - **Senha:** `RhAdmin@2026`
  - **Matrícula:** `RH-PADRAO-001`
  - *(Opcional)* Personalize esses valores no `src/.env` usando `DEV_RH_NAME`, `DEV_RH_EMAIL`, `DEV_RH_PASSWORD` e `DEV_RH_MATRICULA`.
- **Via CLI (recomendado para cadastrar o RH inicial de cada empresa):**
  ```powershell
  cd src
  $env:ENVIRONMENT = "development"
  # Usando os dados padrão de desenvolvimento:
  .\.venv\Scripts\flask.exe --app app rh init-dev

  # Ou personalizando para uma empresa específica:
  .\.venv\Scripts\flask.exe --app app rh init-dev --empresa "Clinica Exemplo" --email "rh@clinicaexemplo.com.br" --password "Clinica@2026" --matricula "RH-CLINICA-001"
  ```
> Em produção (`ENVIRONMENT = "production"`), o bootstrap automático fica desativado por segurança; utilize o comando `rh init-dev` passando credenciais fortes exclusivas da empresa e altere/gerencie as contas pelo painel do RH.

### 5. Iniciar a API Flask (Back-end MVC)
```powershell
cd src
$env:ENVIRONMENT = "development"
.\.venv\Scripts\flask.exe --app app run --debug
```
A API ficará disponível em `http://127.0.0.1:5000`.

### 6. *(Opcional)* Iniciar servidor SMTP local para recuperação de senha
Em outro terminal:
```powershell
cd src
.\.venv\Scripts\aiosmtpd.exe -n -l localhost:8025
```

### 7. Iniciar o Front-end (MVVM)
- **Via VS Code Live Server:** clique em **Go Live** (já configurado em `.vscode/settings.json` para apontar para `/frontend`).
- **Ou via Python HTTP Server (na raiz do projeto):**
  ```powershell
  python -m http.server 5500 --directory frontend
  ```
  Acesse `http://127.0.0.1:5500` (redireciona automaticamente para `views/index.html`).

---

## Principais Grupos de Endpoints

- **Autenticação:** `/auth/login`, `/auth/register`, `/auth/me`, `/auth/refresh`, `/auth/logout`, `/auth/recover`, `/auth/update_password`, `/auth/aceite_termos`
- **Paciente:** `/users/dashboard`, `/users/ficha`, `/users/profissionais`, `/users/autorizacoes`, `/users/historico`
- **Médico:** `/medicos/pacientes`, `/medicos/pacientes/<id>/ficha`, `/medicos/pacientes/<id>/diagnosticos`, `/medicos/pacientes/<id>/alergias`
- **Receitas e Farmácia:** `/receitas`, `/receitas/<id>/itens`, `/receitas/itens/<id>/status-farmacia`, `/receitas/medicamentos`
- **Documentos, Exames e OCR:** `/documentos/upload`, `/documentos/<id>/download`, `/documentos/exames`, `/documentos/<id>/ocr`
- **Impressão (PDF):** `/impressao/gerar`, `/impressao/receita/<id>`, `/impressao/prontuario`, `/impressao/exame/<id>`, `/impressao/ocr/<id>`, `/impressao/auditoria-rh`
- **RH e Suporte:** `/rh/contas`, `/rh/auditoria`, `/suporte/chamados`

---

## Tecnologias Utilizadas

- **Back-end (MVC):** Python 3.12, Flask, Flask-SQLAlchemy, Flask-Migrate (Alembic), Flask-Marshmallow, Flask-JWT-Extended, Flask-Bcrypt, Flask-Limiter, Flask-Mail, Flask-CORS, Cryptography (Fernet), ReportLab, Psycopg 3, Poetry.
- **Front-end (MVVM):** HTML5, CSS3 (tema claro/escuro), JavaScript ES6+ (`fetch`, `FormData`, `Blob`, `sessionStorage`).
