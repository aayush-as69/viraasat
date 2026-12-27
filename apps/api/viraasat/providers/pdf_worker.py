"""Child process for reading a PDF's text layer. Run with ``python -I`` and resource limits.

Prints JSON: {"pages": n, "text": "...", "page_texts": [...], "active_content": [...]}
or {"error": "...", "reason": "..."}.

Active content (JavaScript, launch and submit actions, embedded files, XFA
forms, rich media) is looked for in the parsed object tree, which also covers
objects inside compressed object streams that a byte scan cannot see. Nothing
is ever executed: pypdf only reads.
"""

import json
import sys

ACTIVE_KEYS = {"/JavaScript", "/JS", "/Launch", "/EmbeddedFiles", "/EmbeddedFile", "/XFA", "/RichMedia", "/SubmitForm", "/ImportData", "/GoToE"}
MAX_OBJECTS = 20000


def find_active(reader):
    from pypdf.generic import IndirectObject

    found, seen, stack, visited = set(), set(), [reader.trailer], 0
    while stack and visited < MAX_OBJECTS:
        obj = stack.pop()
        visited += 1
        if isinstance(obj, IndirectObject):
            key = (obj.idnum, obj.generation)
            if key in seen:
                continue
            seen.add(key)
            try:
                obj = obj.get_object()
            except Exception:  # noqa: BLE001
                continue
        if isinstance(obj, dict):
            for k, v in obj.items():
                if k in ACTIVE_KEYS:
                    found.add(k)
                if k == "/S" and v in ("/JavaScript", "/Launch", "/SubmitForm", "/ImportData", "/GoToE"):
                    found.add(str(v))
                if k not in ("/Parent", "/P"):
                    stack.append(v)
        elif isinstance(obj, list):
            stack.extend(obj)
    if stack:
        found.add("scan_incomplete")
    return sorted(found)


def main():
    path, max_pages = sys.argv[1], int(sys.argv[2])
    try:
        from pypdf import PdfReader

        reader = PdfReader(path)
        if reader.is_encrypted:
            print(json.dumps({"error": "the PDF is password protected", "reason": "encrypted"}))
            return
        n = len(reader.pages)
        if n > max_pages:
            print(json.dumps({"error": f"the PDF has more than {max_pages} pages", "reason": "too_many_pages"}))
            return
        active = find_active(reader)
        texts = [(p.extract_text() or "") for p in reader.pages]
        print(json.dumps({"pages": n, "text": "\n\f".join(texts), "page_texts": texts, "active_content": active}, ensure_ascii=False))
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"error": f"could not read the PDF ({type(exc).__name__})", "reason": "unreadable"}))


if __name__ == "__main__":
    main()
