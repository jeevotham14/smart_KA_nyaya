import io
from docx import Document
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter

def generate_pdf_buffer(content_text: str) -> io.BytesIO:
    buffer = io.BytesIO()
    c = canvas.Canvas(buffer, pagesize=letter)
    
    # Split text into lines to avoid running off the page
    textobject = c.beginText()
    textobject.setTextOrigin(50, 750)
    textobject.setFont("Helvetica", 12)
    
    lines = content_text.split('\n')
    for line in lines:
        textobject.textLine(line)
        
    c.drawText(textobject)
    c.showPage()
    c.save()
    
    buffer.seek(0)
    return buffer

def generate_docx_buffer(content_text: str) -> io.BytesIO:
    buffer = io.BytesIO()
    doc = Document()
    
    for line in content_text.split('\n'):
        doc.add_paragraph(line)
        
    doc.save(buffer)
    buffer.seek(0)
    return buffer


def generate_chat_transcript_pdf(
    appointment_meta: dict,
    messages: list[dict],
    documents: list[dict] | None = None,
) -> io.BytesIO:
    """Build a structured, printable PDF consultation chat record with ReportLab."""
    from html import escape
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    buffer = io.BytesIO()
    pdf = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"Consultation Chat Record - {appointment_meta.get('id', '')}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "NyayaTitle",
        parent=styles["Heading1"],
        fontSize=15,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=4,
    )
    subtitle_style = ParagraphStyle(
        "NyayaSub",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#475569"),
        spaceAfter=10,
    )
    section_style = ParagraphStyle(
        "NyayaSection",
        parent=styles["Heading2"],
        fontSize=11,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=10,
        spaceAfter=6,
    )
    meta_style = ParagraphStyle("NyayaMeta", parent=styles["Normal"], fontSize=8.5, leading=11)
    msg_header_style = ParagraphStyle(
        "MsgHeader",
        parent=styles["Normal"],
        fontSize=8,
        textColor=colors.HexColor("#64748B"),
        spaceAfter=2,
    )
    msg_body_style = ParagraphStyle(
        "MsgBody",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor("#0F172A"),
    )
    footer_style = ParagraphStyle(
        "NyayaFooter",
        parent=styles["Normal"],
        fontSize=7.5,
        textColor=colors.HexColor("#64748B"),
        spaceBefore=12,
    )

    story = [
        Paragraph("SMART KARNATAKA NYAYA — OFFICIAL CONSULTATION CHAT RECORD", title_style),
        Paragraph("Confidential Citizen–Advocate Communication Transcript", subtitle_style),
    ]

    meta_rows = [
        [
            Paragraph("<b>Consultation ID:</b> " + escape(str(appointment_meta.get("id", ""))), meta_style),
            Paragraph("<b>Status:</b> " + escape(str(appointment_meta.get("status", ""))), meta_style),
        ],
        [
            Paragraph("<b>Citizen:</b> " + escape(str(appointment_meta.get("citizen_name", "Citizen"))), meta_style),
            Paragraph("<b>Advocate:</b> " + escape(str(appointment_meta.get("advocate_name", "Advocate"))), meta_style),
        ],
        [
            Paragraph("<b>Category:</b> " + escape(str(appointment_meta.get("legal_category", ""))), meta_style),
            Paragraph(
                "<b>Appointment:</b> "
                + escape(
                    f"{appointment_meta.get('appointment_date', '')} "
                    f"{appointment_meta.get('start_time', '')}-{appointment_meta.get('end_time', '')}"
                ),
                meta_style,
            ),
        ],
    ]
    meta_table = Table(meta_rows, colWidths=[87 * mm, 87 * mm])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F8FAFC")),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#CBD5E1")),
                ("INNERGRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#E2E8F0")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.append(meta_table)

    story.append(Paragraph("Message History", section_style))
    if not messages:
        story.append(Paragraph("No messages recorded in this consultation.", meta_style))
    else:
        for msg in messages:
            role = str(msg.get("sender_role", "USER"))
            name = str(msg.get("sender_name") or role)
            ts = str(msg.get("created_at") or "")
            read_label = "Read" if msg.get("read_at") else "Sent"
            bg = "#FEF3C7" if role == "ADVOCATE" else "#F1F5F9"
            border = "#D97706" if role == "ADVOCATE" else "#94A3B8"
            body_html = escape(str(msg.get("message_text", ""))).replace("\n", "<br/>")
            block = Table(
                [
                    [Paragraph(f"<b>{escape(name)}</b> ({escape(role)})  •  {escape(ts)}  •  {read_label}", msg_header_style)],
                    [Paragraph(body_html, msg_body_style)],
                ],
                colWidths=[174 * mm],
            )
            block.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(bg)),
                        ("LINEBEFORE", (0, 0), (0, -1), 2.5, colors.HexColor(border)),
                        ("TOPPADDING", (0, 0), (-1, -1), 4),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                        ("LEFTPADDING", (0, 0), (-1, -1), 8),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ]
                )
            )
            story.append(block)
            story.append(Spacer(1, 5))

    if documents:
        story.append(Paragraph("Shared Consultation Documents", section_style))
        doc_rows = [[
            Paragraph("<b>Filename</b>", meta_style),
            Paragraph("<b>Type</b>", meta_style),
            Paragraph("<b>Size (bytes)</b>", meta_style),
        ]]
        for d in documents:
            doc_rows.append([
                Paragraph(escape(str(d.get("filename", ""))), meta_style),
                Paragraph(escape(str(d.get("document_type", ""))), meta_style),
                Paragraph(escape(str(d.get("size", 0))), meta_style),
            ])
        doc_table = Table(doc_rows, colWidths=[96 * mm, 48 * mm, 30 * mm])
        doc_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E2E8F0")),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(doc_table)

    story.append(
        Paragraph(
            "Generated by Smart Karnataka Nyaya. This transcript is preserved for the citizen and assigned advocate only.",
            footer_style,
        )
    )

    pdf.build(story)
    buffer.seek(0)
    return buffer
