from pathlib import Path
import json
import textwrap
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

root = Path(__file__).resolve().parents[2]
data = json.loads((root / 'quick-question-demo/dist/sets/6d5b2026-0002-4000-8000-000000000020.json').read_text())
out = root / 'output/pdf/YOKDIL-2026-2-Sosyal-1-20-Tahmini.pdf'
out.parent.mkdir(parents=True, exist_ok=True)
pdfmetrics.registerFont(TTFont('Arial', '/System/Library/Fonts/Supplemental/Arial.ttf'))
c = canvas.Canvas(str(out), pagesize=A4)
c.setTitle('2026 YÖKDİL/2 İngilizce Sosyal Bilimler – 1–20')
w, h = A4
def header():
    c.setFont('Arial', 13)
    c.drawString(48, h-42, '2026 YÖKDİL/2 İngilizce Sosyal Bilimler')
    c.setFont('Arial', 9)
    c.drawString(48, h-58, '1–20. sorular | Fotoğraflardan metne aktarıldı')
    return h-88
def lines(s, x, y, size=11):
    c.setFont('Arial', size)
    words, line = s.split(), ''
    for word in words:
        trial = (line+' '+word).strip()
        if line and pdfmetrics.stringWidth(trial, 'Arial', size) > w-x-48:
            c.drawString(x, y, line)
            y -= 15
            line = word
        else:
            line = trial
    if line:
        c.drawString(x, y, line)
        y -= 15
    return y
for start in range(0, 20, 4):
    y = header()
    for q in data['questions'][start:start+4]:
        stem = q['stem'].split('\n\n')[-1]
        y = lines(q['number']+'. '+stem, 48, y)
        for opt in q['options']:
            y = lines(opt['id']+') '+opt['text'], 62, y, 10)
        y -= 16
    c.showPage()
y = header()
for note in ['6, 13 ve 20: ÖSYM yayımlanan anahtarı.', 'Diğer sorular: tahmini cevaplar; resmî olarak doğrulanmadı.']:
    y = lines(note, 48, y)
y -= 15
y = lines('Cevap Anahtarı', 48, y, 13)
for start in range(0, 20, 5):
    y = lines('    '.join(q['number']+' '+q['answer'] for q in data['questions'][start:start+5]), 48, y)
c.showPage()
c.save()
print(out)
