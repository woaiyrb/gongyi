"""Local-only text extraction. Input/output use JSON on stdio; source files are not retained."""
import base64
import io
import json
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

MAX_FILE = 8 * 1024 * 1024
MAX_TEXT = 48000
MAX_PAGES = 40
ROOT = Path(__file__).resolve().parent.parent


def ocr(image):
    command = ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", str(ROOT / "server" / "ocr-document.ps1"), "-ImagePath", str(image)]
    result = subprocess.run(command, capture_output=True, timeout=40, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if result.returncode:
        raise ValueError("本机文字识别不可用，请确认 Windows 已安装中文 OCR 语言包，或使用文字版文档。")
    text = result.stdout.decode("utf-8-sig").strip()
    # Windows inserts word spaces between Chinese glyphs; retain spaces in Latin text.
    return re.sub(r"(?<=[\u4e00-\u9fff，。；：！？]) +(?=[\u4e00-\u9fff，。；：！？])", "", text)


def extract(request):
    name = Path(str(request.get("name", ""))).name
    suffix = Path(name).suffix.lower()
    if suffix not in [".txt", ".md", ".doc", ".docx", ".pdf", ".png", ".jpg", ".jpeg"]:
        raise ValueError("支持 TXT、Markdown、DOC、DOCX、PDF 和图片。")
    data = base64.b64decode(request.get("data", ""), validate=True)
    if not data or len(data) > MAX_FILE:
        raise ValueError("请选择非空、8 MB以内的文件。")
    paragraphs = []
    warnings = []

    def append(text, page=None, location=None, method="text"):
        for part in re.split(r"\n\s*\n|\n", text):
            part = part.strip()
            if part:
                if sum(len(p["text"]) for p in paragraphs) + len(part) > MAX_TEXT:
                    raise ValueError("文字超过48000字，请拆分文档后导入；本次未截断或带入。")
                paragraphs.append({"id": f"p{len(paragraphs)+1}", "text": part, "page": page, "location": location or (f"第{page}页" if page else f"第{len(paragraphs)+1}段"), "method": method})

    if suffix in [".txt", ".md"]:
        for encoding in ["utf-8-sig", "utf-16", "gb18030"]:
            try:
                text = data.decode(encoding)
                if "\x00" in text:
                    continue
                append(text)
                break
            except UnicodeError:
                continue
        else:
            raise ValueError("文字编码无法识别，请另存为 UTF-8 文本。")
    elif suffix == ".docx":
        if not data.startswith(b"PK"):
            raise ValueError("文件内容不是有效的 DOCX。")
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if sum(item.file_size for item in archive.infolist()) > 40 * 1024 * 1024:
                raise ValueError("文档解压后过大，请拆分后导入。")
            xml = ET.fromstring(archive.read("word/document.xml"))
            ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
            def paragraph_text(node):
                if node.tag == "{" + ns["w"] + "}del":
                    return ""
                if node.tag == "{" + ns["w"] + "}t":
                    return node.text or ""
                return "".join(paragraph_text(child) for child in node)
            for paragraph in xml.findall(".//w:p", ns):
                # Read body and tables in source order; deleted revisions are not imported.
                append(paragraph_text(paragraph))
        warnings.append("DOCX 保留段落和表格文字；不读取批注、删除修订或内嵌图片，段落号不代表版面页码。")
    else:
        temp_root = ROOT / "output" / "document-temp"
        temp_root.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=temp_root) as folder:
            work = Path(folder)
            source = work / ("source" + suffix)
            source.write_bytes(data)
            if suffix == ".doc":
                if not data.startswith(bytes.fromhex("D0CF11E0A1B11AE1")):
                    raise ValueError("文件内容不是有效的旧版 DOC，请用 Word 另存为 DOCX 后导入。")
                try:
                    result = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", str(ROOT / "server" / "read-legacy-doc.ps1"), "-DocumentPath", str(source)], capture_output=True, timeout=60, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
                except (FileNotFoundError, subprocess.TimeoutExpired):
                    raise ValueError("旧版DOC读取未完成；需要本机安装Microsoft Word，或另存为DOCX后导入。")
                if result.returncode:
                    if b"DOC_TOO_MANY_PAGES" in result.stderr:
                        raise ValueError("一次支持40页以内的DOC，请拆分后导入。")
                    raise ValueError("旧版DOC无法读取；请确认本机已安装Microsoft Word、文件未加密，或另存为DOCX后导入。")
                append(result.stdout.decode("utf-8-sig"))
                warnings.append("旧版DOC由本机Word只读提取正文；不读取批注或内嵌图片，段落号不代表版面页码，请核对修订内容。")
            elif suffix == ".pdf":
                if not data.startswith(b"%PDF-"):
                    raise ValueError("文件内容不是有效的 PDF。")
                try:
                    from pypdf import PdfReader
                except ImportError:
                    raise ValueError("PDF解析依赖未安装，请运行 python -m pip install -r server/requirements-documents.txt。")
                reader = PdfReader(io.BytesIO(data))
                if reader.is_encrypted:
                    raise ValueError("文件已加密，请用有权限的方式解密后导入。")
                if len(reader.pages) > MAX_PAGES:
                    raise ValueError("一次支持40页以内的PDF，请拆分后导入。")
                for number, page in enumerate(reader.pages, 1):
                    text = page.extract_text() or ""
                    method = "text"
                    if len(text.strip()) < 5:
                        prefix = work / f"page-{number}"
                        try:
                            result = subprocess.run(["pdftoppm", "-f", str(number), "-l", str(number), "-scale-to", "2200", "-singlefile", "-png", str(source), str(prefix)], capture_output=True, timeout=40, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
                        except FileNotFoundError:
                            raise ValueError("此PDF需要OCR，请安装Poppler并加入PATH，或导入逐页图片。")
                        if result.returncode:
                            raise ValueError(f"第{number}页无法渲染，未静默跳过。")
                        text = ocr(prefix.with_suffix(".png"))
                        method = "ocr"
                    append(text, number, method=method)
            else:
                append(ocr(source), 1, method="ocr")
    if not paragraphs:
        raise ValueError("没有识别到文字。DOCX中的图片请另存图片后导入；不要直接生成空清单。")
    if any(p["method"] == "ocr" for p in paragraphs):
        warnings.append("部分文字来自OCR，请核对识别错误；OCR页码保留，尚未确认人物事实。")
    return {"name": name, "paragraphs": paragraphs, "warnings": warnings, "characters": sum(len(p["text"]) for p in paragraphs)}


try:
    result = extract(json.loads(sys.stdin.buffer.read().decode("utf-8")))
    sys.stdout.buffer.write(json.dumps(result, ensure_ascii=False).encode("utf-8"))
except Exception as error:
    known = isinstance(error, (ValueError, zipfile.BadZipFile, ET.ParseError))
    message = str(error) if known else "文档无法解析，请检查文件是否损坏或转换为文字版后重试。"
    sys.stdout.buffer.write(json.dumps({"error": message}, ensure_ascii=False).encode("utf-8"))
    sys.exit(1)
