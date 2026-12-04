// ==========================================
// VIEWMODEL: ÁREA DA FARMÁCIA (DISPENSAÇÃO E CATÁLOGO)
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
        const data = await ReceitaModel.listar(qs);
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
        exibirErro(
            "erroFarmacia",
            erro.status === 403
                ? "Acesso negado (LGPD): o paciente precisa autorizar seu CRF com escopo 'receitas'."
                : (erro.message || "Erro ao carregar receitas.")
        );
    }
}

async function buscarCatalogoMedicamentos(event) {
    if (event) event.preventDefault();
    const container = document.getElementById("listaCatalogoMedicamentos");
    if (!container) return;

    const q = document.getElementById("farmBuscaMedQuery")?.value.trim() || "";
    const qs = q ? `?q=${encodeURIComponent(q)}` : "";

    try {
        const data = await ReceitaModel.listarMedicamentos(qs);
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
        await ReceitaModel.criarMedicamento({ name, concentracao, forma_farmaceutica });
        event.target.reset();
        mostrarToast("Medicamento cadastrado no catálogo!");
        buscarCatalogoMedicamentos();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao cadastrar medicamento.", "erro");
    }
}
