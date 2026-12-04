const API_BASE = "http://127.0.0.1:5000";

let usuarioAtualMemoria = null;
let recoveryTokenMemoria = null;
let recoveryEmailMemoria = "";
let medPacienteAtual = null;
let medReceitasAtuais = [];
let toastTimer = null;

function escaparHtml(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));
}

function extrairEmail(emailObj) {
    if (!emailObj) return "";
    if (typeof emailObj === "string") return emailObj;
    return emailObj.email_name || emailObj.email || "";
}

function formatarDataHora(valor) {
    if (!valor) return "-";
    const d = new Date(valor);
    return Number.isNaN(d.getTime()) ? String(valor) : d.toLocaleString("pt-BR");
}

function mostrarToast(mensagem, tipo = "sucesso") {
    let el = document.getElementById("toastNotificacao");
    if (!el) {
        el = document.createElement("div");
        el.id = "toastNotificacao";
        el.className = "toast-notificacao";
        el.setAttribute("role", "status");
        el.setAttribute("aria-live", "polite");
        document.body.appendChild(el);
    }
    el.textContent = mensagem;
    el.dataset.tipo = tipo;
    el.classList.add("visivel");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visivel"), 3800);
}

function exibirErro(elementId, mensagem) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = mensagem;
        el.classList.remove("hidden");
    } else {
        mostrarToast(mensagem, "erro");
    }
}

function limparErro(elementId) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = "";
        el.classList.add("hidden");
    }
}

function exibirSucesso(elementId, mensagem) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = mensagem;
        el.classList.remove("hidden");
    }
}

function limparSucesso(elementId) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = "";
        el.classList.add("hidden");
    }
}

function getAccessToken() {
    return sessionStorage.getItem("access_token");
}

function getRefreshToken() {
    return sessionStorage.getItem("refresh_token");
}

function salvarTokens(accessToken, refreshToken) {
    if (accessToken) sessionStorage.setItem("access_token", accessToken);
    if (refreshToken) sessionStorage.setItem("refresh_token", refreshToken);
}

function limparSessaoLocal() {
    usuarioAtualMemoria = null;
    sessionStorage.removeItem("access_token");
    sessionStorage.removeItem("refresh_token");
    sessionStorage.removeItem("user_display_name");
    localStorage.removeItem("bancoProntuarioV3");
    localStorage.removeItem("bancoProntuarioV4");
}

async function renovarAccessToken() {
    const refresh = getRefreshToken();
    if (!refresh) return false;

    try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
            method: "POST",
            headers: { Authorization: `Bearer ${refresh}` }
        });
        if (!res.ok) {
            limparSessaoLocal();
            window.location.href = "index.html";
            return false;
        }
        const data = await res.json();
        if (data.access_token) {
            sessionStorage.setItem("access_token", data.access_token);
            return true;
        }
        return false;
    } catch {
        return false;
    }
}

async function apiRequest(rota, { method = "GET", body = null, isFormData = false, auth = true } = {}) {
    const buildHeaders = () => {
        const headers = {};
        if (!isFormData && body !== null) headers["Content-Type"] = "application/json";
        if (auth && getAccessToken()) headers["Authorization"] = `Bearer ${getAccessToken()}`;
        return headers;
    };

    const execute = () =>
        fetch(`${API_BASE}${rota}`, {
            method,
            headers: buildHeaders(),
            body: body === null ? null : isFormData ? body : JSON.stringify(body)
        });

    let res = await execute();
    if (res.status === 401 && auth && getRefreshToken() && (await renovarAccessToken())) {
        res = await execute();
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const erro = new Error(data.description || data.msg || data.message || `Erro HTTP ${res.status}`);
        erro.status = res.status;
        erro.data = data;
        throw erro;
    }
    return data;
}

async function fetchBlobAutenticado(rota, { method = "GET", body = null } = {}) {
    const execute = () => {
        const headers = {};
        if (body !== null) headers["Content-Type"] = "application/json";
        if (getAccessToken()) headers["Authorization"] = `Bearer ${getAccessToken()}`;
        return fetch(`${API_BASE}${rota}`, {
            method,
            headers,
            body: body === null ? null : JSON.stringify(body)
        });
    };

    let res = await execute();
    if (res.status === 401 && getRefreshToken() && (await renovarAccessToken())) {
        res = await execute();
    }

    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.description || err.msg || `Erro HTTP ${res.status}`);
    }
    return res;
}

