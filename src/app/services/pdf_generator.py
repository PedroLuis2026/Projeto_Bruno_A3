import datetime
import io
from typing import Optional
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from ..models import (
    Documents,
    Exame,
    FichaMedica,
    Historico,
    PacienteAlergia,
    PacienteDiagnostico,
    ProcessamentoOcr,
    Receita,
    Rh,
    User,
)

PRIMARY_COLOR = colors.HexColor("#1E3A5F")
ACCENT_BG = colors.HexColor("#F1F5F9")
BORDER_COLOR = colors.HexColor("#CBD5E1")
MUTED_TEXT = colors.HexColor("#475569")

AVISO_LGPD = (
    "Documento gerado pelo Prontuário Digital. Contém dados pessoais protegidos "
    "pela LGPD (Lei nº 13.709/2018). Uso restrito à finalidade autorizada pelo titular."
)


def _fmt_dt(dt: Optional[datetime.datetime], com_hora: bool = True) -> str:
    if not dt:
        return "—"
    return dt.strftime("%d/%m/%Y %H:%M") if com_hora else dt.strftime("%d/%m/%Y")


def _safe(valor) -> str:
    if valor is None or str(valor).strip() == "":
        return "—"
    return escape(str(valor)).replace("\n", "<br/>")


def _build_styles():
    base = getSampleStyleSheet()
    return {
        "brand": ParagraphStyle(
            "Brand",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=10,
            textColor=PRIMARY_COLOR,
            spaceAfter=2,
        ),
        "title": ParagraphStyle(
            "DocTitle",
            parent=base["Heading1"],
            fontName="Helvetica-Bold",
            fontSize=16,
            leading=20,
            textColor=colors.HexColor("#0F172A"),
            spaceAfter=4,
        ),
        "subtitle": ParagraphStyle(
            "DocSubtitle",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9,
            textColor=MUTED_TEXT,
            spaceAfter=10,
        ),
        "section": ParagraphStyle(
            "SectionHeading",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=11,
            textColor=PRIMARY_COLOR,
            spaceBefore=10,
            spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "BodyTextCustom",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.5,
            leading=13,
            textColor=colors.HexColor("#1E293B"),
        ),
        "cell": ParagraphStyle(
            "CellText",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=11,
            textColor=colors.HexColor("#1E293B"),
        ),
        "cell_bold": ParagraphStyle(
            "CellBold",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11,
            textColor=colors.HexColor("#0F172A"),
        ),
        "header_cell": ParagraphStyle(
            "HeaderCell",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11,
            textColor=colors.white,
        ),
        "footer": ParagraphStyle(
            "FooterNotice",
            parent=base["Normal"],
            fontName="Helvetica-Oblique",
            fontSize=7.5,
            leading=10,
            textColor=MUTED_TEXT,
        ),
    }


def _render_pdf(titulo: str, subtitulo: str, elements_fn) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=1.8 * cm,
        rightMargin=1.8 * cm,
        topMargin=1.8 * cm,
        bottomMargin=1.8 * cm,
        title=titulo,
        author="Prontuário Digital",
    )
    styles = _build_styles()
    agora = datetime.datetime.now()

    story = [
        Paragraph("PRONTUÁRIO DIGITAL", styles["brand"]),
        Paragraph(_safe(titulo), styles["title"]),
        Paragraph(
            f"{_safe(subtitulo)} &nbsp;|&nbsp; Gerado em {_fmt_dt(agora)}",
            styles["subtitle"],
        ),
        HRFlowable(width="100%", thickness=1, color=PRIMARY_COLOR, spaceAfter=10),
    ]

    story.extend(elements_fn(styles))

    story.append(Spacer(1, 14))
    story.append(HRFlowable(width="100%", thickness=0.6, color=BORDER_COLOR, spaceAfter=6))
    story.append(Paragraph(_safe(AVISO_LGPD), styles["footer"]))

    doc.build(story)
    return buffer.getvalue()


