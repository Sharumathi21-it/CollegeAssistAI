"""Local extraction helpers for files sent to CollegeAssistAI."""
import base64
import csv
import html
import io
import os
import re
import tempfile
from functools import lru_cache


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
AUDIO_EXTENSIONS = {".mp3", ".mp4", ".mpeg", ".mpga", ".m4a", ".wav", ".webm", ".ogg", ".flac"}
VIDEO_EXTENSIONS = {".mp4", ".webm"}
MAX_TEXT_CHARS = 40_000


def _extract_docx(raw):
    from docx import Document
    document = Document(io.BytesIO(raw))
    blocks = [paragraph.text for paragraph in document.paragraphs if paragraph.text.strip()]
    for table in document.tables:
        blocks.extend(" | ".join(cell.text.strip() for cell in row.cells) for row in table.rows)
    return "\n".join(blocks)


def _vision_image(raw):
    from PIL import Image
    image = Image.open(io.BytesIO(raw)).convert("RGB")
    image.thumbnail((1280, 1280))
    output = io.BytesIO()
    image.save(output, format="JPEG", quality=82, optimize=True)
    return base64.b64encode(output.getvalue()).decode("ascii")


def _extract_pptx(raw, include_images=True):
    from pptx import Presentation
    deck = Presentation(io.BytesIO(raw))
    text = []
    images = []
    for slide_number, slide in enumerate(deck.slides, start=1):
        slide_text = []
        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False) and shape.text.strip():
                slide_text.append(shape.text.strip())
            if getattr(shape, "has_table", False):
                for row in shape.table.rows:
                    slide_text.append(" | ".join(cell.text.strip() for cell in row.cells))
            if include_images and shape.shape_type == 13 and len(images) < 8:
                try:
                    images.append(_vision_image(shape.image.blob))
                except Exception:
                    continue
        if slide_text:
            text.append(f"Slide {slide_number}:\n" + "\n".join(slide_text))
    return "\n\n".join(text), images


def _extract_pdf(raw, include_images=True):
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(raw))
    page_text = []
    for index in range(min(60, len(reader.pages))):
        page = reader.pages[index]
        text = (page.extract_text() or "").strip()
        if text:
            page_text.append(f"Page {index + 1}:\n{text}")
    text = "\n\n".join(page_text)
    images = []
    if include_images and not text.strip():
        import fitz
        document = fitz.open(stream=raw, filetype="pdf")
        for index in range(min(5, len(document))):
            page = document.load_page(index)
            pixmap = page.get_pixmap(matrix=fitz.Matrix(1.15, 1.15), alpha=False)
            images.append(_vision_image(pixmap.tobytes("png")))
    return text, images


def extract_attachment(filename, raw, include_images=True):
    """Return extracted text, vision images, and an optional local audio payload."""
    ext = os.path.splitext(filename)[1].lower()
    if ext in IMAGE_EXTENSIONS:
        return "", [_vision_image(raw)] if include_images else [], None
    if ext in AUDIO_EXTENSIONS:
        return "", [], (ext, raw)
    if ext == ".pdf":
        text, images = _extract_pdf(raw, include_images)
    elif ext == ".docx":
        text, images = _extract_docx(raw), []
    elif ext == ".pptx":
        text, images = _extract_pptx(raw, include_images)
    elif ext in {".xlsx", ".xls"}:
        if ext == ".xls":
            raise ValueError("Legacy .xls is not supported locally. Save it as .xlsx and upload again.")
        from openpyxl import load_workbook
        workbook = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
        rows = []
        for sheet in workbook.worksheets:
            rows.append(f"Sheet: {sheet.title}")
            for row in sheet.iter_rows(max_row=100, max_col=24, values_only=True):
                values = [str(value) for value in row if value is not None]
                if values:
                    rows.append(" | ".join(values))
        text, images = "\n".join(rows), []
    elif ext in {".csv", ".tsv"}:
        delimiter = "\t" if ext == ".tsv" else ","
        rows = list(csv.reader(io.StringIO(raw.decode("utf-8-sig", errors="replace")), delimiter=delimiter))[:100]
        text, images = "\n".join(" | ".join(row) for row in rows), []
    elif ext in {".txt", ".md", ".json", ".xml", ".py", ".js", ".css", ".sql", ".srt", ".vtt", ".html", ".rtf"}:
        text = raw.decode("utf-8-sig", errors="replace")
        if ext == ".html":
            text = re.sub(r"<[^>]+>", " ", text)
            text = html.unescape(text)
        elif ext == ".rtf":
            text = re.sub(r"\\'[0-9a-fA-F]{2}|\\[a-zA-Z]+-?\d* ?|[{}]", "", text)
        images = []
    else:
        raise ValueError("This file type is not supported by the local assistant.")
    text = text[:MAX_TEXT_CHARS]
    if not text.strip() and not images:
        raise ValueError(f"No readable text could be extracted from {filename}.")
    return text, images, None


@lru_cache(maxsize=1)
def _whisper_model(model_name):
    from faster_whisper import WhisperModel
    return WhisperModel(model_name, device="cpu", compute_type="int8")


def transcribe_audio(filename, raw, model_name="base"):
    """Transcribe uploaded audio locally; model weights download on first use."""
    model = _whisper_model(model_name)
    suffix = os.path.splitext(filename)[1].lower() or ".wav"
    temporary_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as temporary_file:
            temporary_file.write(raw)
            temporary_path = temporary_file.name
        segments, _ = model.transcribe(temporary_path, beam_size=3, vad_filter=True)
        return " ".join(segment.text.strip() for segment in segments if segment.text.strip())
    finally:
        if temporary_path and os.path.exists(temporary_path):
            os.remove(temporary_path)
