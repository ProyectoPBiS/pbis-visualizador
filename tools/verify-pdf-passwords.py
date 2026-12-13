"""Run with PBIS_VERIFY_PDF=1 from pdf-password.mjs. Test-only secret is read via stdin."""
import sys
import pymupdf
import re
from pathlib import Path
if len(sys.argv)!=2 or sys.stdin.isatty():
    raise SystemExit("Use PBIS_VERIFY_PDF=1 with node tests/e2e/pdf-password.mjs")
name=Path(sys.argv[1])
secret=sys.stdin.read()
assert len(secret)==29
assert secret.encode() not in name.read_bytes()
with pymupdf.open(name) as pdf:
    kind, ref=pdf.xref_get_key(-1, "Encrypt")
    dictionary=pdf.xref_object(int(ref.split()[0])) if kind=="xref" else ref
    for value in ("/R 6","/V 5","/Length 256","/CFM /AESV3"):
        assert value in dictionary
    assert pdf.needs_pass and not pdf.authenticate("12345678Z")
    assert not pdf.authenticate("incorrecta") and pdf.authenticate(secret)
    assert pdf.page_count>0
    assert secret not in str(pdf.metadata)
    for page in pdf:
        assert secret not in page.get_text()
        assert "Equipo orientador" in page.get_text() or "1*3**6*8Z" in page.get_text()
print("PDF verificable, marca y clave independiente")
