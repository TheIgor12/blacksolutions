"""Gera guias BlackFlow determinísticos. Execute de qualquer diretório."""
import argparse
import json
import re
from datetime import date
from html import escape
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image, KeepTogether, PageBreak

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[1]
GUIAS = {
    'tronco': ('Guia geral', ''),
    'podologia': ('Podologia', '_Podologia'),
    'estetica': ('Estética', '_Estetica'),
    'beleza': ('Clínica Integrada', '_Salao_de_Beleza'),
    'barbearia': ('Barbearia', '_Barbearia'),
    'odontologia': ('Odontologia', '_Odontologia'),
    'biomedicina': ('Biomedicina', '_Biomedicina'),
}
MESES = ('janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro').split()
NOTA = ('O acesso depende do segmento, do plano e das permissões da equipe. '
        'A emissão fiscal, a assinatura profissional e operações financeiras integradas exigem habilitação e configuração próprias. '
        'O BlackPay é uma simulação e não movimenta dinheiro real.')

def estilo(nome, size, leading, color, bold=False, **kw):
    return ParagraphStyle(nome, fontName='Helvetica-Bold' if bold else 'Helvetica',
                          fontSize=size, leading=leading, textColor=colors.HexColor(color), **kw)

def gerar(chave, out, versao, data):
    nome, sufixo = GUIAS[chave]
    dest = out / f'Manual_BlackFlow{sufixo}.pdf'
    par = estilo('texto', 11, 16, '#253148', spaceAfter=8)
    h2 = estilo('secao', 18, 22, '#29216A', True, spaceBefore=15, spaceAfter=8, keepWithNext=True)
    cap = estilo('legenda', 9, 13, '#475569', spaceAfter=11)
    marca = estilo('marca', 12, 16, '#5A4CFB', True)
    titulo = estilo('titulo', 34, 39, '#0A0820', True)
    def p(txt, st=par):
        return Paragraph(escape(txt), st)
    story = [Spacer(1, 82), p('BLACKFLOW  /  MANUAIS', marca), Spacer(1, 13),
             p(nome, titulo), Spacer(1, 14), p(f'Versão de referência {versao}  •  {data}'),
             Spacer(1, 34), p('Manual de uso', h2), p(NOTA)]
    if chave != 'tronco':
        story.append(p('Use este caderno junto com o Guia geral para as etapas comuns.'))
    story += [p('As telas deste guia usam somente dados fictícios da demonstração.', cap), PageBreak()]
    for line in (BASE / 'conteudo' / f'{chave}.txt').read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith('# '):
            story.append(p(line[2:], h2))
        elif line.startswith('@ '):
            arq, legenda = line[2:].split(' | ', 1)
            if not re.fullmatch(r'[a-z0-9_-]+\.png', arq):
                raise ValueError(f'Nome de captura inválido: {arq}')
            caminho = str(BASE / 'telas' / arq)
            w, h = ImageReader(caminho).getSize()
            k = min(470 / w, 260 / h)
            image = Image(caminho, w*k, h*k)
            image.hAlign = 'LEFT'
            story.append(KeepTogether([Spacer(1, 7), image, Spacer(1, 5), p(legenda, cap)]))
        else:
            story.append(p(line))
    def rodape(c, doc):
        w, _ = A4
        c.setStrokeColor(colors.HexColor('#E1DEFF'))
        c.line(52, 49, w-52, 49)
        c.setFillColor(colors.HexColor('#475569'))
        c.setFont('Helvetica', 8)
        c.drawString(52, 34, f'BLACKFLOW   /   {nome}   /   {versao}')
        c.drawRightString(w-52, 34, str(doc.page))
    doc = SimpleDocTemplate(str(dest), pagesize=A4, leftMargin=52, rightMargin=52,
                            topMargin=48, bottomMargin=66, title=f'BlackFlow | {nome}', author='BlackSolutions')
    doc.build(story, onFirstPage=rodape, onLaterPages=rodape,
              canvasmaker=lambda *a, **kw: Canvas(*a, **{**kw, 'invariant': 1, 'pageCompression': 1}))
    print(dest.name)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('segmento', nargs='?', default='todos', choices=['todos', *GUIAS])
    parser.add_argument('--saida', type=Path, default=ROOT / 'download')
    args = parser.parse_args()
    meta = json.loads((ROOT / 'versao.json').read_text(encoding='utf-8'))
    versao = meta['versao']
    if not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', versao):
        raise ValueError('Versão inválida no arquivo de publicação')
    d = date.fromisoformat(meta['data'])
    data = f'{d.day} de {MESES[d.month-1]} de {d.year}'
    args.saida.mkdir(parents=True, exist_ok=True)
    for chave in GUIAS if args.segmento == 'todos' else [args.segmento]:
        gerar(chave, args.saida, versao, data)

if __name__ == '__main__':
    main()