def _info_grid(rows: list[tuple[str, str]], styles) -> Table:
    table_data = [
        [
            Paragraph(_safe(k), styles["cell_bold"]),
            Paragraph(_safe(v), styles["cell"]),
        ]
        for k, v in rows
    ]
    tbl = Table(table_data, colWidths=[5.0 * cm, 12.4 * cm])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), ACCENT_BG),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_COLOR),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    return tbl


def _styled_data_table(headers: list[str], rows: list[list[str]], col_widths, styles) -> Table:
    data = [[Paragraph(_safe(h), styles["header_cell"]) for h in headers]]
    for row in rows:
        data.append([Paragraph(_safe(cell), styles["cell"]) for cell in row])

    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), PRIMARY_COLOR),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, ACCENT_BG]),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_COLOR),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    return tbl


def gerar_pdf_receita(receita: Receita) -> bytes:
    """Gera o PDF estruturado da Receita Digital com itens prescritos e dados do CRM."""
    paciente = receita.paciente
    medico = receita.medico
    dm = medico.dados_medico if medico else None
    crm_texto = f"CRM {dm.crm}-{dm.uf_crm}" if dm else "Não informado"
    especialidade = dm.especialidade if dm else "—"

    def build_body(styles):
        story = [Paragraph("Identificação da Prescrição", styles["section"])]
        story.append(
            _info_grid(
                [
                    ("Receita nº", f"#{receita.id}"),
                    ("Paciente", paciente.name if paciente else "—"),
                    ("E-mail do Paciente", paciente.email.email_name if paciente and paciente.email else "—"),
                    ("Médico Prescritor", medico.name if medico else "—"),
                    ("Registro / Especialidade", f"{crm_texto} — {especialidade}"),
                    ("Data de Emissão", _fmt_dt(receita.data_emissao)),
                    ("Validade", _fmt_dt(receita.data_validade, com_hora=False)),
                    ("Status da Receita", receita.status.capitalize()),
                ],
                styles,
            )
        )

        story.append(Paragraph("Itens Prescritos", styles["section"]))
        itens = sorted(receita.receita_itens or [], key=lambda i: i.ordem)
        if itens:
            rows = []
            for item in itens:
                posologia = f"{item.via_administracao}\n{item.frequencia} ({item.duracao})"
                rows.append(
                    [
                        str(item.ordem),
                        f"{item.descricao_original}\nDosagem: {item.dosagem}",
                        posologia,
                        item.quantidade,
                        item.orientacoes or "Sem orientações adicionais",
                        item.status_farmacia,
                    ]
                )
            story.append(
                _styled_data_table(
                    ["#", "Medicamento", "Posologia", "Quantidade", "Orientações", "Farmácia"],
                    rows,
                    [0.8 * cm, 4.0 * cm, 3.6 * cm, 2.5 * cm, 3.7 * cm, 2.8 * cm],
                    styles,
                )
            )
        else:
            story.append(Paragraph("Nenhum item registrado nesta receita.", styles["body"]))

        story.append(Spacer(1, 16))
        story.append(
            Paragraph(
                f"<b>Assinatura Digital do Prescritor:</b> {_safe(medico.name if medico else '—')} ({_safe(crm_texto)})",
                styles["body"],
            )
        )
        return story

    return _render_pdf(
        titulo=f"Receituário Médico Digital #{receita.id}",
        subtitulo="Documento eletrônico para conferência e dispensação farmacêutica",
        elements_fn=build_body,
    )


