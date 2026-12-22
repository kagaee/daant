# Outlines of the headline, cut from Anybody at its widest and heaviest, for extrusion in 3D.
import json, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
f = TTFont('src/fonts/anybody.woff2')
print([(a.axisTag, a.minValue, a.maxValue) for a in f['fvar'].axes])
f = instantiateVariableFont(f, {'wght': 850, 'wdth': 118})
gs, cmap, hmtx, upm = f.getGlyphSet(), f.getBestCmap(), f['hmtx'], f['head'].unitsPerEm
out = {}
for ch in 'Openwid':
    pen = DecomposingRecordingPen(gs); gs[cmap[ord(ch)]].draw(pen)
    d = []
    for op, args in pen.value:
        if op == 'qCurveTo':
            off, end = args[:-1], args[-1]
            for i, c in enumerate(off):
                on = end if i == len(off) - 1 else ((c[0] + off[i + 1][0]) / 2, (c[1] + off[i + 1][1]) / 2)
                d.append(['q', c, on])
        else: d.append([op[0], *args])
    out[ch] = {'w': hmtx[cmap[ord(ch)]][0] / upm, 'd': [[o, *[round(v / upm, 4) for p in a for v in p]] for o, *a in d]}
out[' '] = {'w': hmtx[cmap[32]][0] / upm, 'd': []}
json.dump(out, open('src/stage/letters.json', 'w'), separators=(',', ':'))
print(sum(out[c]['w'] for c in 'Open wide'), {o[0] for c in out.values() for o in c['d']})
