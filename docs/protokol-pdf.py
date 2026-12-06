#!/usr/bin/env python3
"""docs/protokol.md -> docs/protokol.pdf přes headless Chrome. Umí jen podmnožinu Markdownu, kterou protokol používá."""
import html, pathlib, re, subprocess, sys

DOCS = pathlib.Path(__file__).resolve().parent
CSS = """
@page { size: A4; margin: 12mm 14mm; }
body { font: 9.2pt/1.32 'IBM Plex Sans', 'DejaVu Sans', sans-serif; color: #16150F; }
h1 { font-size: 14pt; margin: 0 0 2pt; }
h2 { font-size: 10.5pt; margin: 7pt 0 2pt; border-bottom: 1px solid #D8D3C4; }
p { margin: 2pt 0; }
ul { margin: 2pt 0; padding-left: 14pt; } li { margin: 0.5pt 0; }
table { border-collapse: collapse; width: 100%; margin: 3pt 0; font-size: 8.6pt; }
td, th { border-bottom: 1px solid #D8D3C4; padding: 1.5pt 4pt; text-align: left; vertical-align: top; }
code { font: 8.4pt 'IBM Plex Mono', 'DejaVu Sans Mono', monospace; }
.meta { color: #6B675C; }
"""


def font_faces():
    # Plex z FE (@fontsource), aby protokol vypadal jako portál; bez node_modules zůstane DejaVu.
    css = []
    for family, slug in (("IBM Plex Sans", "ibm-plex-sans"), ("IBM Plex Mono", "ibm-plex-mono")):
        files = DOCS.parent / "node_modules" / "@fontsource" / slug / "files"
        for weight in (400, 600):
            for subset in ("latin", "latin-ext"):
                f = files / f"{slug}-{subset}-{weight}-normal.woff2"
                if f.exists():
                    css.append(f"@font-face {{ font-family: '{family}'; font-weight: {weight}; src: url('{f.as_uri()}'); }}")
    return "\n".join(css)


def inline(text):
    text = html.escape(text, quote=False)
    text = re.sub(r"`([^`]+)`", r"<code>\1</code>", text)
    return re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", text)


def convert(md):
    out, para, depth = [], [], 0
    lines = md.splitlines()

    def flush():
        if para:
            out.append(f"<p>{inline(' '.join(para))}</p>")
            para.clear()

    def close_lists(to):
        nonlocal depth
        while depth > to:
            out.append("</li></ul>")
            depth -= 1

    i = 0
    while i < len(lines):
        line = lines[i]
        item = re.match(r"( *)- (.*)", line)
        if line.startswith("|"):
            flush(); close_lists(0)
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                if not re.match(r"\|[-| ]+\|$", lines[i]):
                    rows.append([c.strip() for c in lines[i].strip("|").split("|")])
                i += 1
            head, *body = rows
            out.append("<table><tr>" + "".join(f"<th>{inline(c)}</th>" for c in head) + "</tr>")
            out += ["<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in body]
            out.append("</table>")
            continue
        if item:
            flush()
            level = len(item.group(1)) // 2 + 1
            if level > depth:
                out.append("<ul><li>"); depth += 1
            else:
                close_lists(level); out.append("</li><li>")
            out.append(inline(item.group(2)))
        elif line.startswith("#"):
            flush(); close_lists(0)
            n = len(line) - len(line.lstrip("#"))
            out.append(f"<h{n}>{inline(line[n:].strip())}</h{n}>")
        elif not line.strip():
            flush(); close_lists(0)
        elif depth:
            out.append(" " + inline(line.strip()))
        else:
            para.append(line.strip())
        i += 1
    flush(); close_lists(0)
    body = "\n".join(out)
    # druhý odstavec pod nadpisem je řádek s metadaty
    body = body.replace("</h1>\n<p>", '</h1>\n<p class="meta">', 1)
    return f'<!DOCTYPE html><html lang="cs"><meta charset="utf-8"><style>{font_faces()}{CSS}</style><body>{body}</body></html>'


def main():
    src = DOCS / "protokol.md"
    html_path = DOCS.parent / "node_modules" / ".cache" / "protokol.html"
    html_path.parent.mkdir(parents=True, exist_ok=True)
    html_path.write_text(convert(src.read_text(encoding="utf-8")), encoding="utf-8")
    pdf = DOCS / "protokol.pdf"
    chrome = sys.argv[1] if len(sys.argv) > 1 else "google-chrome"
    subprocess.run([chrome, "--headless=new", "--no-pdf-header-footer", f"--print-to-pdf={pdf}",
                    html_path.as_uri()], check=True, capture_output=True)
    print(pdf)


if __name__ == "__main__":
    main()
