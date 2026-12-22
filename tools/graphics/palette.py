"""Paleta projektowa i rampy kolorów stylu pixel-art.

Każdy kolor w P to "materiał" używany przy rysowaniu scen (tools/graphics/scenes).
Renderer (render_px.py) zamienia materiał na rampę odcieni z RAMPS według MAT.
"""
import numpy as np

P = {  # wybrane kolory z palety "Lubin '87" (arcade_convert.py)
    "ink": "#0d0b14", "g1": "#2a2833", "g2": "#4a4855", "g3": "#6e6c78", "g4": "#9a98a2",
    "g5": "#c9c7cd", "white": "#f2efe9", "cu1": "#3b1f14", "cu2": "#6b3a22", "cu3": "#9c5a30",
    "cu4": "#c97c3f", "cu5": "#e8a965", "red1": "#5c1a1b", "red2": "#8f2a2a", "red3": "#c4453a",
    "och1": "#8a6a2a", "och2": "#c9a227", "och3": "#f0d264", "navy": "#141c3a", "teal1": "#1e5a5e",
    "teal2": "#3e9a96", "sky": "#a9c6ea",
}
P.update(gr1="#1f3a24", gr2="#3a6b3a", gr3="#6c9a4a", gr4="#a7c46a",
         blue2="#3d5ea8", blue3="#6f93d1")
# Kopalnia (akt II): bornit (fiolet jak pawie pióro), ruda świecąca od środka, zielony ekran
# terminala, czerwone światło awaryjne i zimne jarzeniówki.
P.update(vi1="#3c1e5e", vi2="#6c3c9c", vi3="#a070cc", vig="#c080f0",
         ph1="#0a3018", ph2="#60e070", al="#ff4020", tube="#e8fff8")

RAMPS = {
    "concrete": ["#1c1a26", "#2e2c3c", "#45435a", "#5f5d72", "#7d7a8c", "#9c98a6", "#bdb8c0", "#dcd6d4", "#f2ece4"],
    "wood": ["#1e120c", "#33200f", "#4e3016", "#6e441e", "#8f5d28", "#b07a36", "#cf9a4c", "#e8bc6e"],
    "red": ["#1e0c12", "#3a1219", "#5a1a1e", "#7c2424", "#9c3229", "#bb4a31", "#d46a3c"],
    "skin": ["#5a2e22", "#8a4a32", "#b8704a", "#dc9a6a", "#f2c08e"],
    "ochre": ["#3a2a10", "#6a4e18", "#9a7422", "#c49e30", "#e6c650"],
    "light": ["#c9a227", "#f0d264", "#fff2b0", "#fffbe8"],
    "navy": ["#0c0e1e", "#151c3a", "#1f2c58", "#2e4078", "#43589a", "#5f78ba"],
    "teal": ["#0f2a2c", "#1e4a4a", "#2e6e68", "#46948a", "#7cc0b0"],
    "sky": ["#3c5aa0", "#4b6db6", "#5e84c8", "#7a9fd8", "#9cbbe4", "#c2d6ee", "#e4ecf4"],
    "green": ["#0f1c16", "#18301e", "#244a26", "#34662c", "#4c8434", "#6aa040", "#90bc56", "#bcd47a"],
    # Niebo po zmroku: od granatu u góry do ciepłej łuny nad horyzontem, i niebo nocne.
    "dusk": ["#0c0e1e", "#151c3a", "#1f2c58", "#2e3a6a", "#4a4a78", "#6e5a7a", "#a0707a", "#d08a6a"],
    "night": ["#07080f", "#0c0e1e", "#121834", "#1a2448", "#243058", "#2e3c66"],
    # Świt (epilog): granat u góry, nad dachami liliowa i brzoskwiniowa łuna; przy śniegu szare,
    # zaciągnięte niebo, jaśniejsze ku horyzontowi.
    "dawn": ["#1a2048", "#253064", "#34427e", "#4c5a94", "#6e70a4", "#9682a8", "#be96a4", "#e0b0a0", "#f2cca8"],
    "snowsky": ["#2a2c44", "#383a54", "#4a4a64", "#5e5c76", "#76728a", "#8e8a9e", "#a8a4b4", "#c0bcc8"],
    # Bornit: fiolet przechodzący w granat; miedź daje rampa "wood".
    "violet": ["#100a1c", "#1e1034", "#321a52", "#4a2672", "#663492", "#8448ae", "#a86cc8", "#d0a0e4"],
    # Rampy, które świecą same (bez ściemniania po zmroku i pod ziemią), jak "light".
    "aura": ["#5a2a8a", "#8a4ac0", "#b878e8", "#e0b8ff", "#f8ecff"],
    "phosphor": ["#04140a", "#0a2a14", "#12441e", "#1e6a2c", "#32983c", "#5cc85a", "#a8f09a"],
    "alarm": ["#7a1010", "#b82418", "#e84a2c", "#ff8a5c", "#ffd0b0"],
    "coldlight": ["#9cc0c4", "#c8e6e6", "#eefcfa", "#ffffff"],
}
GLOW = ("light", "aura", "phosphor", "alarm", "coldlight")  # rampy materiałów świecących
NIGHT_TINT = "#141c3a"  # granat, w który wieczorem i nocą przechodzą cienie
LAMP_TINT = "#e6a050"   # ciepłe światło żarówek i latarń po zmroku
MAT = {  # materiał projektowy -> (rampa, jasność bazowa, faktura)
    "ink": ("concrete", 0.0, None),
    "g1": ("concrete", 0.14, "speck"), "g2": ("concrete", 0.32, "speck"), "g3": ("concrete", 0.48, "streak"),
    "g4": ("concrete", 0.64, "speck"), "g5": ("concrete", 0.80, "speck"), "white": ("concrete", 0.95, "speck"),
    "cu1": ("wood", 0.12, "grain"), "cu2": ("wood", 0.32, "grain"), "cu3": ("wood", 0.56, "grain"),
    "cu4": ("wood", 0.76, "grain"), "cu5": ("skin", 0.62, None),
    "red1": ("red", 0.32, "streak"), "red2": ("red", 0.56, "streak"), "red3": ("red", 0.82, "streak"),
    "och1": ("ochre", 0.35, "speck"), "och2": ("ochre", 0.7, None), "och3": ("light", 0.7, None),
    "navy": ("navy", 0.42, None), "teal1": ("teal", 0.35, None), "teal2": ("teal", 0.85, None),
    "sky": ("sky", 0.82, None), "blue3": ("sky", 0.5, None), "blue2": ("navy", 0.66, None),
    "gr1": ("green", 0.22, "leaf"), "gr2": ("green", 0.45, "leaf"), "gr3": ("green", 0.68, "leaf"),
    "gr4": ("green", 0.86, "leaf"),
    "vi1": ("violet", 0.3, "speck"), "vi2": ("violet", 0.56, "speck"), "vi3": ("violet", 0.82, "speck"),
    "vig": ("aura", 0.7, None), "ph1": ("phosphor", 0.22, None), "ph2": ("phosphor", 0.86, None),
    "al": ("alarm", 0.6, None), "tube": ("coldlight", 0.8, None),
}
TEX_AMP = {"speck": 0.08, "streak": 0.07, "grain": 0.07, "leaf": 0.16}


def hx(h):
    """'#rrggbb' -> np.array([r, g, b], uint8)."""
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.uint8)