async function abrirPdfDaRota(rota, { method = "GET", body = null } = {}) {
    try {
        const res = await fetchBlobAutenticado(rota, { method, body });
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const win = window.open(url, "_blank");
        if (!win) {
            const a = document.createElement("a");
            a.href = url;
            a.download = "documento_veris_saude.pdf";
            a.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        mostrarToast("PDF gerado com sucesso.");
    } catch (erro) {
        mostrarToast(erro.message || "Falha ao gerar PDF.", "erro");
    }
}

async function solicitarImpressao(entidade, entidadeId = null, salvar = false) {
    await abrirPdfDaRota("/impressao/gerar", {
        method: "POST",
        body: { entidade, entidade_id: entidadeId, salvar }
    });
}

async function baixarArquivoDocumento(docId, nomeFallback = "documento") {
    try {
        const res = await fetchBlobAutenticado(`/documentos/${docId}/download`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = nomeFallback;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        mostrarToast("Download iniciado.");
    } catch (erro) {
        mostrarToast(erro.message || "Não foi possível baixar o arquivo.", "erro");
    }
}

function validarEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function validarSenhaForte(senha) {
    return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(senha);
}

function validarNomeCadastro(nome) {
    const limpo = nome.trim();
    const apenasLetras = limpo.replace(/\s+/g, "");
    return /^[A-Za-zÀ-ÖØ-öø-ÿ\s]+$/.test(limpo) && apenasLetras.length >= 6;
}

function aplicarTemaSalvo() {
    const temaAtual = localStorage.getItem("temaProntuario") || "dark";
    document.documentElement.setAttribute("data-theme", temaAtual);
    atualizarTextosTema(temaAtual);
}

function alternarTema() {
    const html = document.documentElement;
    const novoTema = html.getAttribute("data-theme") === "light" ? "dark" : "light";
    html.setAttribute("data-theme", novoTema);
    localStorage.setItem("temaProntuario", novoTema);
    atualizarTextosTema(novoTema);
}

function atualizarTextosTema(tema) {
    const labelTema = document.getElementById("themeText");
    if (labelTema) labelTema.textContent = tema === "light" ? "Tema claro" : "Tema escuro";
}

function mostrarSenha(inputId, btn) {
    const input = document.getElementById(inputId);
    const span = btn.querySelector("span");
    if (!input || !span) return;
    if (input.type === "password") {
        input.type = "text";
        span.textContent = "Ocultar";
    } else {
        input.type = "password";
        span.textContent = "Mostrar";
    }
}

function atualizarCabecalhoUsuario(user) {
    if (!user) return;
    const nome = (typeof user === "string" ? user : (user.name || user.nome || extrairEmail(user.email))) || "";
    if (!nome.trim()) return;
    sessionStorage.setItem("user_display_name", nome.trim());
    const avatar = document.getElementById("headerAvatar") || document.querySelector(".user-menu .avatar-circle");
    const nomeSpan = document.getElementById("headerUserName") || document.querySelector(".user-menu span");
    if (avatar) avatar.textContent = nome.trim().charAt(0).toUpperCase();
    if (nomeSpan) nomeSpan.textContent = nome.trim();
}

async function carregarUsuarioAtual() {
    if (!getAccessToken()) return null;
    const nomeSessao = sessionStorage.getItem("user_display_name");
    if (nomeSessao) atualizarCabecalhoUsuario(nomeSessao);

    try {
        const data = await apiRequest("/auth/me");
        const user = data.user || data.usuario || data.medico || data.farmacia || data.rh || data;
        usuarioAtualMemoria = user;
        atualizarCabecalhoUsuario(user);
        return user;
    } catch {
        return usuarioAtualMemoria;
    }
}

function redirecionarPorPerfil(tipo) {
    const mapa = {
        usuario: "dashboard.html",
        medico: "medico.html",
        farmacia: "farmacia.html",
        rh: "rh.html"
    };
    window.location.href = mapa[tipo] || "dashboard.html";
}

async function realizarLogin(event) {
    event.preventDefault();
    limparErro("erroLogin");

    const email = document.getElementById("emailLogin").value.trim();
    const password = document.getElementById("senhaLogin").value;
    const manterConectado = document.getElementById("manterConectado")?.checked || false;

    if (!validarEmail(email)) {
        exibirErro("erroLogin", "Informe um endereço de e-mail válido.");
        return;
    }
    if (!password) {
        exibirErro("erroLogin", "Informe sua senha.");
        return;
    }

    const btn = document.getElementById("btnEntrarLogin");
    if (btn) btn.disabled = true;

    try {
        const data = await apiRequest("/auth/login", {
            method: "POST",
            auth: false,
            body: { email, password, manter_conectado: manterConectado }
        });
        limparSessaoLocal();
        salvarTokens(data.access_token, data.refresh_token);
        usuarioAtualMemoria = data.user || null;
        if (data.user?.name || data.user?.nome || email) {
            sessionStorage.setItem("user_display_name", data.user?.name || data.user?.nome || email);
        }
        redirecionarPorPerfil(data.user?.type);
    } catch (erro) {
        exibirErro("erroLogin", erro.message || "E-mail ou senha inválidos.");
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function realizarLogout(event) {
    if (event) event.preventDefault();
    const refresh = getRefreshToken();
    try {
        if (refresh) {
            await fetch(`${API_BASE}/auth/logout`, {
                method: "POST",
                headers: { Authorization: `Bearer ${refresh}` }
            });
        }
    } catch {
        // Ignora falhas de rede ao encerrar sessão local
    } finally {
        limparSessaoLocal();
        window.location.href = "index.html";
    }
}

// ==========================================
// RECUPERAÇÃO DE SENHA (TOKEN APENAS EM MEMÓRIA)
// ==========================================

async function solicitarCodigoRecuperacao(event) {
    event.preventDefault();
    limparErro("erroRecuperacao");
    limparSucesso("sucessoRecuperacao");

    const email = document.getElementById("emailRecuperacao").value.trim();
    if (!validarEmail(email)) {
        exibirErro("erroRecuperacao", "Informe um e-mail válido.");
        return;
    }

    const btn = document.getElementById("btnEnviarCodigo");
    if (btn) btn.disabled = true;

    try {
        const data = await apiRequest("/auth/recover", {
            method: "POST",
            auth: false,
            body: { email }
        });

        recoveryTokenMemoria = data.verification_token || null;
        recoveryEmailMemoria = email;

        document.getElementById("formSolicitarCodigo")?.classList.add("hidden");
        document.getElementById("formRedefinirSenha")?.classList.remove("hidden");

        const titulo = document.getElementById("tituloRecuperacao");
        const subtitulo = document.getElementById("subtituloRecuperacao");
        if (titulo) titulo.textContent = "Definir nova senha";
        if (subtitulo) subtitulo.textContent = `Informe o código de 6 dígitos enviado para ${email} e escolha sua nova senha.`;
        exibirSucesso("sucessoRecuperacao", data.message || "Código enviado! Verifique seu e-mail.");
    } catch (erro) {
        exibirErro("erroRecuperacao", erro.message || "Não foi possível enviar o código.");
    } finally {
        if (btn) btn.disabled = false;
    }
}

function voltarPassoRecuperacao() {
    recoveryTokenMemoria = null;
    limparErro("erroRecuperacao");
    limparSucesso("sucessoRecuperacao");
    document.getElementById("formRedefinirSenha")?.classList.add("hidden");
    document.getElementById("formSolicitarCodigo")?.classList.remove("hidden");
    const titulo = document.getElementById("tituloRecuperacao");
    const subtitulo = document.getElementById("subtituloRecuperacao");
    if (titulo) titulo.textContent = "Recuperar acesso";
    if (subtitulo) subtitulo.textContent = "Informe o e-mail da sua conta para receber o código de verificação.";
}

async function redefinirSenha(event) {
    event.preventDefault();
    limparErro("erroRecuperacao");
    limparSucesso("sucessoRecuperacao");

    const codigo = document.getElementById("codigoVerificacao").value.trim();
    const newPassword = document.getElementById("novaSenhaRec").value;
    const confirmar = document.getElementById("confirmarNovaSenhaRec").value;

    if (!recoveryTokenMemoria || !recoveryEmailMemoria) {
        exibirErro("erroRecuperacao", "Sessão de recuperação expirada. Solicite um novo código.");
        voltarPassoRecuperacao();
        return;
    }
    if (!codigo) {
        exibirErro("erroRecuperacao", "Digite o código de verificação recebido no e-mail.");
        return;
    }
    if (!validarSenhaForte(newPassword)) {
        exibirErro("erroRecuperacao", "A senha deve ter no mínimo 8 caracteres, 1 maiúscula, 1 minúscula e 1 número.");
        return;
    }
    if (newPassword !== confirmar) {
        exibirErro("erroRecuperacao", "A confirmação não coincide com a nova senha.");
        return;
    }

    const btn = document.getElementById("btnSalvarNovaSenha");
    if (btn) btn.disabled = true;

    try {
        const data = await apiRequest("/auth/update_password", {
            method: "PATCH",
            auth: false,
            body: {
                email: recoveryEmailMemoria,
                codigo,
                verification_token: recoveryTokenMemoria,
                new_password: newPassword
            }
        });
        recoveryTokenMemoria = null;
        recoveryEmailMemoria = "";
        exibirSucesso("sucessoRecuperacao", data.message || "Senha alterada com sucesso! Redirecionando...");
        setTimeout(() => { window.location.href = "index.html"; }, 1400);
    } catch (erro) {
        exibirErro("erroRecuperacao", erro.message || "Não foi possível redefinir a senha.");
    } finally {
        if (btn) btn.disabled = false;
    }
}

// ==========================================
// CADASTRO DE CONTAS (POST /auth/register - RH)
// ==========================================

function selecionarPerfilCadastro(perfil) {
    const input = document.getElementById("tipoUsuarioCadastro");
    if (!input) return;
    input.value = perfil;

    const botoes = {
        usuario: document.getElementById("btnPerfilUsuario"),
        medico: document.getElementById("btnPerfilMedico"),
        farmacia: document.getElementById("btnPerfilFarmacia"),
        rh: document.getElementById("btnPerfilRH")
    };
    Object.entries(botoes).forEach(([chave, btn]) => {
        if (!btn) return;
        const ativo = chave === perfil;
        btn.classList.toggle("active", ativo);
        btn.setAttribute("aria-pressed", String(ativo));
    });

    document.getElementById("camposExtrasMedico")?.classList.toggle("hidden", perfil !== "medico");
    document.getElementById("camposExtrasFarmacia")?.classList.toggle("hidden", perfil !== "farmacia");
}

function montarPayloadRegistro({ complement, name, email, password, crm, ufCrm, especialidade, crf, ufCrf, cnpj, nomeEstabelecimento }) {
    if (!validarNomeCadastro(name)) {
        throw new Error("O nome deve ter no mínimo 6 letras, sem números ou símbolos.");
    }
    if (!validarEmail(email)) {
        throw new Error("Informe um e-mail válido.");
    }
    if (!validarSenhaForte(password)) {
        throw new Error("A senha deve ter no mínimo 8 caracteres, 1 maiúscula, 1 minúscula e 1 número.");
    }

    const payload = {
        complement,
        name: name.trim(),
        email: email.trim(),
        password,
        aceite_termos: true,
        versao_termo: "1.0"
    };

    if (complement === "medico") {
        const crmLimpo = (crm || "").replace(/\D/g, "");
        const ufLimpa = (ufCrm || "").trim().toUpperCase();
        if (crmLimpo.length < 4 || crmLimpo.length > 10 || !/^[A-Z]{2}$/.test(ufLimpa)) {
            throw new Error("Para médico, informe um CRM (4 a 10 dígitos) e UF válida (2 letras).");
        }
        payload.dados_medico = {
            crm: crmLimpo,
            uf_crm: ufLimpa,
            especialidade: (especialidade || "Clínica Geral").trim()
        };
    }

    if (complement === "farmacia") {
        const crfLimpo = (crf || "").replace(/\D/g, "");
        const ufLimpa = (ufCrf || "").trim().toUpperCase();
        const cnpjLimpo = (cnpj || "").replace(/\D/g, "");
        if (crfLimpo.length < 4 || crfLimpo.length > 10 || !/^[A-Z]{2}$/.test(ufLimpa)) {
            throw new Error("Para farmácia, informe um CRF (4 a 10 dígitos) e UF válida (2 letras).");
        }
        if (cnpjLimpo && cnpjLimpo.length !== 14) {
            throw new Error("O CNPJ, quando informado, deve conter exatamente 14 dígitos.");
        }
        if (!(nomeEstabelecimento || "").trim()) {
            throw new Error("Informe o nome do estabelecimento da farmácia.");
        }
        payload.dados_farmacia = {
            crf: crfLimpo,
            uf_crf: ufLimpa,
            nome_estabelecimento: nomeEstabelecimento.trim()
        };
        if (cnpjLimpo) payload.dados_farmacia.cnpj = cnpjLimpo;
    }

    return payload;
}

async function realizarCadastro(event) {
    event.preventDefault();
    limparErro("erroCadastro");
    limparSucesso("sucessoCadastro");

    if (!document.getElementById("aceiteTermos")?.checked) {
        exibirErro("erroCadastro", "Aceite os Termos de Uso e LGPD para concluir o cadastro.");
        return;
    }

    const btn = document.getElementById("btnCriarConta");
    if (btn) btn.disabled = true;

    try {
        const payload = montarPayloadRegistro({
            complement: document.getElementById("tipoUsuarioCadastro").value,
            name: document.getElementById("nomeCadastro").value,
            email: document.getElementById("emailCadastro").value,
            password: document.getElementById("senhaCadastro").value,
            crm: document.getElementById("crmCadastro")?.value,
            ufCrm: document.getElementById("ufCrmCadastro")?.value,
            especialidade: document.getElementById("espCadastro")?.value,
            crf: document.getElementById("crfCadastro")?.value,
            ufCrf: document.getElementById("ufCrfCadastro")?.value,
            cnpj: document.getElementById("cnpjCadastro")?.value,
            nomeEstabelecimento: document.getElementById("nomeEstabelecimentoCadastro")?.value
        });

        const confirmar = document.getElementById("confirmarSenha").value;
        if (payload.password !== confirmar) {
            throw new Error("As senhas informadas não coincidem.");
        }

        const data = await apiRequest("/auth/register", { method: "POST", body: payload });
        event.target.reset();
        selecionarPerfilCadastro("usuario");
        exibirSucesso("sucessoCadastro", data.message || `Conta criada com sucesso (ID ${data.id} · ${data.type}).`);
        mostrarToast("Conta cadastrada com sucesso!");
    } catch (erro) {
        exibirErro("erroCadastro", erro.message || "Não foi possível cadastrar a conta. Verifique se está logado como RH.");
    } finally {
        if (btn) btn.disabled = false;
    }
}

// ==========================================
// ÁREA DO PACIENTE (/users, /receitas, /documentos)
// ==========================================

async function carregarDashboardPaciente() {
    const campoStatus = document.getElementById("campoStatusFarmacia");
    if (!campoStatus) return;

    try {
        const data = await apiRequest("/users/dashboard");
        const conta = data.conta || {};
        const resumo = data.resumo || {};
        const autorizacoes = data.autorizacoes_ativas || [];

        if (conta.name || conta.nome) atualizarCabecalhoUsuario(conta);

        const saudacao = document.getElementById("dashSaudacao");
        if (saudacao && (conta.name || usuarioAtualMemoria?.name)) {
            saudacao.textContent = `Olá, ${conta.name || usuarioAtualMemoria.name}!`;
        }
        const statusConta = document.getElementById("dashStatusConta");
        if (statusConta) statusConta.textContent = `Conta: ${conta.status || "ativa"}`;

        campoStatus.textContent = resumo.status_farmacia_atual || "Nenhuma prescrição pendente";

        document.getElementById("tituloMedicamentos").textContent = `${resumo.receitas_ativas ?? 0} receita(s) ativa(s)`;
        document.getElementById("descMedicamentos").textContent = `${resumo.itens_prescritos ?? 0} item(ns) prescrito(s) no total.`;

        document.getElementById("tituloExames").textContent = `${resumo.exames_registrados ?? 0} exame(s)`;
        document.getElementById("descExames").textContent = `${resumo.processamentos_ocr ?? 0} processamento(s) OCR concluído(s)/registrado(s).`;

        document.getElementById("tituloDocumentos").textContent = `${resumo.documentos_arquivados ?? 0} documento(s)`;
        document.getElementById("descDocumentos").textContent = "Arquivos criptografados disponíveis para download.";

        const totalAut = resumo.autorizacoes_ativas_total ?? autorizacoes.length;
        document.getElementById("tituloAutorizacoes").textContent = `${totalAut} autorização(ões) ativa(s)`;
        document.getElementById("statusAutorizacao").textContent = totalAut > 0
            ? "Você controla o escopo de cada acesso em Meu Prontuário."
            : "Nenhum profissional autorizado no momento.";

        const listaEl = document.getElementById("listaAutorizacoesDashboard");
        if (listaEl) {
            listaEl.innerHTML = "";
            if (autorizacoes.length === 0) {
                listaEl.innerHTML = `<div class="list-item-box"><div><strong>Nenhum profissional autorizado</strong><span>Vá em "Meu prontuário" para autorizar seu médico (CRM) ou farmácia (CRF).</span></div></div>`;
            } else {
                autorizacoes.forEach((aut) => {
                    const nomeProf = aut.profissional_nome || aut.medico_nome || aut.farmacia_nome || aut.nome || "Profissional";
                    const registro = aut.registro || (aut.crm ? `CRM ${aut.crm}-${aut.uf_crm || ""}` : aut.crf ? `CRF ${aut.crf}-${aut.uf_crf || ""}` : "");
                    const div = document.createElement("div");
                    div.className = "list-item-box";
                    div.innerHTML = `
                        <div>
                            <strong>${escaparHtml(nomeProf)}</strong>
                            <span>${escaparHtml(registro)} · Escopo: ${escaparHtml(aut.escopo || "-")}</span>
                        </div>
                        <span class="badge-pill">${escaparHtml(aut.status || "ativa")}</span>
                    `;
                    listaEl.appendChild(div);
                });
            }
        }
    } catch (erro) {
        exibirErro("erroDashboard", erro.message || "Erro ao carregar o resumo do paciente.");
    }
}

function atualizarCamposAutorizacao() {
    const tipo = document.getElementById("autTipoProfissional")?.value || "medico";
    const escopoEl = document.getElementById("autEscopo");
    const labelEl = document.getElementById("labelAutRegistro");
    if (!escopoEl) return;

    if (tipo === "farmacia") {
        if (labelEl) labelEl.textContent = "CRF (apenas números)";
        escopoEl.innerHTML = `<option value="receitas">Somente Receitas (obrigatório para farmácia)</option>`;
    } else {
        if (labelEl) labelEl.textContent = "CRM (apenas números)";
        escopoEl.innerHTML = `
            <option value="completo">Completo (prontuário, receitas, exames e documentos)</option>
            <option value="prontuario">Somente Prontuário</option>
            <option value="receitas">Somente Receitas</option>
            <option value="exames">Somente Exames</option>
            <option value="documentos">Somente Documentos</option>
        `;
    }
}

async function carregarProntuarioPaciente() {
    if (!document.getElementById("listaProfissionais")) return;
    limparErro("erroProntuario");
    atualizarCamposAutorizacao();

    try {
        const [fichaData, autData] = await Promise.all([
            apiRequest("/users/ficha"),
            apiRequest("/users/autorizacoes?status=ativa")
        ]);

        const pac = fichaData.paciente || usuarioAtualMemoria || {};
        const ficha = fichaData.ficha_medica || null;
        const diagnosticos = fichaData.diagnosticos || [];
        const alergias = fichaData.alergias || [];

        if (pac.name || pac.nome) atualizarCabecalhoUsuario(pac);

        document.getElementById("prontNome").textContent = pac.name || pac.nome || "-";
        document.getElementById("prontEmail").textContent = extrairEmail(pac.email) || "-";
        document.getElementById("prontStatus").textContent = pac.status || "ativo";
        document.getElementById("prontCns").textContent = ficha?.cns || "Não cadastrado";
        document.getElementById("prontTipoSanguineo").textContent = ficha?.tipo_sanguineo || "Não informado";

        const doencasEl = document.getElementById("listaDoencas");
        doencasEl.innerHTML = diagnosticos.length === 0
            ? `<div class="list-item-box"><div><strong>Nenhum diagnóstico registrado</strong><span>Apenas médicos autorizados podem registrar diagnósticos (CID-10).</span></div></div>`
            : diagnosticos.map((d) => `
                <div class="list-item-box">
                    <div>
                        <strong>${escaparHtml(d.cid_codigo || "CID")} — ${escaparHtml(d.descricao || "")}</strong>
                        <span>${escaparHtml(d.observacoes || "Sem observações")}</span>
                    </div>
                    <span class="badge-pill">${d.ativo === false ? "Inativo" : "Ativo"}</span>
                </div>
            `).join("");

        const alergiasEl = document.getElementById("listaAlergias");
        alergiasEl.innerHTML = alergias.length === 0
            ? `<div class="list-item-box"><div><strong>Nenhuma alergia registrada</strong><span>Sem restrições medicamentosas cadastradas.</span></div></div>`
            : alergias.map((a) => `
                <div class="list-item-box">
                    <div>
                        <strong>${escaparHtml(a.substancia || "")}</strong>
                        <span>Gravidade: ${escaparHtml(a.gravidade || "-")} ${a.observacoes ? "| " + escaparHtml(a.observacoes) : ""}</span>
                    </div>
                    <span class="badge-pill">${a.ativa === false ? "Inativa" : "Ativa"}</span>
                </div>
            `).join("");

        renderizarListaAutorizacoesPaciente(autData.autorizacoes || []);
        carregarHistoricoPaciente();
    } catch (erro) {
        exibirErro("erroProntuario", erro.message || "Erro ao carregar seu prontuário.");
    }
}

function renderizarListaAutorizacoesPaciente(autorizacoes) {
    const container = document.getElementById("listaProfissionais");
    if (!container) return;
    container.innerHTML = "";

    if (autorizacoes.length === 0) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Nenhuma autorização ativa</strong><span>Use o formulário abaixo para autorizar seu médico ou farmácia.</span></div></div>`;
        return;
    }

    autorizacoes.forEach((aut) => {
        const nomeProf = aut.profissional_nome || aut.medico_nome || aut.farmacia_nome || aut.nome || `Profissional #${aut.medico_id || aut.farmacia_id || aut.id}`;
        const tipoLabel = aut.farmacia_id || aut.tipo === "farmacia" ? "Farmácia" : "Médico";
        const registro = aut.registro || (aut.crm ? `CRM ${aut.crm}-${aut.uf_crm || ""}` : aut.crf ? `CRF ${aut.crf}-${aut.uf_crf || ""}` : "");
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${escaparHtml(nomeProf)} (${tipoLabel})</strong>
                <span>${escaparHtml(registro)} · Escopo: <strong>${escaparHtml(aut.escopo || "-")}</strong>${aut.expira_em ? ` · Expira: ${escaparHtml(formatarDataHora(aut.expira_em))}` : ""}</span>
            </div>
            <button type="button" class="btn-outline-sm" onclick="revogarAutorizacao(${aut.id})">Revogar acesso</button>
        `;
        container.appendChild(div);
    });
}

async function buscarProfissionaisParaAutorizar(event) {
    event.preventDefault();
    const tipo = document.getElementById("buscaProfTipo").value;
    const q = document.getElementById("buscaProfQuery").value.trim();
    const container = document.getElementById("resultadoBuscaProfissionais");
    container.innerHTML = `<div class="list-item-box"><div><span>Buscando...</span></div></div>`;

    try {
        const params = new URLSearchParams({ tipo });
        if (q) params.set("q", q);
        const data = await apiRequest(`/users/profissionais?${params.toString()}`);
        const lista = data.profissionais || [];

        if (lista.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum profissional encontrado</strong><span>Verifique o nome ou número de registro informado.</span></div></div>`;
            return;
        }

        container.innerHTML = "";
        lista.forEach((prof) => {
            const regNum = prof.crm || prof.crf || (prof.registro ? String(prof.registro).replace(/\D/g, "") : "");
            const uf = prof.uf_crm || prof.uf_crf || prof.uf || "";
            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>${escaparHtml(prof.name || prof.nome || "Profissional")}</strong>
                    <span>${escaparHtml(prof.tipo || tipo)} · ${escaparHtml(prof.registro || `${regNum}-${uf}`)} ${prof.especialidade ? `· ${escaparHtml(prof.especialidade)}` : ""} ${prof.nome_estabelecimento ? `· ${escaparHtml(prof.nome_estabelecimento)}` : ""}</span>
                </div>
                <button type="button" class="btn-outline-sm">Selecionar</button>
            `;
            div.querySelector("button").addEventListener("click", () => {
                document.getElementById("autTipoProfissional").value = prof.tipo || tipo;
                atualizarCamposAutorizacao();
                document.getElementById("autRegistro").value = regNum;
                document.getElementById("autUf").value = uf;
                mostrarToast("Profissional selecionado no formulário abaixo.");
            });
            container.appendChild(div);
        });
    } catch (erro) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Erro na busca</strong><span>${escaparHtml(erro.message)}</span></div></div>`;
    }
}

async function autorizarProfissional(event) {
    event.preventDefault();
    limparErro("erroAutorizacao");

    const tipo = document.getElementById("autTipoProfissional").value;
    const escopo = tipo === "farmacia" ? "receitas" : document.getElementById("autEscopo").value;
    const registro = document.getElementById("autRegistro").value.replace(/\D/g, "");
    const uf = document.getElementById("autUf").value.trim().toUpperCase();
    const expiraData = document.getElementById("autExpiraEm").value;

    if (registro.length < 4 || !/^[A-Z]{2}$/.test(uf)) {
        exibirErro("erroAutorizacao", "Informe o número de registro (somente dígitos) e a UF com 2 letras.");
        return;
    }

    const payload = tipo === "farmacia"
        ? { crf: registro, uf_crf: uf, escopo: "receitas" }
        : { crm: registro, uf_crm: uf, escopo };

    if (expiraData) {
        payload.expira_em = `${expiraData}T23:59:59Z`;
    }

    try {
        await apiRequest("/users/autorizacoes", { method: "POST", body: payload });
        event.target.reset();
        atualizarCamposAutorizacao();
        mostrarToast("Autorização concedida com sucesso.");
        carregarProntuarioPaciente();
    } catch (erro) {
        exibirErro("erroAutorizacao", erro.message || "Não foi possível conceder a autorização.");
    }
}

async function revogarAutorizacao(id) {
    try {
        await apiRequest(`/users/autorizacoes/${id}`, { method: "DELETE" });
        mostrarToast("Autorização revogada.");
        carregarProntuarioPaciente();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao revogar autorização.", "erro");
    }
}

async function carregarHistoricoPaciente() {
    const container = document.getElementById("listaHistoricoAcessos");
    if (!container) return;

    try {
        const data = await apiRequest("/users/historico?limit=50&offset=0");
        const eventos = data.historico || [];
        if (eventos.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum acesso registrado ainda</strong><span>Qualquer consulta ou alteração nos seus dados aparecerá aqui.</span></div></div>`;
            return;
        }
        container.innerHTML = eventos.map((ev) => `
            <div class="list-item-box">
                <div>
                    <strong>${escaparHtml(ev.acao || ev.evento || "ACESSO")}</strong>
                    <span>${escaparHtml(ev.detalhes || ev.descricao || "")} ${ev.entidade ? `· Entidade: ${escaparHtml(ev.entidade)}` : ""}</span>
                </div>
                <span class="badge-pill">${escaparHtml(formatarDataHora(ev.criado_em || ev.data_hora))}</span>
            </div>
        `).join("");
    } catch (erro) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Não foi possível carregar o histórico</strong><span>${escaparHtml(erro.message)}</span></div></div>`;
    }
}

function imprimirProntuario() {
    abrirPdfDaRota("/impressao/prontuario");
}

function renderizarCardReceita(receita, { podeAlterarStatus = false, callbackAtualizacao = null } = {}) {
    const itens = receita.receita_itens || receita.itens || [];
    const medicoNome = receita.medico_prescritor?.name || receita.medico_prescritor?.nome || receita.medico_nome || "Médico Prescritor";
    const pacienteNome = receita.paciente?.name || receita.paciente_nome || "";
    const validade = receita.data_validade ? formatarDataHora(receita.data_validade) : "-";

    const card = document.createElement("section");
    card.className = "card";

    const linhasHtml = itens.length === 0
        ? `<tr><td colspan="4">Nenhum item nesta receita.</td></tr>`
        : itens.map((item) => {
            const statusAtual = item.status_farmacia || "Aguardando separação";
            const controleStatus = podeAlterarStatus
                ? `<select class="select-input select-status-farmacia" data-item-id="${item.id}" style="padding: 6px 10px; font-size: 12px;">
                        <option value="Aguardando separação" ${statusAtual === "Aguardando separação" ? "selected" : ""}>Aguardando separação</option>
                        <option value="Em separação na farmácia" ${statusAtual === "Em separação na farmácia" ? "selected" : ""}>Em separação na farmácia</option>
                        <option value="Disponível para retirada" ${statusAtual === "Disponível para retirada" ? "selected" : ""}>Disponível para retirada</option>
                        <option value="Entregue ao paciente" ${statusAtual === "Entregue ao paciente" ? "selected" : ""}>Entregue ao paciente</option>
                   </select>`
                : `<span class="badge-pill">${escaparHtml(statusAtual)}</span>`;

            return `
                <tr>
                    <td>
                        <strong>${escaparHtml(item.descricao_original || item.medicamento || "-")}</strong>
                        <div style="font-size: 12px; color: var(--text-muted);">${escaparHtml(item.dosagem || "")} ${item.orientacoes ? `| ${escaparHtml(item.orientacoes)}` : ""}</div>
                    </td>
                    <td>${escaparHtml(item.via_administracao || "-")} · ${escaparHtml(item.frequencia || "-")} (${escaparHtml(item.duracao || "-")})</td>
                    <td>${escaparHtml(item.quantidade || "-")}</td>
                    <td>${controleStatus}</td>
                </tr>
            `;
        }).join("");

    card.innerHTML = `
        <div class="card-header-between" style="margin-bottom: 14px;">
            <div>
                <h2 class="section-heading" style="margin-bottom: 4px;">Receita #${escaparHtml(receita.id)} ${pacienteNome ? `· ${escaparHtml(pacienteNome)}` : ""}</h2>
                <p class="card-desc">Prescritor: <strong>${escaparHtml(medicoNome)}</strong> · Validade: ${escaparHtml(validade)}</p>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="badge-pill">${escaparHtml(receita.status || "ativa")}</span>
                <button type="button" class="btn-outline-sm btn-imprimir-receita">Imprimir Receita (PDF)</button>
            </div>
        </div>
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Medicamento / Orientações</th>
                        <th>Posologia</th>
                        <th>Quantidade</th>
                        <th>Status na Farmácia</th>
                    </tr>
                </thead>
                <tbody>${linhasHtml}</tbody>
            </table>
        </div>
    `;

    card.querySelector(".btn-imprimir-receita").addEventListener("click", () => {
        abrirPdfDaRota(`/impressao/receita/${receita.id}`);
    });

    if (podeAlterarStatus) {
        card.querySelectorAll(".select-status-farmacia").forEach((selectEl) => {
            selectEl.addEventListener("change", async () => {
                const itemId = selectEl.dataset.itemId;
                try {
                    const res = await apiRequest(`/receitas/itens/${itemId}/status-farmacia`, {
                        method: "PATCH",
                        body: { status_farmacia: selectEl.value }
                    });
                    mostrarToast(res.message || `Status atualizado: ${selectEl.value}`);
                    if (callbackAtualizacao) callbackAtualizacao();
                } catch (erro) {
                    mostrarToast(erro.message || "Erro ao atualizar status na farmácia.", "erro");
                }
            });
        });
    }

    return card;
}

async function carregarMedicamentosPaciente() {
    const container = document.getElementById("listaReceitasPage");
    if (!container) return;
    limparErro("erroMedicamentos");

    const status = document.getElementById("filtroStatusReceita")?.value || "";
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";

    try {
        const data = await apiRequest(`/receitas${qs}`);
        const receitas = data.receitas || [];
        container.innerHTML = "";

        if (receitas.length === 0) {
            container.innerHTML = `<section class="card"><strong>Nenhuma receita encontrada</strong><p class="card-desc" style="margin-top: 6px;">Quando um médico autorizado emitir uma prescrição, ela aparecerá aqui.</p></section>`;
            return;
        }

        receitas.forEach((rec) => container.appendChild(renderizarCardReceita(rec)));
    } catch (erro) {
        exibirErro("erroMedicamentos", erro.message || "Erro ao carregar receitas.");
    }
}

async function carregarExamesPaciente() {
    const container = document.getElementById("listaExamesPage");
    if (!container) return;
    limparErro("erroExames");

    try {
        const data = await apiRequest("/documentos/exames");
        const exames = data.exames || [];
        container.innerHTML = "";

        if (exames.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum exame cadastrado</strong><span>Use o formulário ao lado para enviar seu primeiro exame.</span></div></div>`;
            return;
        }

        exames.forEach((ex) => {
            const doc = ex.documento || null;
            const ocr = ex.ultimo_ocr || null;
            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>${escaparHtml(ex.titulo || "Exame")}</strong>
                    <span>Data: ${escaparHtml(ex.data_realizacao || "-")} ${doc ? `| Arquivo: ${escaparHtml(doc.nome_arquivo || `#${doc.id}`)}` : "| Sem anexo"} ${ocr ? `| OCR: ${escaparHtml(ocr.status)} (${escaparHtml(ocr.motor_ocr || "-")})` : ""}</span>
                </div>
                <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                    ${doc ? `<button type="button" class="btn-outline-sm" onclick="acionarOcrDocumento(${doc.id})">Acionar OCR</button>` : ""}
                    ${doc ? `<button type="button" class="btn-outline-sm" onclick="verOcrDocumento(${doc.id})">Ver OCR</button>` : ""}
                    <button type="button" class="btn-outline-sm" onclick="abrirPdfDaRota('/impressao/exame/${ex.id}')">PDF</button>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (erro) {
        exibirErro("erroExames", erro.message || "Erro ao carregar exames.");
    }
}

async function adicionarExame(event) {
    event.preventDefault();
    limparErro("erroExames");

    const titulo = document.getElementById("exaTitulo").value.trim();
    const dataRealizacao = document.getElementById("exaData").value;
    const arquivo = document.getElementById("exaArquivo")?.files?.[0] || null;

    if (!titulo || !dataRealizacao) {
        exibirErro("erroExames", "Informe o título e a data de realização do exame.");
        return;
    }

    const btn = document.getElementById("btnEnviarExame");
    if (btn) btn.disabled = true;

    try {
        const formData = new FormData();
        formData.append("titulo", titulo);
        formData.append("data_realizacao", dataRealizacao);
        if (arquivo) formData.append("file", arquivo);

        await apiRequest("/documentos/exames", {
            method: "POST",
            body: formData,
            isFormData: true
        });
        event.target.reset();
        mostrarToast("Exame registrado com sucesso!");
        carregarExamesPaciente();
    } catch (erro) {
        exibirErro("erroExames", erro.message || "Erro ao enviar exame.");
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function acionarOcrDocumento(docId) {
    try {
        const res = await apiRequest(`/documentos/${docId}/ocr`, {
            method: "POST",
            body: {}
        });
        mostrarToast(res.message || "Processamento OCR acionado.");
        carregarExamesPaciente();
    } catch (erro) {
        mostrarToast(erro.message || "Falha ao acionar OCR.", "erro");
    }
}

async function verOcrDocumento(docId) {
    const painel = document.getElementById("painelResultadoOcr");
    const conteudo = document.getElementById("conteudoResultadoOcr");
    if (!painel || !conteudo) return;

    try {
        const data = await apiRequest(`/documentos/${docId}/ocr`);
        const lista = data.processamentos_ocr || [];
        painel.classList.remove("hidden");

        if (lista.length === 0) {
            conteudo.innerHTML = `<div class="list-item-box"><div><strong>Nenhum processamento OCR encontrado</strong><span>Clique em "Acionar OCR" primeiro.</span></div></div>`;
            return;
        }

        conteudo.innerHTML = lista.map((o) => `
            <div class="list-item-box">
                <div>
                    <strong>OCR #${escaparHtml(o.id)} · ${escaparHtml(o.motor_ocr || "Motor padrão")} (${escaparHtml(o.status || "-")})</strong>
                    <span>Confiança: ${escaparHtml(o.confianca ?? "-")} | Texto extraído: ${escaparHtml(o.texto_extraido || "Aguardando extração")}</span>
                </div>
                <button type="button" class="btn-outline-sm" onclick="abrirPdfDaRota('/impressao/ocr/${o.id}')">PDF OCR</button>
            </div>
        `).join("");
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao consultar OCR.", "erro");
    }
}

async function carregarDocumentosPaciente() {
    const container = document.getElementById("listaDocumentosPage");
    if (!container) return;
    limparErro("erroDocumentos");

    const tipo = document.getElementById("filtroTipoDocumento")?.value || "";
    const qs = tipo ? `?tipo_documento=${encodeURIComponent(tipo)}` : "";

    try {
        const data = await apiRequest(`/documentos${qs}`);
        const docs = data.documentos || [];
        container.innerHTML = "";

        if (docs.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum documento encontrado</strong><span>Envie um PDF ou imagem usando o formulário acima.</span></div></div>`;
            return;
        }

        docs.forEach((doc) => {
            const nomeArquivo = doc.nome_arquivo || `documento_${doc.id}`;
            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>${escaparHtml(nomeArquivo)}</strong>
                    <span>Tipo: ${escaparHtml(doc.tipo_documento || "-")} | Formato: ${escaparHtml(doc.mime_type || "-")} | Emissão: ${escaparHtml(doc.data_emissao || formatarDataHora(doc.criado_em))}</span>
                </div>
                <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                    <button type="button" class="btn-outline-sm btn-baixar-doc">Baixar Original</button>
                    <button type="button" class="btn-outline-sm" onclick="solicitarImpressao('documentos', ${doc.id})">PDF</button>
                </div>
            `;
            div.querySelector(".btn-baixar-doc").addEventListener("click", () => {
                baixarArquivoDocumento(doc.id, nomeArquivo);
            });
            container.appendChild(div);
        });
    } catch (erro) {
        exibirErro("erroDocumentos", erro.message || "Erro ao listar documentos.");
    }
}

async function adicionarDocumento(event) {
    event.preventDefault();
    limparErro("erroDocumentos");

    const file = document.getElementById("docArquivo")?.files?.[0];
    const tipoDocumento = document.getElementById("docTipo").value;
    const dataEmissao = document.getElementById("docData").value;
    const diagnosticoId = document.getElementById("docDiagnosticoId")?.value.trim();

    if (!file) {
        exibirErro("erroDocumentos", "Selecione um arquivo PDF, PNG ou JPG para envio.");
        return;
    }

    const btn = document.getElementById("btnEnviarDocumento");
    if (btn) btn.disabled = true;

    try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("tipo_documento", tipoDocumento);
        if (dataEmissao) formData.append("data_emissao", dataEmissao);
        if (diagnosticoId) formData.append("diagnostico_id", diagnosticoId);

        await apiRequest("/documentos/upload", {
            method: "POST",
            body: formData,
            isFormData: true
        });
        event.target.reset();
        mostrarToast("Documento enviado com sucesso!");
        carregarDocumentosPaciente();
    } catch (erro) {
        exibirErro("erroDocumentos", erro.message || "Erro ao enviar documento.");
    } finally {
        if (btn) btn.disabled = false;
    }
}

// ==========================================
// ÁREA DO MÉDICO (/medicos e /receitas)
// ==========================================

function alternarAbaMedico(aba, event) {
    if (event) event.preventDefault();

    const abas = {
        atendimento: {
            el: document.getElementById("abaMedAtendimento"),
            nav: document.getElementById("navMedAtendimento"),
            titulo: "Atendimento e Pacientes"
        },
        ficha: {
            el: document.getElementById("abaMedFicha"),
            nav: document.getElementById("navMedFicha"),
            titulo: "Ficha, CID-10 e Alergias"
        },
        receitas: {
            el: document.getElementById("abaMedReceitas"),
            nav: document.getElementById("navMedReceitas"),
            titulo: "Receitas e Farmácia"
        }
    };

    Object.entries(abas).forEach(([chave, cfg]) => {
        if (cfg.el) cfg.el.classList.toggle("hidden", chave !== aba);
        if (cfg.nav) cfg.nav.classList.toggle("active", chave === aba);
    });

    const breadcrumb = document.getElementById("medBreadcrumbAtual");
    if (breadcrumb && abas[aba]) breadcrumb.textContent = abas[aba].titulo;

    const temPaciente = Boolean(document.getElementById("medPacienteId")?.value);
    document.getElementById("avisoSemPacienteFicha")?.classList.toggle("hidden", temPaciente);
    document.getElementById("conteudoFichaMedico")?.classList.toggle("hidden", !temPaciente);
    document.getElementById("avisoSemPacienteReceitas")?.classList.toggle("hidden", temPaciente);
    document.getElementById("conteudoReceitasMedico")?.classList.toggle("hidden", !temPaciente);
}

async function buscarPacientesMedico(event) {
    if (event) event.preventDefault();
    limparErro("erroMedico");
    limparSucesso("avisoAutorizacaoMedico");

    const tipo = document.getElementById("buscaMedicoTipo")?.value || "email";
    const valor = document.getElementById("buscaMedicoValor")?.value.trim() || "";
    const qs = valor ? `?${encodeURIComponent(tipo)}=${encodeURIComponent(valor)}` : "";
    const container = document.getElementById("listaPacientesMedico");
    if (!container) return;

    try {
        const data = await apiRequest(`/medicos/pacientes${qs}`);
        const pacientes = data.pacientes || [];
        container.innerHTML = "";

        if (pacientes.length === 0) {
            exibirSucesso(
                "avisoAutorizacaoMedico",
                "Nenhum paciente autorizado encontrado. Pela LGPD, o paciente precisa conceder autorização ao seu CRM em 'Meu Prontuário'."
            );
            return;
        }

        pacientes.forEach((pac) => {
            const escopos = Array.isArray(pac.escopos_autorizados) ? pac.escopos_autorizados.join(", ") : (pac.escopos_autorizados || "-");
            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>${escaparHtml(pac.name || pac.nome || `Paciente #${pac.id}`)}</strong>
                    <span>${escaparHtml(extrairEmail(pac.email))} · Status: ${escaparHtml(pac.status || "ativo")} · Escopos: ${escaparHtml(escopos)}</span>
                </div>
                <button type="button" class="btn-primary">Abrir Prontuário</button>
            `;
            div.querySelector("button").addEventListener("click", () => selecionarPacienteMedico(pac));
            container.appendChild(div);
        });
    } catch (erro) {
        if (erro.status === 403) {
            exibirErro("erroMedico", "Acesso bloqueado pela LGPD: solicite ao paciente que conceda autorização ao seu CRM em 'Meu Prontuário'.");
        } else {
            exibirErro("erroMedico", erro.message || "Erro ao buscar pacientes.");
        }
    }
}

async function selecionarPacienteMedico(paciente) {
    medPacienteAtual = paciente;
    document.getElementById("medPacienteId").value = paciente.id;
    document.getElementById("medPacienteNome").textContent = paciente.name || paciente.nome || `Paciente #${paciente.id}`;
    document.getElementById("medPacienteEmail").textContent = extrairEmail(paciente.email) || "-";
    const escopos = Array.isArray(paciente.escopos_autorizados) ? paciente.escopos_autorizados.join(", ") : (paciente.escopos_autorizados || "-");
    document.getElementById("medPacienteEscopos").textContent = escopos;
    document.getElementById("bannerPacienteSelecionadoMedico")?.classList.remove("hidden");

    alternarAbaMedico("ficha");
    await recarregarPacienteSelecionadoMedico();
}

async function recarregarPacienteSelecionadoMedico() {
    const pacienteId = document.getElementById("medPacienteId")?.value;
    if (!pacienteId) return;
    limparErro("erroMedico");

    try {
        const fichaData = await apiRequest(`/medicos/pacientes/${pacienteId}/ficha`);
        const ficha = fichaData.ficha_medica || {};
        document.getElementById("medFichaCns").value = ficha.cns || "";
        document.getElementById("medFichaTipoSanguineo").value = ficha.tipo_sanguineo || "";

        renderizarDiagnosticosMedico(pacienteId, fichaData.diagnosticos || []);
        renderizarAlergiasMedico(pacienteId, fichaData.alergias || []);
    } catch (erro) {
        if (erro.status === 403) {
            exibirErro("erroMedico", "Sem permissão para a ficha clínica deste paciente. Peça ao paciente que autorize o escopo 'prontuario' ou 'completo' em Meu Prontuário.");
        } else {
            exibirErro("erroMedico", erro.message || "Erro ao carregar ficha clínica.");
        }
    }

    try {
        const recData = await apiRequest(`/receitas?paciente_id=${pacienteId}`);
        medReceitasAtuais = recData.receitas || [];
        renderizarReceitasMedico();
    } catch (erro) {
        const lista = document.getElementById("listaReceitasMedico");
        if (lista) {
            lista.innerHTML = `<div class="list-item-box"><div><strong>Receitas indisponíveis</strong><span>${escaparHtml(erro.message)}</span></div></div>`;
        }
    }
}

function renderizarDiagnosticosMedico(pacienteId, lista) {
    const container = document.getElementById("medListaDiagnosticos");
    container.innerHTML = "";
    if (lista.length === 0) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum diagnóstico</strong><span>Adicione abaixo um novo CID-10.</span></div></div>`;
        return;
    }
    lista.forEach((d) => {
        const ativo = d.ativo !== false;
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${escaparHtml(d.cid_codigo)} — ${escaparHtml(d.descricao)}</strong>
                <span>${escaparHtml(d.observacoes || "Sem observações")} · Status: ${ativo ? "Ativo" : "Inativo"}</span>
            </div>
            <button type="button" class="btn-outline-sm">${ativo ? "Inativar" : "Reativar"}</button>
        `;
        div.querySelector("button").addEventListener("click", async () => {
            try {
                await apiRequest(`/medicos/pacientes/${pacienteId}/diagnosticos/${d.id}`, {
                    method: "PATCH",
                    body: { ativo: !ativo }
                });
                mostrarToast("Diagnóstico atualizado.");
                recarregarPacienteSelecionadoMedico();
            } catch (erro) {
                mostrarToast(erro.message || "Erro ao atualizar diagnóstico.", "erro");
            }
        });
        container.appendChild(div);
    });
}

function renderizarAlergiasMedico(pacienteId, lista) {
    const container = document.getElementById("medListaAlergias");
    container.innerHTML = "";
    if (lista.length === 0) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Nenhuma alergia registrada</strong><span>Adicione abaixo caso o paciente possua alergias.</span></div></div>`;
        return;
    }
    lista.forEach((a) => {
        const ativa = a.ativa !== false;
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${escaparHtml(a.substancia)} (${escaparHtml(a.gravidade || "-")})</strong>
                <span>${escaparHtml(a.observacoes || "Sem observações")} · Status: ${ativa ? "Ativa" : "Inativa"}</span>
            </div>
            <button type="button" class="btn-outline-sm">${ativa ? "Inativar" : "Reativar"}</button>
        `;
        div.querySelector("button").addEventListener("click", async () => {
            try {
                await apiRequest(`/medicos/pacientes/${pacienteId}/alergias/${a.id}`, {
                    method: "PATCH",
                    body: { ativa: !ativa }
                });
                mostrarToast("Alergia atualizada.");
                recarregarPacienteSelecionadoMedico();
            } catch (erro) {
                mostrarToast(erro.message || "Erro ao atualizar alergia.", "erro");
            }
        });
        container.appendChild(div);
    });
}

async function salvarFichaPacienteMedico(event) {
    event.preventDefault();
    const pacienteId = document.getElementById("medPacienteId").value;
    const cns = document.getElementById("medFichaCns").value.replace(/\D/g, "");
    const tipoSanguineo = document.getElementById("medFichaTipoSanguineo").value;

    if (cns && cns.length !== 15) {
        mostrarToast("O Cartão SUS (CNS) deve ter exatamente 15 dígitos.", "erro");
        return;
    }

    try {
        await apiRequest(`/medicos/pacientes/${pacienteId}/ficha`, {
            method: "PUT",
            body: { cns: cns || null, tipo_sanguineo: tipoSanguineo || null }
        });
        mostrarToast("Ficha médica salva com sucesso.");
        recarregarPacienteSelecionadoMedico();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao salvar ficha médica.", "erro");
    }
}

async function adicionarDiagnosticoMedico(event) {
    event.preventDefault();
    const pacienteId = document.getElementById("medPacienteId").value;
    const cid_codigo = document.getElementById("medDiagCid").value.trim().toUpperCase();
    const descricao = document.getElementById("medDiagDescricao").value.trim();
    const observacoes = document.getElementById("medDiagObs").value.trim();

    if (!cid_codigo || !descricao) {
        mostrarToast("Informe o código CID-10 e a descrição.", "erro");
        return;
    }

    try {
        await apiRequest(`/medicos/pacientes/${pacienteId}/diagnosticos`, {
            method: "POST",
            body: { cid_codigo, descricao, observacoes }
        });
        event.target.reset();
        mostrarToast("Diagnóstico adicionado.");
        recarregarPacienteSelecionadoMedico();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao adicionar diagnóstico.", "erro");
    }
}

async function adicionarAlergiaMedico(event) {
    event.preventDefault();
    const pacienteId = document.getElementById("medPacienteId").value;
    const substancia = document.getElementById("medAlergSubstancia").value.trim();
    const gravidade = document.getElementById("medAlergGravidade").value;
    const observacoes = document.getElementById("medAlergObs").value.trim();

    if (!substancia) {
        mostrarToast("Informe a substância.", "erro");
        return;
    }

    try {
        await apiRequest(`/medicos/pacientes/${pacienteId}/alergias`, {
            method: "POST",
            body: { substancia, gravidade, observacoes }
        });
        event.target.reset();
        mostrarToast("Alergia registrada.");
        recarregarPacienteSelecionadoMedico();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao adicionar alergia.", "erro");
    }
}

function atualizarDestinoReceitaMedico() {
    const destino = document.getElementById("medReceitaDestino")?.value;
    document.getElementById("grupoValidadeReceita")?.classList.toggle("hidden", destino !== "nova");
}

function renderizarReceitasMedico() {
    const selectDestino = document.getElementById("medReceitaDestino");
    if (selectDestino) {
        const ativas = medReceitasAtuais.filter((r) => (r.status || "ativa") === "ativa");
        selectDestino.innerHTML = `<option value="nova">Criar Nova Receita</option>` + ativas.map((r) =>
            `<option value="${r.id}">Adicionar item à Receita #${r.id}</option>`
        ).join("");
        atualizarDestinoReceitaMedico();
    }

    const container = document.getElementById("listaReceitasMedico");
    if (!container) return;
    container.innerHTML = "";

    if (medReceitasAtuais.length === 0) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Nenhuma receita emitida</strong><span>Use o formulário acima para criar a primeira receita do paciente.</span></div></div>`;
        return;
    }

    medReceitasAtuais.forEach((rec) => {
        container.appendChild(renderizarCardReceita(rec, {
            podeAlterarStatus: true,
            callbackAtualizacao: recarregarPacienteSelecionadoMedico
        }));
    });
}

async function prescreverReceitaMedico(event) {
    event.preventDefault();
    const pacienteId = Number(document.getElementById("medPacienteId").value);
    const destino = document.getElementById("medReceitaDestino").value;

    const item = {
        descricao_original: document.getElementById("medRecDescricao").value.trim(),
        dosagem: document.getElementById("medRecDosagem").value.trim(),
        via_administracao: document.getElementById("medRecVia").value.trim(),
        frequencia: document.getElementById("medRecFreq").value.trim(),
        duracao: document.getElementById("medRecDuracao").value.trim(),
        quantidade: document.getElementById("medRecQtd").value.trim(),
        orientacoes: document.getElementById("medRecOrientacoes").value.trim() || "Sem orientações adicionais",
        medicamento_id: null
    };

    if (!item.descricao_original || !item.dosagem || !item.frequencia) {
        mostrarToast("Preencha os campos obrigatórios da prescrição.", "erro");
        return;
    }

    try {
        if (destino === "nova") {
            const validadeDias = Number(document.getElementById("medRecValidade").value) || 15;
            await apiRequest("/receitas", {
                method: "POST",
                body: { paciente_id: pacienteId, validade_dias: validadeDias, itens: [item] }
            });
            mostrarToast("Nova receita criada com sucesso!");
        } else {
            await apiRequest(`/receitas/${destino}/itens`, {
                method: "POST",
                body: item
            });
            mostrarToast(`Item adicionado à Receita #${destino}.`);
        }
        event.target.reset();
        await recarregarPacienteSelecionadoMedico();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao salvar prescrição.", "erro");
    }
}

function imprimirProntuarioPacienteMedico() {
    const pacienteId = document.getElementById("medPacienteId")?.value;
    if (!pacienteId) return;
    abrirPdfDaRota(`/impressao/prontuario/${pacienteId}`);
}

// ==========================================
// ÁREA DA FARMÁCIA (/receitas)
// ==========================================

function alternarAbaFarmacia(aba, event) {
    if (event) event.preventDefault();

    const abas = {
        receitas: {
            el: document.getElementById("abaFarmReceitas"),
            nav: document.getElementById("navFarmReceitas"),
            titulo: "Receitas Autorizadas"
        },
        catalogo: {
            el: document.getElementById("abaFarmCatalogo"),
            nav: document.getElementById("navFarmCatalogo"),
            titulo: "Catálogo de Medicamentos"
        }
    };

    Object.entries(abas).forEach(([chave, cfg]) => {
        if (cfg.el) cfg.el.classList.toggle("hidden", chave !== aba);
        if (cfg.nav) cfg.nav.classList.toggle("active", chave === aba);
    });

    const breadcrumb = document.getElementById("farmBreadcrumbAtual");
    if (breadcrumb && abas[aba]) breadcrumb.textContent = abas[aba].titulo;

    if (aba === "receitas") carregarReceitasFarmacia();
    if (aba === "catalogo") buscarCatalogoMedicamentos();
}

async function carregarReceitasFarmacia(event) {
    if (event) event.preventDefault();
    const container = document.getElementById("listaReceitasFarmacia");
    if (!container) return;
    limparErro("erroFarmacia");

    const email = document.getElementById("farmBuscaEmail")?.value.trim() || "";
    const status = document.getElementById("farmFiltroStatus")?.value || "";
    const params = new URLSearchParams();
    if (email) params.set("email", email);
    if (status) params.set("status", status);
    const qs = params.toString() ? `?${params.toString()}` : "";

    try {
        const data = await apiRequest(`/receitas${qs}`);
        const receitas = data.receitas || [];
        container.innerHTML = "";

        if (receitas.length === 0) {
            container.innerHTML = `<section class="card"><strong>Nenhuma receita autorizada encontrada</strong><p class="card-desc" style="margin-top: 6px;">Pela LGPD, o paciente precisa conceder autorização de escopo "receitas" para o seu CRF em Meu Prontuário.</p></section>`;
            return;
        }

        receitas.forEach((rec) => {
            container.appendChild(renderizarCardReceita(rec, {
                podeAlterarStatus: true,
                callbackAtualizacao: () => carregarReceitasFarmacia()
            }));
        });
    } catch (erro) {
        exibirErro("erroFarmacia", erro.status === 403
            ? "Acesso negado (LGPD): o paciente precisa autorizar seu CRF com escopo 'receitas'."
            : (erro.message || "Erro ao carregar receitas."));
    }
}

async function buscarCatalogoMedicamentos(event) {
    if (event) event.preventDefault();
    const container = document.getElementById("listaCatalogoMedicamentos");
    if (!container) return;

    const q = document.getElementById("farmBuscaMedQuery")?.value.trim() || "";
    const qs = q ? `?q=${encodeURIComponent(q)}` : "";

    try {
        const data = await apiRequest(`/receitas/medicamentos${qs}`);
        const meds = data.medicamentos || [];
        container.innerHTML = meds.length === 0
            ? `<div class="list-item-box"><div><strong>Catálogo vazio</strong><span>Cadastre medicamentos no formulário ao lado.</span></div></div>`
            : meds.map((m) => `
                <div class="list-item-box">
                    <div>
                        <strong>${escaparHtml(m.name || m.nome || "-")}</strong>
                        <span>${escaparHtml(m.concentracao || "-")} · ${escaparHtml(m.forma_farmaceutica || "-")}</span>
                    </div>
                    <span class="badge-pill">#${escaparHtml(m.id)}</span>
                </div>
            `).join("");
    } catch (erro) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Erro ao carregar catálogo</strong><span>${escaparHtml(erro.message)}</span></div></div>`;
    }
}

async function cadastrarMedicamentoCatalogo(event) {
    event.preventDefault();
    const name = document.getElementById("medCatNome").value.trim();
    const concentracao = document.getElementById("medCatConcentracao").value.trim();
    const forma_farmaceutica = document.getElementById("medCatForma").value.trim();

    if (!name || !concentracao || !forma_farmaceutica) {
        mostrarToast("Preencha nome, concentração e forma farmacêutica.", "erro");
        return;
    }

    try {
        await apiRequest("/receitas/medicamentos", {
            method: "POST",
            body: { name, concentracao, forma_farmaceutica }
        });
        event.target.reset();
        mostrarToast("Medicamento cadastrado no catálogo!");
        buscarCatalogoMedicamentos();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao cadastrar medicamento.", "erro");
    }
}

// ==========================================
// ÁREA DO RH (/rh e /suporte)
// ==========================================

function selecionarPerfilRH(perfil) {
    const input = document.getElementById("rhTipoUsuario");
    if (!input) return;
    input.value = perfil;

    const botoes = {
        usuario: document.getElementById("rhBtnUsuario"),
        medico: document.getElementById("rhBtnMedico"),
        farmacia: document.getElementById("rhBtnFarmacia"),
        rh: document.getElementById("rhBtnRH")
    };
    Object.entries(botoes).forEach(([chave, btn]) => {
        if (!btn) return;
        const ativo = chave === perfil;
        btn.classList.toggle("active", ativo);
        btn.setAttribute("aria-pressed", String(ativo));
    });

    document.getElementById("rhCamposMedico")?.classList.toggle("hidden", perfil !== "medico");
    document.getElementById("rhCamposFarmacia")?.classList.toggle("hidden", perfil !== "farmacia");
}

async function registrarUsuarioPeloRH(event) {
    event.preventDefault();
    limparErro("erroRH");
    limparSucesso("sucessoRH");

    try {
        const payload = montarPayloadRegistro({
            complement: document.getElementById("rhTipoUsuario").value,
            name: document.getElementById("rhNome").value,
            email: document.getElementById("rhEmail").value,
            password: document.getElementById("rhSenha").value,
            crm: document.getElementById("rhCrm")?.value,
            ufCrm: document.getElementById("rhUfCrm")?.value,
            especialidade: document.getElementById("rhEspecialidade")?.value,
            crf: document.getElementById("rhCrf")?.value,
            ufCrf: document.getElementById("rhUfCrf")?.value,
            cnpj: document.getElementById("rhCnpj")?.value,
            nomeEstabelecimento: document.getElementById("rhEstabelecimento")?.value
        });

        const data = await apiRequest("/auth/register", { method: "POST", body: payload });
        event.target.reset();
        selecionarPerfilRH("usuario");
        exibirSucesso("sucessoRH", data.message || `Usuário cadastrado com sucesso (ID ${data.id}).`);
        mostrarToast("Usuário cadastrado!");
        carregarContasRH();
        carregarAuditoriaRH();
    } catch (erro) {
        exibirErro("erroRH", erro.message || "Erro ao cadastrar usuário.");
    }
}

async function carregarContasRH() {
    const container = document.getElementById("listaUsuariosRH");
    if (!container) return;

    const tipo = document.getElementById("rhFiltroTipoConta")?.value || "";
    const status = document.getElementById("rhFiltroStatusConta")?.value || "";
    const params = new URLSearchParams();
    if (tipo) params.set("tipo", tipo);
    if (status) params.set("status", status);
    const qs = params.toString() ? `?${params.toString()}` : "";

    try {
        const data = await apiRequest(`/rh/contas${qs}`);
        const contas = data.contas || [];
        container.innerHTML = "";

        if (contas.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhuma conta encontrada</strong><span>Ajuste os filtros ou cadastre uma nova conta acima.</span></div></div>`;
            return;
        }

        contas.forEach((c) => {
            const tipoConta = c.tipo || c.type || "usuario";
            const statusAtual = (c.status || "ativo").toLowerCase();
            const estaAtiva = statusAtual === "ativo" || statusAtual === "ativa";
            const proximoStatus = estaAtiva ? "inativo" : "ativo";

            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>${escaparHtml(c.name || c.nome || "-")} (${escaparHtml(extrairEmail(c.email))})</strong>
                    <span>Perfil: <strong>${escaparHtml(tipoConta)}</strong> · Status: ${escaparHtml(c.status || "ativo")} · ID: #${escaparHtml(c.id)}</span>
                </div>
                <button type="button" class="btn-outline-sm">${estaAtiva ? "Inativar" : "Ativar"}</button>
            `;
            div.querySelector("button").addEventListener("click", async () => {
                try {
                    await apiRequest(`/rh/contas/${encodeURIComponent(tipoConta)}/${c.id}/status`, {
                        method: "PATCH",
                        body: { status: proximoStatus }
                    });
                    mostrarToast(`Conta atualizada para ${proximoStatus}.`);
                    carregarContasRH();
                    carregarAuditoriaRH();
                } catch (erro) {
                    mostrarToast(erro.message || "Erro ao alterar status da conta.", "erro");
                }
            });
            container.appendChild(div);
        });
    } catch (erro) {
        exibirErro("erroRH", erro.message || "Erro ao carregar contas.");
    }
}

async function carregarChamadosRH() {
    const container = document.getElementById("listaChamadosRH");
    if (!container) return;

    try {
        const data = await apiRequest("/suporte/chamados");
        const chamados = data.chamados || [];
        container.innerHTML = "";

        if (chamados.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum chamado aberto</strong><span>Novos chamados de suporte aparecerão aqui.</span></div></div>`;
            return;
        }

        chamados.forEach((ch) => {
            const statusAtual = ch.status || "Aberto";
            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>#${escaparHtml(ch.id)} — ${escaparHtml(ch.assunto || "-")}</strong>
                    <span>${escaparHtml(ch.email_contato || "-")} · Categoria: ${escaparHtml(ch.categoria || "-")} · ${escaparHtml(ch.mensagem || "")}</span>
                </div>
                <select class="select-input" style="width: auto; padding: 6px 10px; font-size: 12px;">
                    <option value="Aberto" ${statusAtual === "Aberto" ? "selected" : ""}>Aberto</option>
                    <option value="Em atendimento" ${statusAtual === "Em atendimento" ? "selected" : ""}>Em atendimento</option>
                    <option value="Resolvido" ${statusAtual === "Resolvido" ? "selected" : ""}>Resolvido</option>
                    <option value="Encerrado" ${statusAtual === "Encerrado" ? "selected" : ""}>Encerrado</option>
                </select>
            `;
            const select = div.querySelector("select");
            select.addEventListener("change", async () => {
                try {
                    await apiRequest(`/suporte/chamados/${ch.id}`, {
                        method: "PATCH",
                        body: { status: select.value }
                    });
                    mostrarToast(`Chamado #${ch.id} marcado como "${select.value}".`);
                } catch (erro) {
                    mostrarToast(erro.message || "Erro ao atualizar chamado.", "erro");
                }
            });
            container.appendChild(div);
        });
    } catch (erro) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Erro ao carregar chamados</strong><span>${escaparHtml(erro.message)}</span></div></div>`;
    }
}

async function carregarAuditoriaRH() {
    const tbody = document.getElementById("tabelaAuditoriaRH");
    if (!tbody) return;

    const categoria = document.getElementById("rhFiltroCategoriaAuditoria")?.value || "";
    const qs = categoria ? `?categoria=${encodeURIComponent(categoria)}&limit=50` : "?limit=50";

    try {
        const data = await apiRequest(`/rh/auditoria${qs}`);
        const eventos = data.auditoria || [];
        tbody.innerHTML = "";

        if (eventos.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6">Nenhum evento de auditoria encontrado.</td></tr>`;
            return;
        }

        eventos.forEach((ev) => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td>#${escaparHtml(ev.id)}</td>
                <td><span class="badge-pill">${escaparHtml(ev.categoria || "-")}</span></td>
                <td><strong>${escaparHtml(ev.acao || "-")}</strong></td>
                <td>${escaparHtml(ev.entidade || "-")} ${ev.entidade_id ? `(#${escaparHtml(ev.entidade_id)})` : ""}</td>
                <td>${escaparHtml(formatarDataHora(ev.criado_em || ev.data_hora))}</td>
                <td>${escaparHtml(ev.detalhes || ev.descricao || "-")}</td>
            `;
            tbody.appendChild(tr);
        });
    } catch (erro) {
        tbody.innerHTML = `<tr><td colspan="6">${escaparHtml(erro.message || "Erro ao carregar auditoria.")}</td></tr>`;
    }
}

function imprimirAuditoriaRH() {
    const categoria = document.getElementById("rhFiltroCategoriaAuditoria")?.value || "";
    const qs = categoria ? `?categoria=${encodeURIComponent(categoria)}&limit=100` : "?limit=100";
    abrirPdfDaRota(`/impressao/auditoria-rh${qs}`);
}

function carregarPaginaRH() {
    carregarContasRH();
    carregarChamadosRH();
    carregarAuditoriaRH();
}

// ==========================================
// SUPORTE (/suporte/chamados) E TERMOS (/auth/aceite_termos)
// ==========================================

async function carregarChamadosSuporte() {
    const container = document.getElementById("listaChamadosSuporte");
    const aviso = document.getElementById("avisoChamadosSuporte");
    if (!container) return;

    if (!getAccessToken()) {
        if (aviso) aviso.textContent = "Faça login como Paciente ou RH para consultar o histórico dos seus chamados.";
        container.innerHTML = "";
        return;
    }

    try {
        const data = await apiRequest("/suporte/chamados");
        const chamados = data.chamados || [];
        if (aviso) aviso.textContent = chamados.length ? "" : "Nenhum chamado registrado ainda.";
        container.innerHTML = chamados.map((ch) => `
            <div class="list-item-box">
                <div>
                    <strong>#${escaparHtml(ch.id)} — ${escaparHtml(ch.assunto || "-")}</strong>
                    <span>${escaparHtml(ch.email_contato || "-")} · Categoria: ${escaparHtml(ch.categoria || "-")}</span>
                </div>
                <span class="badge-pill">${escaparHtml(ch.status || "Aberto")}</span>
            </div>
        `).join("");
    } catch {
        if (aviso) aviso.textContent = "A listagem de chamados está disponível para sessões de Paciente ou RH.";
        container.innerHTML = "";
    }
}

async function enviarChamadoSuporte(event) {
    event.preventDefault();
    limparErro("erroSuporte");
    limparSucesso("sucessoSuporte");

    const email_contato = document.getElementById("supEmail").value.trim();
    const categoria = document.getElementById("supCategoria").value;
    const assunto = document.getElementById("supAssunto").value.trim();
    const mensagem = document.getElementById("supMensagem").value.trim();

    if (!validarEmail(email_contato)) {
        exibirErro("erroSuporte", "Informe um e-mail válido para retorno.");
        return;
    }
    if (assunto.length < 4 || mensagem.length < 8) {
        exibirErro("erroSuporte", "Preencha o assunto e descreva sua solicitação com mais detalhes.");
        return;
    }

    const btn = document.getElementById("btnEnviarSuporte");
    if (btn) btn.disabled = true;

    try {
        const data = await apiRequest("/suporte/chamados", {
            method: "POST",
            auth: Boolean(getAccessToken()),
            body: { email_contato, categoria, assunto, mensagem }
        });
        event.target.reset();
        exibirSucesso("sucessoSuporte", data.message || "Chamado enviado com sucesso!");
        mostrarToast("Chamado registrado.");
        carregarChamadosSuporte();
    } catch (erro) {
        exibirErro("erroSuporte", erro.message || "Erro ao enviar chamado.");
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function aceitarTermosLogado() {
    const feedback = document.getElementById("feedbackTermos");
    if (!getAccessToken()) {
        if (feedback) {
            feedback.textContent = "Faça login na sua conta para registrar formalmente o aceite dos termos.";
            feedback.classList.remove("hidden");
        }
        return;
    }

    try {
        await apiRequest("/auth/aceite_termos", {
            method: "POST",
            body: { tipo_termo: "termos_uso", versao_termo: "1.0" }
        });
        await apiRequest("/auth/aceite_termos", {
            method: "POST",
            body: { tipo_termo: "politica_privacidade", versao_termo: "1.0" }
        });
        if (feedback) {
            feedback.textContent = "Aceite dos Termos de Uso e Política de Privacidade (v1.0) registrado com sucesso.";
            feedback.classList.remove("hidden");
        }
        mostrarToast("Aceite LGPD registrado!");
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao registrar aceite.", "erro");
    }
}

// ==========================================
// INICIALIZAÇÃO POR PÁGINA
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {
    aplicarTemaSalvo();

    const pagina = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
    const paginasProtegidas = new Set([
        "dashboard.html",
        "prontuario.html",
        "medicamentos.html",
        "exames.html",
        "documentos.html",
        "medico.html",
        "farmacia.html",
        "rh.html"
    ]);

    if (paginasProtegidas.has(pagina) && !getAccessToken()) {
        window.location.href = "index.html";
        return;
    }

    if (getAccessToken()) {
        await carregarUsuarioAtual();
    }

    if (pagina === "dashboard.html") carregarDashboardPaciente();
    if (pagina === "prontuario.html") carregarProntuarioPaciente();
    if (pagina === "medicamentos.html") carregarMedicamentosPaciente();
    if (pagina === "exames.html") carregarExamesPaciente();
    if (pagina === "documentos.html") carregarDocumentosPaciente();
    if (pagina === "medico.html") {
        alternarAbaMedico("atendimento");
        buscarPacientesMedico();
    }
    if (pagina === "farmacia.html") {
        alternarAbaFarmacia("receitas");
    }
    if (pagina === "rh.html") carregarPaginaRH();
    if (pagina === "suporte.html") carregarChamadosSuporte();
});