def gerar_pdf_prontuario(
    paciente: User,
    ficha: Optional[FichaMedica],
    diagnosticos: list[PacienteDiagnostico],
    alergias: list[PacienteAlergia],
    receitas: list[Receita],
) -> bytes:
    """Gera o PDF completo do Prontuário / Ficha Médica Digital (sem Laudo Oficial INSS)."""

    def build_body(styles):
        story = [Paragraph("Dados do Titular e Ficha Médica", styles["section"])]
        story.append(
            _info_grid(
                [
                    ("Paciente", paciente.name),
                    ("E-mail", paciente.email.email_name if paciente.email else "—"),
                    ("Status da Conta", paciente.status.capitalize()),
                    ("Cartão Nacional de Saúde (CNS)", ficha.cns if ficha and ficha.cns else "Não informado"),
                    ("Tipo Sanguíneo", ficha.tipo_sanguineo if ficha and ficha.tipo_sanguineo else "Não informado"),
                    ("Última Atualização Clínica", _fmt_dt(ficha.atualizado_em if ficha else None)),
                ],
                styles,
            )
        )

        story.append(Paragraph("Doenças e Condições Registradas (CID-10)", styles["section"]))
        if diagnosticos:
            rows = []
            for d in diagnosticos:
                dm = d.medico.dados_medico if d.medico else None
                med_label = (
                    f"{d.medico.name} (CRM {dm.crm}-{dm.uf_crm})"
                    if d.medico and dm
                    else (d.medico.name if d.medico else "—")
                )
                rows.append(
                    [
                        d.cid_codigo,
                        d.descricao,
                        d.observacoes or "—",
                        med_label,
                        _fmt_dt(d.registrado_em, com_hora=False),
                    ]
                )
            story.append(
                _styled_data_table(
                    ["CID-10", "Descrição", "Observações", "Médico", "Data"],
                    rows,
                    [1.8 * cm, 4.6 * cm, 4.4 * cm, 4.4 * cm, 2.2 * cm],
                    styles,
                )
            )
        else:
            story.append(Paragraph("Nenhum diagnóstico ativo registrado.", styles["body"]))

        story.append(Paragraph("Alergias Registradas", styles["section"]))
        if alergias:
            rows = [
                [
                    a.substancia,
                    (a.gravidade or "Não informada").capitalize(),
                    a.observacoes or "—",
                    _fmt_dt(a.registrado_em, com_hora=False),
                ]
                for a in alergias
            ]
            story.append(
                _styled_data_table(
                    ["Substância", "Gravidade", "Observações", "Registrado em"],
                    rows,
                    [4.5 * cm, 2.8 * cm, 7.6 * cm, 2.5 * cm],
                    styles,
                )
            )
        else:
            story.append(Paragraph("Nenhuma alergia ativa registrada.", styles["body"]))

        story.append(Paragraph("Histórico de Receitas Digitais", styles["section"]))
        if receitas:
            rows = []
            for r in receitas[:15]:
                itens_nomes = ", ".join(i.descricao_original for i in (r.receita_itens or [])) or "Sem itens"
                rows.append(
                    [
                        f"#{r.id}",
                        _fmt_dt(r.data_emissao, com_hora=False),
                        _fmt_dt(r.data_validade, com_hora=False),
                        r.status.capitalize(),
                        r.medico.name if r.medico else "—",
                        itens_nomes,
                    ]
                )
            story.append(
                _styled_data_table(
                    ["ID", "Emissão", "Validade", "Status", "Médico", "Itens"],
                    rows,
                    [1.2 * cm, 2.2 * cm, 2.2 * cm, 2.2 * cm, 3.6 * cm, 6.0 * cm],
                    styles,
                )
            )
        else:
            story.append(Paragraph("Nenhuma receita registrada.", styles["body"]))

        return story

    return _render_pdf(
        titulo="Prontuário e Ficha Médica Digital",
        subtitulo=f"Titular: {paciente.name}",
        elements_fn=build_body,
    )


