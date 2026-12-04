// ==========================================
// VIEWMODEL: AUTENTICAÇÃO, RECUPERAÇÃO, CADASTRO E TERMOS
// ==========================================

let recoveryTokenMemoria = null;
let recoveryEmailMemoria = "";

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
        const data = await AuthModel.login({
            email,
            password,
            manter_conectado: manterConectado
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
        const data = await AuthModel.recover(email);
        recoveryTokenMemoria = data.verification_token || null;
        recoveryEmailMemoria = email;

        document.getElementById("formSolicitarCodigo")?.classList.add("hidden");
        document.getElementById("formRedefinirSenha")?.classList.remove("hidden");

        const titulo = document.getElementById("tituloRecuperacao");
        const subtitulo = document.getElementById("subtituloRecuperacao");
        if (titulo) titulo.textContent = "Definir nova senha";
        if (subtitulo) {
            subtitulo.textContent = `Informe o código de 6 dígitos enviado para ${email} e escolha sua nova senha.`;
        }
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
        const data = await AuthModel.updatePassword({
            email: recoveryEmailMemoria,
            codigo,
            verification_token: recoveryTokenMemoria,
            new_password: newPassword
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

        const data = await AuthModel.register(payload);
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
        await AuthModel.aceitarTermo("termos_uso", "1.0");
        await AuthModel.aceitarTermo("politica_privacidade", "1.0");
        if (feedback) {
            feedback.textContent = "Aceite dos Termos de Uso e Política de Privacidade (v1.0) registrado com sucesso.";
            feedback.classList.remove("hidden");
        }
        mostrarToast("Aceite LGPD registrado!");
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao registrar aceite.", "erro");
    }
}
