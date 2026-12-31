"""赛报标题字体：思源宋体 Black，只留页面用得到的字（SIL OFL）。
用法: fonts.py <NotoSerifSC[wght].ttf> <线上的 data.json>
要 fonttools 和 brotli。名单、英雄或海克斯变了就重跑；漏掉的字会落回系统字体，不会缺字。
为什么要自带：Songti SC 只有苹果设备有，安卓和 Windows 会变成黑体。苹果设备仍优先用 Songti SC。"""
import json, re, sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
root = Path(__file__).parent.parent
serif, data = sys.argv[1:]
code = (root / 'finale.js').read_text() + (root / 'index.html').read_text()
names = json.loads((root / 'names.json').read_text())
base = ''.join(map(chr, range(32, 127))) + '，。、；：？！「」『』（）《》…—·’“”　＋→↓↑×'
kana = ''.join(map(chr, range(0x3041, 0x30ff)))
text = code + ''.join(p['id'] for p in json.loads(Path(data).read_text())['list']) \
    + ''.join(h['title'] for h in names['heroes']) + ''.join(a[0] for a in names['augments'].values())
def cut(font, chars, out):
    s = subset.Subsetter(subset.Options(layout_features=['kern', 'lnum', 'vert', 'vrt2'], notdef_outline=True))
    s.populate(text=chars); s.subset(font); font.flavor = 'woff2'; font.save(root / 'year' / out)
    print(out, len(font.getGlyphOrder()), '字形', (root / 'year' / out).stat().st_size // 1024, 'KB')
f = TTFont(serif)
s = subset.Subsetter(); s.populate(text=text + base + kana); s.subset(f)
cut(instancer.instantiateVariableFont(f, {'wght': 900}), text + base + kana, 'song.woff2')