def gerar_pdf_exame_ocr(
    paciente: User,
    exame: Optional[Exame],
    documento: Optional[Documents],
    ocr: Optional[ProcessamentoOcr],
) -> bytes:
    """Gera o PDF de Relatório de Exame e Leitura OCR."""

    def build_body(styles):
        info_rows = [
            ("Paciente", paciente.name),
            ("E-mail", paciente.email.email_name if paciente.email else "—"),
        ]
        if exame:
            info_rows.extend(
                [
                    ("Exame", exame.titulo),
                    ("Data de Realização", _fmt_dt(exame.data_realizacao, com_hora=False)),
                    ("Status do Exame", exame.status.capitalize()),
                ]
            )
        if documento:
            info_rows.extend(
                [
                    ("Arquivo Original", documento.nome_arquivo),
                    ("Formato (MIME)", documento.mime_type),
                    ("Integridade (SHA-256)", documento.sha256),
                    ("Enviado em", _fmt_dt(documento.data_envio)),
                ]
            )

        story = [
            Paragraph("Dados do Exame e Documento", styles["section"]),
            _info_grid(info_rows, styles),
        ]

        story.append(Paragraph("Resultado do Processamento OCR", styles["section"]))
        if ocr:
            conf_txt = f"{ocr.confianca:.1f}%" if ocr.confianca is not None else "—"
            story.append(
                _info_grid(
                    [
                        ("Versão OCR", f"v{ocr.versao}"),
                        ("Motor OCR", ocr.motor_ocr),
                        ("Status OCR", ocr.status.capitalize()),
                        ("Confiança", conf_txt),
                        ("Processado em", _fmt_dt(ocr.processado_em)),
                    ],
                    styles,
                )
            )
            story.append(Spacer(1, 8))
            story.append(Paragraph("Texto Extraído:", styles["cell_bold"]))
            story.append(Spacer(1, 4))
            story.append(
                Paragraph(
                    _safe(ocr.texto_extraido or "Aguardando extração de texto."),
                    styles["body"],
                )
            )
        else:
            story.append(
                Paragraph("Nenhum processamento OCR registrado para este exame/documento.", styles["body"])
            )

        return story

    titulo = f"Relatório de Exame: {exame.titulo}" if exame else "Relatório de Leitura OCR"
    return _render_pdf(
        titulo=titulo,
        subtitulo="Extração e consolidação de resultado digitalizado",
        elements_fn=build_body,
    )


def gerar_pdf_auditoria_rh(eventos: list[Historico], operador_rh: Rh) -> bytes:
    """Gera PDF de auditoria estritamente administrativa/segurança para o RH (LGPD)."""
    eventos_filtrados = [
        e for e in eventos if e.categoria in ("administrativo", "seguranca")
    ]

    def build_body(styles):
        story = [
            Paragraph("Identificação da Emissão", styles["section"]),
            _info_grid(
                [
                    ("Operador RH", operador_rh.name),
                    ("Matrícula", operador_rh.matricula or "Não informada"),
                    ("Total de Eventos", str(len(eventos_filtrados))),
                    (
                        "Escopo LGPD",
                        "Somente eventos administrativos e de segurança (zero dados clínicos)",
                    ),
                ],
                styles,
            ),
            Paragraph("Registros de Auditoria", styles["section"]),
        ]

        if eventos_filtrados:
            rows = []
            for ev in eventos_filtrados:
                autor = "Sistema"
                for actor in (ev.rh, ev.medico, ev.farmacia, ev.user):
                    if actor:
                        autor = f"{actor.type.tipo} #{actor.id}"
                        break
                rows.append(
                    [
                        f"#{ev.id}",
                        _fmt_dt(ev.data_hora),
                        ev.categoria,
                        autor,
                        ev.acao,
                        f"{ev.entidade_nome} #{ev.entidade_id}",
                        "OK" if ev.sucesso else "Negado",
                        ev.ip_origem or "—",
                    ]
                )
            story.append(
                _styled_data_table(
                    ["ID", "Data/Hora", "Categoria", "Autor", "Ação", "Entidade", "Status", "IP"],
                    rows,
                    [1.1 * cm, 2.5 * cm, 2.0 * cm, 2.0 * cm, 3.6 * cm, 2.4 * cm, 1.5 * cm, 2.3 * cm],
                    styles,
                )
            )
        else:
            story.append(Paragraph("Nenhum evento encontrado no período.", styles["body"]))

        return story

    return _render_pdf(
        titulo="Relatório de Auditoria Administrativa (RH)",
        subtitulo="Trilha de rastreabilidade operacional e de segurança",
        elements_fn=build_body,
    )
