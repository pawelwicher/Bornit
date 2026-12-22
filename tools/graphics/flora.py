"""Wspólne rysowanie roślin dla scen: gołe drzewa (listopad), krzaki, opadłe liście.

Rysuje w przestrzeni ekranu 640x240 (piksele przed zmniejszeniem do 320x120), kolorami-materiałami
z palette.P. Sceny podają pozycję podstawy drzewa na ekranie i jego wysokość w pikselach, więc
perspektywę liczy scena (swoją funkcją pr()).
"""
import math

from palette import P


def _branch(d, x, y, ang, length, width, depth, rnd, color, twig):
    """Gałąź jako odcinek, z którego wyrastają dwie albo trzy krótsze, coraz cieńsze gałęzie."""
    x2 = x + length * math.cos(ang)
    y2 = y - length * math.sin(ang)
    col = color if width >= 1.6 else twig
    d.line([(round(x), round(y)), (round(x2), round(y2))], fill=P[col], width=max(1, round(width)))
    if depth == 0 or length < 3:
        return
    for _ in range(rnd.choice((2, 2, 3))):
        a = ang + rnd.uniform(-0.65, 0.65)
        a = min(max(a, 0.25), math.pi - 0.25)                     # gałęzie nie rosną w dół
        _branch(d, x2, y2, a, length * rnd.uniform(0.6, 0.78), width * 0.62, depth - 1, rnd, color, twig)


def bare_tree(d, x, y, height, rnd, trunk_w=None, color="g1", twig="g2", lean=0.0, depth=4):
    """Gołe drzewo: zwężający się pień od (x, y) w górę na `height` px i korona z gałęzi.

    trunk_w: szerokość pnia u podstawy w px (domyślnie height / 14), lean: pochylenie pnia w px.
    """
    trunk_w = trunk_w or max(2.0, height / 14)
    top_y = y - height * 0.45
    top_x = x + lean
    w0, w1 = trunk_w / 2, trunk_w * 0.28
    d.polygon([(x - w0, y), (x + w0, y), (top_x + w1, top_y), (top_x - w1, top_y)],
              fill=P[color], outline=P["ink"])
    for k in range(rnd.choice((3, 4))):
        a = math.pi / 2 + rnd.uniform(-0.8, 0.8) + (k - 1.5) * 0.15
        _branch(d, top_x, top_y, a, height * rnd.uniform(0.22, 0.32), trunk_w * 0.5, depth, rnd, color, twig)


def bush(d, x, y, w, h, rnd, color="cu1", twig="g2"):
    """Goły krzak: kępa cienkich gałązek wyrastających z jednego miejsca."""
    for _ in range(9):
        a = math.pi / 2 + rnd.uniform(-1.1, 1.1)
        ln = rnd.uniform(0.5, 1.0)
        x2 = x + math.cos(a) * w * ln
        y2 = y - math.sin(a) * h * ln
        d.line([(round(x), round(y)), (round(x2), round(y2))], fill=P[color if ln > 0.8 else twig], width=2)


def leaves(d, pts, rnd, colors=("cu3", "och1", "cu2", "cu4"), size=2):
    """Opadłe liście: drobne plamki w punktach ekranu `pts`."""
    for x, y in pts:
        s = size if rnd.random() < 0.7 else size + 1
        d.rectangle([x, y, x + s, y + max(1, s - 1)], fill=P[rnd.choice(colors)])
