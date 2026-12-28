"""Nagłówki PDF-u: na której stronie stoi każdy z nich.

Użycie: py headings.py <plik.pdf>   (woła go build-pdf.ts)

Chrome zapisuje nagłówki jako zakładki. Gdy nagłówek przeskoczy na następną stronę, jego tytuł
w zakładce bywa podwojony („7. Testy7. Testy”). Skrypt to naprawia, zapisuje PDF i wypisuje
JSON: listę par [tytuł, numer strony].
"""
import json
import os
import sys

import pymupdf


def undouble(title: str) -> str:
    """„7. Testy7. Testy” → „7. Testy”. Inne tytuły zostają bez zmian."""
    half = len(title) // 2
    return title[:half].strip() if title and title[:half] == title[half:] else title


path = sys.argv[1]
doc = pymupdf.open(path)
toc = []
for level, title, page, dest in doc.get_toc(simple=False):
    # Cel zakładki: strona (tu liczona od zera) i punkt na niej, żeby kliknięcie trafiało w nagłówek.
    target = {"kind": pymupdf.LINK_GOTO, "page": page - 1, "to": dest.get("to", pymupdf.Point(0, 0))}
    toc.append([level, undouble(title), page, target])
doc.set_toc(toc)

# Otwartego pliku nie da się nadpisać, więc nowy powstaje obok i zastępuje stary.
doc.save(path + ".tmp", garbage=3, deflate=True)
doc.close()
os.replace(path + ".tmp", path)

print(json.dumps([[title, page] for _, title, page, _ in toc]))
