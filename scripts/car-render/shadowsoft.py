# Delikatniejszy cień pod autem (2026-12-13, user: „w jasnym trybie cień pod samochodem o wiele bardziej delikatny”):
# cień jest wpieczony w REST — półprzezroczyste piksele POZA obrysem auta (auto nieprzezroczyste, obrys poszerzony
# o kilka px, żeby nie ruszać wygładzonych krawędzi) dostają alfę × K. Uruchamiać po shadowfade.py.
# `python3 shadowsoft.py [K=0.4] ../../assets/car/*-rest.webp`
import sys
import numpy as np
from PIL import Image, ImageFilter

args = sys.argv[1:]
K = float(args.pop(0)) if args and not args[0].endswith('.webp') else 0.4
for f in args:
    im = Image.open(f).convert('RGBA')
    a = np.array(im)
    solid = Image.fromarray(((a[:, :, 3] >= 250) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
    shadow = (np.array(solid) == 0) & (a[:, :, 3] < 250)
    a[:, :, 3] = np.where(shadow, (a[:, :, 3] * K).astype(np.uint8), a[:, :, 3])
    Image.fromarray(a).save(f, 'WEBP', quality=82, alpha_quality=80, method=6)
