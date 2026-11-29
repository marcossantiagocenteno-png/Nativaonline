"""Convierte un pack ascii-sprite-v1 en un módulo JS que guarda los glifos TAL CUAL.

   A diferencia de pack2hoja.py (que guarda la imagen y deja que el motor vuelva a elegir glifos por brillo), acá los
   glifos y los colores del artista se conservan: el motor los dibuja celda a celda, 1 celda del pack = 1 celda del mundo.
   Uso:  python3 pack2glifos.py entrada.json nombre salida.js
"""
import json, sys
ENTRADA, NOMBRE, SALIDA = sys.argv[1], sys.argv[2], sys.argv[3]
d = json.load(open(ENTRADA))
R, C = d['grid']['rows'], d['grid']['cols']
anc = d.get('anchor', {'col': C // 2, 'row': R - 2})
anims = {}
for k, v in d['animations'].items():
    anims[k] = {'fps': v.get('fps', 8), 'n': len(v['frames']),
                'chars': [f['chars'] for f in v['frames']], 'color': [f['color'] for f in v['frames']]}
obj = {'nombre': NOMBRE, 'cols': C, 'rows': R, 'ancla': [anc['col'], anc['row']], 'paleta': d['palette'], 'anims': anims}
with open(SALIDA, 'w') as f:
    f.write('/* Nativa Online — pack de glifos "%s". Generado por taller/pack2glifos.py; NO editar a mano.\n'
            '   Son los glifos y colores del artista, tal cual: los dibuja src/juego/arquero.js sin reconvertirlos. */\n' % NOMBRE)
    f.write('NV.PACKS=NV.PACKS||{};\nNV.PACKS[%s]=%s;\n' % (json.dumps(NOMBRE), json.dumps(obj, separators=(',', ':'), ensure_ascii=False)))
print(NOMBRE, C, 'x', R, 'cuadros:', sum(a['n'] for a in anims.values()))
