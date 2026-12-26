"""Child process for reading a PDF's text layer. Run with ``python -I`` and resource limits.

Prints JSON: {"pages": n, "text": "...", "page_texts": [...]} or {"error": "..."}.
"""

import json
import sys


def main():
    path, max_pages = sys.argv[1], int(sys.argv[2])
    try:
        from pypdf import PdfReader

        reader = PdfReader(path)
        if reader.is_encrypted:
            print(json.dumps({"error": "the PDF is password protected"}))
            return
        n = len(reader.pages)
        if n > max_pages:
            print(json.dumps({"error": f"the PDF has more than {max_pages} pages"}))
            return
        texts = [(p.extract_text() or "") for p in reader.pages]
        print(json.dumps({"pages": n, "text": "\n\f".join(texts), "page_texts": texts}, ensure_ascii=False))
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"error": f"could not read the PDF ({type(exc).__name__})"}))


if __name__ == "__main__":
    main()
