"""Read text out of PDF / DOCX / TXT files and split it into chunks."""
import os
import re
from io import BytesIO

import docx2txt
import pypdf
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

from src import config


class DocumentError(ValueError):
    """Raised when a file cannot be read. The message is safe to show to users."""


def _extension(name):
    return os.path.splitext(name or "")[1].lower().lstrip(".")


def extract_text_from_bytes(file_bytes, filename):
    """Extract text from raw file bytes. `filename` is only used for its extension."""
    ext = _extension(filename)
    if ext not in config.ALLOWED_EXTENSIONS:
        raise DocumentError(f"Unsupported file type '.{ext}'. Use PDF, DOCX or TXT.")
    if not file_bytes:
        raise DocumentError(f"'{filename}' is empty.")
    if len(file_bytes) > config.MAX_UPLOAD_BYTES:
        raise DocumentError(f"'{filename}' is larger than {config.MAX_UPLOAD_MB} MB.")

    try:
        if ext == "pdf":
            text = _extract_pdf(BytesIO(file_bytes))
        elif ext == "docx":
            # docx2txt accepts file-like objects, so no temp file is needed
            # (the old temp-file approach raised PermissionError on Windows).
            text = docx2txt.process(BytesIO(file_bytes))
        else:
            text = _decode_text(file_bytes)
    except DocumentError:
        raise
    except Exception as exc:  # corrupt / password-protected files, etc.
        raise DocumentError(f"Could not read '{filename}'. Is the file damaged or password-protected?") from exc

    return clean_text(text)


def extract_text(file_path):
    """Extract text from a file path or a file-like upload (e.g. Streamlit's UploadedFile)."""
    name = getattr(file_path, "name", file_path)
    if hasattr(file_path, "read"):
        data = file_path.read()
        if hasattr(file_path, "seek"):
            file_path.seek(0)
    else:
        with open(file_path, "rb") as f:
            data = f.read()
    return extract_text_from_bytes(data, name)


def _extract_pdf(stream):
    reader = pypdf.PdfReader(stream)
    if reader.is_encrypted:
        try:
            reader.decrypt("")
        except Exception as exc:
            raise DocumentError("This PDF is password-protected.") from exc
    return "\n".join((page.extract_text() or "") for page in reader.pages)


def _decode_text(data):
    for encoding in ("utf-8-sig", "utf-16", "cp1252"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="ignore")


def clean_text(text):
    """Normalise whitespace and common PDF artefacts without losing line structure."""
    text = (text or "").replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace(" ", " ").replace("​", "")
    text = re.sub(r"[ \t\f\v]+", " ", text)
    text = re.sub(r" *\n *", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def chunk_text(text, metadata=None):
    """Split raw text into LangChain Documents for embedding."""
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=config.CHUNK_SIZE,
        chunk_overlap=config.CHUNK_OVERLAP,
    )
    docs = [Document(page_content=text, metadata=metadata or {})]
    return [d for d in splitter.split_documents(docs) if d.page_content.strip()]
