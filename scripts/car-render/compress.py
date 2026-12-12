# Dociśnięcie arkuszy (2026-12-12): w MASK/SPEC kolor zawsze biały, w SHADE czarny — liczy się tylko alfa, więc
# RGB ustawiamy na stałe (lepsza kompresja), alfa stratnie. `python3 compress.py <pliki.webp>`.
import sys
from PIL import Image
for f in sys.argv[1:]:
    im = Image.open(f).convert('RGBA')
    kind = f.rsplit('-', 1)[-1].split('.')[0]
    if kind in ('mask', 'spec', 'shade'):
        a = im.getchannel('A')
        col = (0, 0, 0) if kind == 'shade' else (255, 255, 255)
        im = Image.merge('RGBA', (*[Image.new('L', im.size, v) for v in col], a))
        im.save(f, 'WEBP', quality=80, alpha_quality=60, method=6)
    else:
        im.save(f, 'WEBP', quality=82, alpha_quality=80, method=6)
