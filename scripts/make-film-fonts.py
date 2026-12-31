"""Turns the typefaces of Bob into plain .ttf files for the titles of films: ffmpeg draws letters with libass, which reads neither
.woff2 nor the weights of a variable font. Each gets a name of its own, so that no font of the PC takes its place, and a height
that is exactly its size, so that a line stands where src/main/craft/film/titles.js puts it.
    pip install fonttools brotli && python scripts/make-film-fonts.py"""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ASSETS = Path(__file__).resolve().parent.parent / 'assets'
FONTS = [  # file, weight or None, the name it gets
    ('design/instrument-serif', None, 'Bob Serif'), ('design/anton', None, 'Bob Loud'), ('caveat', {'wght': 700}, 'Bob Hand'),
    ('onest', {'wght': 700}, 'Bob Clean'), ('onest', {'wght': 500}, 'Bob Text'),
]
(ASSETS / 'film').mkdir(exist_ok=True)
for file, axes, name in FONTS:
    font = TTFont(ASSETS / f'{file}.woff2')
    if axes and 'fvar' in font:
        font = instancer.instantiateVariableFont(font, axes)
    font.flavor = None
    upm = font['head'].unitsPerEm
    up, down = round(upm * 0.8), upm - round(upm * 0.8)
    os2, hhea = font['OS/2'], font['hhea']
    os2.usWinAscent, os2.usWinDescent, os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap = up, down, up, -down, 0
    hhea.ascent, hhea.descent, hhea.lineGap = up, -down, 0
    os2.usWeightClass, os2.fsSelection, font['head'].macStyle = 400, 0x40, 0
    for n in list(font['name'].names):
        if n.nameID in (16, 17, 21, 22, 25):
            font['name'].removeNames(nameID=n.nameID)
    for i, text in ((1, name), (2, 'Regular'), (3, name), (4, name), (6, name.replace(' ', ''))):
        font['name'].setName(text, i, 3, 1, 0x409)
        font['name'].setName(text, i, 1, 0, 0)
    for table in ('GSUB', 'GDEF', 'STAT', 'MVAR', 'HVAR', 'DSIG', 'avar'):
        if table in font and table != 'GSUB':
            del font[table]
    to = ASSETS / 'film' / f"{name.lower().replace(' ', '-')}.ttf"
    font.save(to)
    print(to.name, to.stat().st_size, upm, 'kern' in font, 'GPOS' in font, len(font.getBestCmap()))
