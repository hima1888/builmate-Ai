"""Validate uploads and pull text out of PDF, DOCX and plain-text files."""

import io
import re
from dataclasses import dataclass
from pathlib import PurePath

DOCUMENT_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".txt": "text/plain",
    ".md": "text/markdown",
    ".csv": "text/csv",
    ".json": "application/json",
}
# Source files are read as text, so students can attach code to debug.
CODE_EXTENSIONS = {
    ".py", ".java", ".c", ".h", ".cpp", ".hpp", ".cc", ".cs", ".js", ".jsx", ".ts", ".tsx",
    ".html", ".css", ".sql", ".go", ".rs", ".kt", ".php", ".rb", ".sh", ".xml", ".yaml", ".yml",
}  # fmt: skip
IMAGE_TYPES = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
}
MAX_EXTRACTED_CHARS = 200_000


class FileRejectedError(Exception):
    """A user-safe reason the upload was refused."""


@dataclass
class ProcessedFile:
    filename: str
    kind: str  # "document" | "image"
    content_type: str
    text: str | None
    page_count: int | None
    warning: str | None = None


def safe_filename(name: str) -> str:
    base = PurePath(name.replace("\\", "/")).name.strip() or "file"
    base = re.sub(r"[^A-Za-z0-9._ -]", "_", base)
    return base[-120:]


def _matches_signature(ext: str, data: bytes) -> bool:
    if ext == ".pdf":
        return data.startswith(b"%PDF")
    if ext == ".docx":
        return data.startswith(b"PK\x03\x04")
    if ext == ".png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if ext in (".jpg", ".jpeg"):
        return data.startswith(b"\xff\xd8\xff")
    if ext == ".gif":
        return data[:6] in (b"GIF87a", b"GIF89a")
    if ext == ".webp":
        return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return True


def _decode_text(data: bytes) -> str:
    if b"\x00" in data[:4096]:
        raise FileRejectedError("This file looks binary, not text.")
    for enc in ("utf-8-sig", "utf-16", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    raise FileRejectedError("Could not read this text file.")


def _pdf_text(data: bytes) -> tuple[str, int]:
    from pypdf import PdfReader
    from pypdf.errors import PdfReadError

    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise FileRejectedError("This PDF is password-protected. Remove the password first.")
        pages = []
        for i, page in enumerate(reader.pages, start=1):
            text = (page.extract_text() or "").strip()
            if text:
                pages.append(f"[Page {i}]\n{text}")
        return "\n\n".join(pages), len(reader.pages)
    except FileRejectedError:
        raise
    except (PdfReadError, ValueError, KeyError, OSError) as e:
        raise FileRejectedError("This PDF could not be read. It may be damaged.") from e


def _docx_text(data: bytes) -> str:
    import docx
    from docx.opc.exceptions import PackageNotFoundError

    try:
        document = docx.Document(io.BytesIO(data))
    except (PackageNotFoundError, KeyError, ValueError, OSError) as e:
        raise FileRejectedError(
            "This Word file could not be read. Save it as .docx and retry."
        ) from e
    parts = [p.text for p in document.paragraphs if p.text.strip()]
    for table in document.tables:
        for row in table.rows:
            parts.append(" | ".join(cell.text.strip() for cell in row.cells))
    return "\n".join(parts)


def process_upload(filename: str, data: bytes, max_bytes: int) -> ProcessedFile:
    """Validate the file and extract its text. Runs in a worker thread (CPU-bound)."""
    name = safe_filename(filename)
    ext = PurePath(name).suffix.lower()
    if not data:
        raise FileRejectedError("The file is empty.")
    if len(data) > max_bytes:
        raise FileRejectedError(f"Files can be at most {max_bytes // (1024 * 1024)} MB.")
    if ext == ".doc":
        raise FileRejectedError("Old .doc files aren't supported. Save it as .docx and retry.")

    if ext in IMAGE_TYPES:
        if not _matches_signature(ext, data):
            raise FileRejectedError("The file content doesn't match its image type.")
        return ProcessedFile(name, "image", IMAGE_TYPES[ext], None, None)

    if ext not in DOCUMENT_TYPES and ext not in CODE_EXTENSIONS:
        raise FileRejectedError(
            "Unsupported file type. Upload PDF, DOCX, TXT, Markdown, code files or images "
            "(PNG, JPG, GIF, WEBP)."
        )
    if not _matches_signature(ext, data):
        raise FileRejectedError("The file content doesn't match its extension.")

    pages: int | None = None
    if ext == ".pdf":
        text, pages = _pdf_text(data)
    elif ext == ".docx":
        text = _docx_text(data)
    else:
        text = _decode_text(data)

    warning = None
    text = text.strip()
    if not text:
        warning = (
            "No text could be extracted (it may be a scanned PDF). BuildMate can't read its "
            "contents."
        )
    elif len(text) > MAX_EXTRACTED_CHARS:
        text = text[:MAX_EXTRACTED_CHARS]
        warning = "This file is very long; only the first part will be used."
    content_type = DOCUMENT_TYPES.get(ext, "text/plain")
    return ProcessedFile(name, "document", content_type, text, pages, warning)
