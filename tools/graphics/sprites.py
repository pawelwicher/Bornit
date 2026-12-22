"""Sprite'y stawiane piksel po pikselu (postacie, cyfry, drobne obiekty).

Każdy znak w wierszu to kolor z palety sprite'a; znaki spoza palety są przezroczyste.
Rysuj postacie tutaj, nie z prostokątów w scenie: po zmniejszeniu straciłyby charakter.
"""
import numpy as np

from palette import NIGHT_TINT, hx


HENRYK = [
    "......kkkkk.....",
    ".....kcccCCk....",
    "....kcccccCCk...",
    "..kkkkkkkkkkk...",
    "....kfgffFk.....",
    "...kffgfffFk....",
    "..kfffffFFk.....",
    "....kffFFk......",
    ".....kFFk.......",
    "...kkjjjjkk.....",
    "..kjjjjjjJJk....",
    ".kjjjjjjjjJJk...",
    ".kjjkjjjjjJJk...",
    ".kjjkjjjjjjJk...",
    ".kjjkjjjjjjJk...",
    ".kjjkjjjjjjJk...",
    ".kjjkjjjjjjJk...",
    ".khhkjjjjjjJk...",
    ".khhkjjjjjjJk...",
    "kwwwkkjjjjjjk...",
    ".kw..kttttttk...",
    ".....kttkttk....",
    ".....kttkttk....",
    ".....kttkttk....",
    ".....kttkttk....",
    ".....kttkttk....",
    "....ksssksssk...",
    "...kssskssssk...",
]
HENRYK_PAL = {"k": "#0e0c14", "c": "#45435a", "C": "#5f5d72", "f": "#dc9a6a", "F": "#b8704a",
              "g": "#2e2c3c", "j": "#1f2c58", "J": "#2e4078", "h": "#dc9a6a", "w": "#9c98a6",
              "t": "#2e2c3c", "s": "#1c1a26"}
DIGITS = {
    "1": [".k.", "kk.", ".k.", ".k.", "kkk"],
    "3": ["kkk", "..k", ".kk", "..k", "kkk"],
    "4": ["k.k", "k.k", "kkk", "..k", "..k"],
    "7": ["kkk", "..k", ".k.", ".k.", ".k."],
    # Pozostałe cyfry: numery kolumn w hali (akt II), malowane pędzlem.
    "0": ["kkk", "k.k", "k.k", "k.k", "kkk"], "2": ["kkk", "..k", "kkk", "k..", "kkk"],
    "5": ["kkk", "k..", "kkk", "..k", "kkk"], "6": ["kkk", "k..", "kkk", "k.k", "kkk"],
    "8": ["kkk", "k.k", "kkk", "k.k", "kkk"], "9": ["kkk", "k.k", "kkk", "..k", "kkk"],
}
# Wyrwana kłódka ze skoblem, leżąca w trawie (przed garażem 341).
KLODKA = [
    ".ss...",
    "s..s..",
    "s..s..",
    "kkkkk.",
    "kbbbkw",
    "kbkbkw",
    "kkkkk.",
]
KLODKA_PAL = {"k": "#1c1a26", "b": "#9c98a6", "s": "#bdb8c0", "w": "#5f5d72"}


# Zenek, handlarz kamieniami: chudy, kożuch z futrzanym kołnierzem, czapka z nausznikami.
# Stoi za stoiskiem, więc scena zwykle stawia tylko górę (ZENEK[:n]).
ZENEK = [
    "......kkkk......",
    ".....khhhHk.....",
    "....khhhhhHk....",
    "....kwwwwwwk....",
    "...khkffffkhk...",
    "...khkefefkhk...",
    "...khkffFfkhk...",
    "....kkfFFFkk....",
    ".....kkFFkk.....",
    "...kwwwwwwwwk...",
    "..kccwwwwwwcck..",
    ".kcccccwwcccCCk.",
    ".kcccccwwccccCk.",
    ".kcckccwwcckcCk.",
    ".kcckcccCcckcCk.",
    ".kcckcccCcckcCk.",
    ".kwwkcccCcckwwk.",
    ".kyykcccCccckyyk",
    "..kkkcccCcccCkk.",
    "....kcccCcccCk..",
    "....kwwwwwwwwk..",
    ".....kttkttk....",
    ".....kttkttk....",
    ".....kttkttk....",
    ".....kttkttk....",
    "....kbbbkbbbk...",
    "...kbbbkkbbbbk..",
]
ZENEK_PAL = {"k": "#0e0c14", "h": "#6e441e", "H": "#4e3016", "w": "#dcd6d4", "f": "#dc9a6a",
             "F": "#b8704a", "e": "#1c1a26", "c": "#b07a36", "C": "#8f5d28", "y": "#cf9a4c",
             "t": "#2e2c3c", "b": "#33200f"}

# Tajniak: skórzana kurtka z połyskiem, krótko ostrzyżony, ręce w kieszeniach. Stoi i patrzy.
TAJNIAK = [
    "......kkkk......",
    ".....kddddk.....",
    "....kddddddk....",
    "....kdffffdk....",
    "....kfeffefk....",
    "....kffffFFk....",
    ".....kfFFFk.....",
    "......kFFk......",
    "...kkjjjjjjkk...",
    "..kjjjJjjJjjjk..",
    ".kjjjjJjjJjjjjk.",
    ".kjJkjjjzjjjkJk.",
    ".kjJkjjjzjjjkJk.",
    ".kjJkjjjzjjjkJk.",
    ".kjjkjjjzjjjkjjk",
    ".kjjjkjjzjjkjjk.",
    "..kjjjkjzjkjjjk.",
    "...kjjjjzjjjjk..",
    "...kjjjjjjjjjk..",
    "....kttttttttk..",
    "....kttttkttttk.",
    "....ktttk.ktttk.",
    "....ktttk.ktttk.",
    "....ktttk.ktttk.",
    "....ktttk.ktttk.",
    "....ktttk.ktttk.",
    "...kssssk.kssssk",
    "...kkkkk...kkkkk",
]
TAJNIAK_PAL = {"k": "#0e0c14", "d": "#33200f", "f": "#dc9a6a", "F": "#b8704a", "e": "#1c1a26",
               "j": "#1e120c", "J": "#6e441e", "z": "#5f5d72", "t": "#2e2c3c", "s": "#0c0e1e"}

# Tajniak siedzi na ławce przodem do gracza, ręce w kieszeniach (paleta TAJNIAK_PAL).
TAJNIAK_SIEDZI = [
    "......kkkk......",
    ".....kddddk.....",
    "....kddddddk....",
    "....kdffffdk....",
    "....kfeffefk....",
    "....kffffFFk....",
    ".....kfFFFk.....",
    "......kFFk......",
    "...kkjjjjjjkk...",
    "..kjjjJjjJjjjk..",
    ".kjjjjJjjJjjjjk.",
    ".kjJkjjjzjjjkJk.",
    ".kjJkjjjzjjjkJk.",
    ".kjjjkjjzjjkjjk.",
    "..kjjjjjzjjjjk..",
    "..kttttttttttk..",
    "..kttttkkttttk..",
    "...ktttk.ktttk..",
    "...ktttk.ktttk..",
    "...ktttk.ktttk..",
    "..kssssk.kssssk.",
]

# Notariusz za biurkiem, od pasa w górę: starszy pan, łysina z siwym wiankiem włosów, okulary
# na nosie (e oprawki, g szkła z odblaskiem okna, o źrenice, m usta), łańcuszek okularów (c) zwisa
# po bokach twarzy i znika za kołnierzem. Szary garnitur (j, J cień, l klapy, e guziki), biała
# koszula (w), bordowy krawat (t). Dłonie złożone na biurku: dolny wiersz stoi na tylnej krawędzi blatu.
NOTARIUSZ = [
    ".........kkkkkk.........",
    ".......kkffffffkk.......",
    "......kffffffffffk......",
    "......kfffffffffFk......",
    ".....khhfffffffFhhk.....",
    ".....khfhhffffhhFhk.....",
    ".....keegoeffeogeek.....",
    ".....ckfffffFfffFkc.....",
    ".....ckffffFFffFFkc.....",
    ".....c.kffmmmffFk.c.....",
    "......c.kfFFFFfk.c......",
    ".......c.kFFFFk.c.......",
    "........ckwwwwkc........",
    "...kkkjjlwwttwwljjkkk...",
    ".kkjjjjjjlwttwljjjjjJkk.",
    ".kjjjjjjjlwttwljjjjjJJk.",
    ".kjjjjjjjjlttljjjjjjJJk.",
    ".kjjjjjjjjlttljjjjjjJJk.",
    ".kjjkjjjjjjlljjjjjkjJJk.",
    ".kjjkjjjjjjJJjjjjjkjJJk.",
    ".kjjkjjjjjjeJjjjjjkjJJk.",
    ".kjjkjjjjjjJJjjjjjkjJJk.",
    ".kjjjkjjjjjJJjjjjkjjJJk.",
    ".kjjjjkjjjjJJjjjkjjjJJk.",
    ".kjjjjjkjjjeJjjkjjjjJJk.",
    ".kjjjjjjkwwffwwkjjjjJJk.",
    ".kjjjjjjkfFffFfkjjjjJJk.",
]
NOTARIUSZ_PAL = {"k": "#0e0c14", "f": "#dc9a6a", "F": "#b8704a", "m": "#8a4a32", "h": "#bdb8c0",
                 "g": "#9cbbe4", "o": "#1c1a26", "e": "#1c1a26", "c": "#9a7422", "j": "#7d7a8c",
                 "J": "#5f5d72", "l": "#5f5d72", "w": "#dcd6d4", "t": "#5a1a1e"}

# Godło na ścianie urzędu: biały orzeł (bez korony) na czerwonej tarczy w ciemnej ramce.
GODLO = [
    "kkkkkkkkk",
    "krrrrrrrk",
    "krwrwrwrk",
    "krwwwwwrk",
    "krrwwwrrk",
    "krrwrwrrk",
    "kkrrrrrkk",
    ".kkrrrkk.",
    "...kkk...",
]
GODLO_PAL = {"k": "#33200f", "r": "#9c3229", "w": "#f2ece4"}

# Pieczątki w rzędzie na drewnianym stojaku: drewniane trzonki z ciemnymi gałkami (u góry),
# metalowe obsady (m) i gumowe płytki (r) pod spodem, na listwie z otworami.
PIECZATKI = [
    ".e...e...e...e...e...e.",
    "eEe.eEe.eEe.eEe.eEe.eEe",
    ".h...h...h...h...h...h.",
    ".h...h...h...h...h...h.",
    "mmm.mmm.mmm.mmm.mmm.mmm",
    "bbbbbbbbbbbbbbbbbbbbbbb",
    "BBBBBBBBBBBBBBBBBBBBBBB",
]
PIECZATKI_PAL = {"e": "#1c1a26", "E": "#5f5d72", "h": "#b07a36", "m": "#9c98a6", "b": "#8f5d28",
                 "B": "#4e3016"}


# Głęboki wózek dziecięcy z budką, do spacerujących w parku (litery jak w PEOPLE: b budka, g koła).
WOZEK = [
    "...kkkkk....",
    "..kbbbbbk...",
    ".kbbbbbbbk.k",
    "kbbbbbbbbbkk",
    "kUUUUUUUUUk.",
    ".kkkkkkkkk..",
    "..k.....k...",
    ".kgk...kgk..",
    "..k.....k...",
]
WOZEK_PAL = {"k": "#0e0c14", "b": "#2e4078", "U": "#1f2c58", "g": "#7d7a8c"}


# Starsza pani na składanym stołku przy straganie: chustka, płaszcz, ręce na kolanach.
BABCIA = [
    "....kkkkk...",
    "...knnnnnk..",
    "..knnffnnnk.",
    "..knfeffnnk.",
    "..knffFfnk..",
    "...knFFnk...",
    "..kkpppppk..",
    ".kpppppppPk.",
    ".kppkpppkPk.",
    ".kppkpppkPk.",
    ".kpffpppffk.",
    "..kpppppppkk",
    ".kpppppppppk",
    ".kpppppppppk",
    "..kkkkkkkkk.",
    "...kl..kl...",
    "..kl.kk.lk..",
    ".kl.k..k.lk.",
    ".kssk..kssk.",
]
BABCIA_PAL = {"k": "#0e0c14", "n": "#7c2424", "f": "#dc9a6a", "F": "#b8704a", "e": "#1c1a26",
              "p": "#4e3016", "P": "#33200f", "l": "#7d7a8c", "s": "#1c1a26"}

# Ludzie w tle: małe postacie w kilku krojach. Litery: g głowa (czapka, chustka, włosy), f twarz,
# u ubranie, U cień ubrania, n spodnie albo spódnica, s buty, b siatka z zakupami.
PEOPLE = {
    "czapka": [
        "..kk...",
        ".kggk..",
        ".kffk..",
        "..kfk..",
        ".kuuuk.",
        "kuuuuUk",
        "kuuuuUk",
        "kfuuuUk",
        ".kuuUk.",
        ".knnnk.",
        ".knknk.",
        ".knknk.",
        ".ksksk.",
    ],
    "chustka": [
        "..kkk..",
        ".kgggk.",
        ".kgffk.",
        "..kfk..",
        ".kuuuk.",
        "kuuuuUk",
        "kuuuuUk",
        "kfuuuUkb",
        "kuuuuUkb",
        "kuuuuUk",
        ".knknk.",
        ".knknk.",
        ".ksksk.",
    ],
    "plaszcz": [
        "..kk...",
        ".kggk..",
        ".kffk..",
        "..kfk..",
        ".kuuuk.",
        "kuuuuUk",
        "kuuuuUk",
        "kuuuuUk",
        "kfuuuUk",
        "kuuuuUk",
        ".kuuUk.",
        ".knknk.",
        ".ksksk.",
    ],
    "idzie": [
        "..kk..",
        ".kggk.",
        ".kffk.",
        "..kfk.",
        ".kuuk.",
        "kuuuUk",
        "kuuuUk",
        "kuuuUkb",
        ".kfUkbb",
        ".knnk.",
        "knk.nk",
        "kn..kn",
        "ks..ks",
    ],
}
PEOPLE_PALS = [
    {"k": "#0e0c14", "g": "#2e2c3c", "f": "#dc9a6a", "u": "#2e4078", "U": "#1f2c58", "n": "#45435a", "s": "#1c1a26", "b": "#9c98a6"},
    {"k": "#0e0c14", "g": "#bb4a31", "f": "#dc9a6a", "u": "#6e441e", "U": "#4e3016", "n": "#2e2c3c", "s": "#1c1a26", "b": "#c49e30"},
    {"k": "#0e0c14", "g": "#5f5d72", "f": "#b8704a", "u": "#34662c", "U": "#244a26", "n": "#2e2c3c", "s": "#1c1a26", "b": "#9c98a6"},
    {"k": "#0e0c14", "g": "#33200f", "f": "#dc9a6a", "u": "#7d7a8c", "U": "#5f5d72", "n": "#1f2c58", "s": "#1c1a26", "b": "#9a7422"},
    {"k": "#0e0c14", "g": "#c2d6ee", "f": "#dc9a6a", "u": "#7c2424", "U": "#5a1a1e", "n": "#45435a", "s": "#1c1a26", "b": "#cf9a4c"},
    {"k": "#0e0c14", "g": "#1e120c", "f": "#f2c08e", "u": "#9c98a6", "U": "#7d7a8c", "n": "#1c1a26", "s": "#1c1a26", "b": "#9c3229"},
]

# Ludzie daleko (około 35 m): bez konturów, bo kontur zlałby się z ubraniem. Litery jak w PEOPLE.
PEOPLE_FAR = {
    "stoi": [".g.", ".f.", "uuu", "uUu", "uUu", ".n.", "n.n", "s.s"],
    "plaszcz": [".g.", ".f.", "uuu", "uUu", "uUu", "uUu", "n.n", "s.s"],
}

# Towar na giełdzie. Kamienie Zenka stoją rzędem na brzegu łóżka polowego, każdy z karteczką
# z ceną (w): a ametyst, q kwarc, m malachit, wielkie litery to połysk.
KAMIENIE = [
    "..A.....Q.....M.....A.....Q..",
    ".aAa...qQq...mMm...aAa...qQq.",
    "kaaakwkqqqkwkmmmkwkaaakwkqqqk",
]
KAMIENIE_PAL = {"k": "#0e0c14", "a": "#5a3a78", "A": "#9a72b8", "q": "#bdb8c0", "Q": "#f2ece4",
                "m": "#244a26", "M": "#6aa040", "w": "#f2ece4"}

# Bornit zawinięty w gazetę: spod papieru wystaje fiolet, granat i miedź.
GAZETA = [
    "..kkkkk.",
    ".kgGgGgk",
    "kgPBgGgk",
    "kgcPBggk",
    ".kkkkkk.",
]
GAZETA_PAL = {"k": "#0e0c14", "g": "#dcd6d4", "G": "#7d7a8c", "P": "#7a4a9a", "B": "#2e4078",
              "c": "#cf9a4c"}

# Karton z częściami: lampy elektronowe i tranzystory wystają ponad brzeg.
KARTON = [
    "..g...gk.g..",
    ".kGk.kGkkGk.",
    "kcccccccccck",
    "kcCcccccccCk",
    "kcCcccccccCk",
    "kcCcccccccCk",
    "kkkkkkkkkkkk",
]
KARTON_PAL = {"k": "#0e0c14", "c": "#b07a36", "C": "#8f5d28", "g": "#dcd6d4", "G": "#7d7a8c"}

# Stragan starszej pani na kocu: żarówki, żyletki, płaskie baterie, żetony w pudełku po
# zapałkach i tektura z cenami wypisanymi flamastrem.
ZAROWKI = [
    ".w...w...w..",
    "wWw.wWw.wWw.",
    "www.www.www.",
    ".s...s...s..",
]
ZAROWKI_PAL = {"w": "#dcd6d4", "W": "#fffbe8", "s": "#7d7a8c"}
ZYLETKI = [
    "bbbkbbbkbbb",
    "bwbkbwbkbwb",
]
ZYLETKI_PAL = {"k": "#0e0c14", "b": "#2e4078", "w": "#f2ece4"}
BATERIE = [
    ".o.o..o.o.",
    "rrrrkrrrrk",
    "rwwrkrwwrk",
    "rrrrkrrrrk",
]
BATERIE_PAL = {"o": "#e6c650", "r": "#9c3229", "w": "#e6c650", "k": "#0e0c14"}
ZETONY = [
    "kkkkkk",
    "kcGgGk",
    "kcgGgk",
    "kkkkkk",
]
ZETONY_PAL = {"k": "#0e0c14", "c": "#cf9a4c", "g": "#9c98a6", "G": "#dcd6d4"}
TEKTURA = [
    "kkkkkkkkkkkk",
    "kcssccsccsck",
    "kcccccccccck",
    "kcscsccsscck",
    "kcccccccccck",
    "kcsscccscsck",
    "kkkkkkkkkkkk",
]
TEKTURA_PAL = {"k": "#4e3016", "c": "#cf9a4c", "s": "#1c1a26"}

# Kasety magnetofonowe i dżinsy na kocu przy wejściu na plac.
KASETY = [
    "kkkkk.kkkkk",
    "kwrwk.kwbwk",
    "kgggk.kgggk",
    "kkkkk.kkkkk",
]
KASETY_PAL = {"k": "#0e0c14", "w": "#f2ece4", "r": "#bb4a31", "b": "#43589a", "g": "#45435a"}


# Flagi na Barbórkę: pionowa na fasadzie (biały pas po lewej) i flaga na maszcie.
FLAGA_PION = ["kkkk", "kwrk", "kwrk", "kwrk", "kwrk", "kwrk", "kwrk", ".kk."]
FLAGA = ["k.....", "kkkkkk", "kwwwwk", "kwwwwk", "krrrrk", "krrrrk", "kkkkkk", "k.....", "k.....", "k....."]
FLAGA_PAL = {"k": "#1c1a26", "w": "#f2ece4", "r": "#bb4a31"}


# Wydrapane w lakierze budki serce z inicjałami (jasne rysy gołej blachy).
SERCE = [
    "...sss.....sss...",
    "..s...s...s...s..",
    ".s.....s.s.....s.",
    "s.......s.......s",
    "s..sss......s...s",
    "s...s...s..s.s..s",
    "s...s..sss.sss..s",
    ".s..s...s..s.s.s.",
    "..s.s......s.ss..",
    "...s.........s...",
    "....s.......s....",
    ".....s.....s.....",
    "......s...s......",
    ".......s.s.......",
    "........s........",
]
SERCE_PAL = {"s": "#bdb8c0"}


# Blaszany znak „6 t” przy mostku: czerwona obwódka, rdza na brzegach (c).
ZNAK_6T = [
    "....kkkkk....",
    "..kkrrrrrck..",
    ".kcrwwwwwrrk.",
    ".krwwwwwwwrk.",
    "kcwkkkwwkwwrk",
    "krwkwwwkkkwrk",
    "krwkkkwwkwwrk",
    "krwkwkwwkwwrk",
    "krwkkkwwwkwck",
    ".crwwwwwwwrk.",
    ".krrwwwwwrck.",
    "..kcrrrrrkk..",
    "....kkkkk....",
]
ZNAK_6T_PAL = {"k": "#1c1a26", "r": "#9c3229", "w": "#dcd6d4", "c": "#8f5d28"}


# Szklany znicz: czerwone szkło, metalowa pokrywka, w środku płomień (O).
ZNICZ = [
    ".g.",
    "ggg",
    "rOr",
    "rOr",
    "rrr",
]
ZNICZ_PAL = {"g": "#9c98a6", "r": "#9c3229", "O": "#e6c650"}


# Emaliowana tablica biura notarialnego: czerwona, na górze biały orzeł, pod nim trzy wiersze
# napisu (z daleka nieczytelne). Niżej kartka z godzinami otwarcia w ramce za szybką (P to odblask).
TABLICA_BIURA = [
    "kkkkkkkkkkkkkk",
    "krrrrwrrwrrrrk",
    "krrrrwwwwrrrrk",
    "krrrrrwwrrrrrk",
    "krrrrrrrrrrrrk",
    "krrwwrwwwwwrrk",
    "krrrrrrrrrrrrk",
    "krrrrwwwwwrrrk",
    "krrrrrrrrrrrrk",
    "krwwwwrwwwwwrk",
    "kkkkkkkkkkkkkk",
    "..............",
    "....kkkkkk....",
    "....kpppPk....",
    "....kpssPk....",
    "....kpppPk....",
    "....kpsppk....",
    "....kkkkkk....",
]
TABLICA_BIURA_PAL = {"k": "#1c1a26", "r": "#9c3229", "w": "#f2ece4", "p": "#bdb8c0", "s": "#5f5d72",
                     "P": "#f2ece4"}


# ---------- Akt II: kopalnia ----------

# Strażnik w oknie budki przy szlabanie, od pasa w górę: czapka z daszkiem (c, C daszek), wąsy (m),
# kożuch narzucony na mundur (z futrzany kołnierz, u mundur), gazeta na kolanach w rękach (g, G druk).
STRAZNIK = [
    "....kkkkkk....",
    "...kccccccck..",
    "..kccccccccck.",
    "..kkCCCCCCkk..",
    "....kffffFk...",
    "....kfefefk...",
    "....kffffFk...",
    "....kmmmmmk...",
    ".....kfFFk....",
    "..kkzzzzzzkk..",
    ".kzzuuuuuuzzk.",
    "kzzuuuuuuuuzzk",
    "kzuuuuuuuuuuzk",
    "kfggggggggggfk",
    "kgGgGGgGgGGggk",
    "kgggggggggggggk",
]
STRAZNIK_PAL = {"k": "#0e0c14", "c": "#2e4078", "C": "#151c3a", "f": "#dc9a6a", "F": "#b8704a",
                "e": "#1c1a26", "m": "#9c98a6", "z": "#cf9a4c", "u": "#33200f", "g": "#dcd6d4",
                "G": "#7d7a8c"}

# Operator windy: młody, w kasku (w, W cień), w gumowym płaszczu (p, P cień), gumowce (b). Prawa ręka
# uniesiona do linki sygnałowej (linkę rysuje scena), lewa wzdłuż ciała.
OPERATOR = [
    ".....kkkk.....",
    "....kwwwwk....",
    "...kwwwwwWk...",
    "..kkkkkkkkkk..",
    "....kffffk..kf",
    "....kfefek..kf",
    "....kffffk.kpk",
    ".....kfFk..kpk",
    "...kkppppkkpPk",
    "..kpppppppPPk.",
    ".kppppppppPPk.",
    ".kppkpppppPPk.",
    ".kppkppppppPk.",
    ".kppkppppppPk.",
    ".kppkppppppPk.",
    ".kffkppppppPk.",
    "..kk.kpppppPk.",
    ".....kpppppPk.",
    ".....kpppppPk.",
    ".....kppkppPk.",
    ".....kppkppPk.",
    ".....kttktttk.",
    ".....kttktttk.",
    ".....kttktttk.",
    "....kbbbkbbbk.",
    "....kbbbkbbbbk",
]
OPERATOR_PAL = {"k": "#0e0c14", "w": "#e6c650", "W": "#9a7422", "f": "#dc9a6a", "F": "#b8704a",
                "e": "#1c1a26", "p": "#244a26", "P": "#18301e", "t": "#2e2c3c", "b": "#1c1a26"}


# Obrazek świętej Barbary w drewnianej ramce (R, r), wyblakły od wilgoci: aureola (o), twarz (f),
# włosy (h), czerwona suknia (c), niebieski płaszcz (g), wieża obok (t, T okienko), kielich (o).
_BARBARA = [
    "bbbooobbtb",
    "bbbofobbtt",
    "bbbhffhbtT",
    "bbhhffhhtt",
    "bbggccggtt",
    "bgggccgggt",
    "bggccccgTt",
    "bggcoocgtt",
    "bggcoocgtt",
    "bggccccgtt",
    "bggccccggt",
    "bgcccccggt",
    "bgccccccgg",
    "bbbbbbbbbb",
]
OBRAZEK_BARBARY = (["R" * 14, "R" + "r" * 12 + "R"] + ["Rr" + row + "rR" for row in _BARBARA]
                   + ["R" + "r" * 12 + "R", "R" * 14])
OBRAZEK_BARBARY_PAL = {"R": "#33200f", "r": "#8f5d28", "b": "#9c98a6", "o": "#c49e30", "f": "#dc9a6a",
                       "h": "#6e441e", "c": "#9c3229", "g": "#43589a", "t": "#7d7a8c", "T": "#2e2c3c"}

# Goździki w słoiku po ogórkach: kwiaty (r, R cień), łodygi (s), szkło (j, J odblask), woda (w).
GOZDZIKI = [
    "..r..r...",
    ".rRr.Rr.r",
    "..r.r.rRr",
    ".rRr.s..r",
    "..s.s.s..",
    "...sss.s.",
    "..jjjjj..",
    ".jJsssjj.",
    ".jJsssjj.",
    ".jJwwwjj.",
    ".jJwwwjj.",
    ".jjjjjjj.",
    "..jjjjj..",
]
GOZDZIKI_PAL = {"r": "#bb4a31", "R": "#7c2424", "s": "#34662c", "j": "#7d7a8c", "J": "#dcd6d4",
                "w": "#45435a"}

# Ogarek świecy z płomykiem (y, Y środek), knot (k), wosk (w, W cień).
OGAREK = [".y.", ".Y.", "yYy", ".k.", "www", "wwW", "wwW", "WWW"]
OGAREK_PAL = {"y": "#e6c650", "Y": "#fffbe8", "k": "#1c1a26", "w": "#dcd6d4", "W": "#9c98a6"}


# Font 3x5 na szyldy i tabliczki. Szósty wiersz to ogonek (Ę, Ą) pod linią.
FONT = {
    "A": [".w.", "w.w", "www", "w.w", "w.w"], "E": ["www", "w..", "ww.", "w..", "www"],
    "F": ["www", "w..", "ww.", "w..", "w.."], "I": ["w", "w", "w", "w", "w"],
    "K": ["w..w", "w.w.", "ww..", "w.w.", "w..w"], "L": ["w..", "w..", "w..", "w..", "www"],
    "M": ["w...w", "ww.ww", "w.w.w", "w...w", "w...w"], "N": ["w..w", "ww.w", "w.ww", "w..w", "w..w"],
    "O": [".w.", "w.w", "w.w", "w.w", ".w."], "P": ["ww.", "w.w", "ww.", "w..", "w.."],
    "R": ["ww.", "w.w", "ww.", "w.w", "w.w"], "S": [".ww", "w..", ".w.", "..w", "ww."],
    "T": ["www", ".w.", ".w.", ".w.", ".w."], "U": ["w.w", "w.w", "w.w", "w.w", "www"],
    "Ę": ["www", "w..", "ww.", "w..", "www", "..w"], "Ą": [".w.", "w.w", "www", "w.w", "w.w", "..w"],
    " ": ["..", "..", "..", "..", ".."],
    # Akt II: tabliczki pracowni, rozdzielni i szybu.
    "C": [".ww", "w..", "w..", "w..", ".ww"], "W": ["w...w", "w...w", "w.w.w", "ww.ww", "w...w"],
    "Z": ["www", "..w", ".w.", "w..", "www"], "B": ["ww.", "w.w", "ww.", "w.w", "ww."],
    "Y": ["w.w", "w.w", ".w.", ".w.", ".w."], "D": ["ww.", "w.w", "w.w", "w.w", "ww."],
    "G": [".ww", "w..", "w.w", "w.w", ".ww"], "7": ["www", "..w", ".w.", ".w.", ".w."],
}


def sign(text, margin=1):
    """Szyld z napisem: wiersze sprite'a, litery „w” na tle „r” (paleta wybiera kolory)."""
    glyphs = [FONT[ch] for ch in text]
    width = sum(len(g[0]) for g in glyphs) + len(glyphs) - 1 + 2 * margin
    rows = []
    for r in range(5 + 1 + 2 * margin - 1):
        y = r - margin
        line = "r" * margin
        for i, g in enumerate(glyphs):
            gw = len(g[0])
            line += g[y].replace(".", "r") if 0 <= y < len(g) else "r" * gw
            if i < len(glyphs) - 1:
                line += "r"
        rows.append((line + "r" * margin)[:width].ljust(width, "r"))
    return rows


# K. na pryczy w zamkniętej komorze, przodem: chudy, zarośnięty (s szczecina), oczy zapadnięte
# (F cienie), za duża szara koszula wisi na nim jak na wieszaku (w, W fałdy), dłonie na kolanach,
# ciemne spodnie (t, T cień), buty (b). Między nogami prześwituje front pryczy.
K_SIEDZI = [
    "........kkkkkkk.........",
    "......kkhhhhhhhkk.......",
    ".....khhhhHhhhhhhk......",
    "....khhHhhhhhhHhhhk.....",
    "....khhhffffffffhhk.....",
    "....khhffffffffffhk.....",
    "....khfFFffffffFFfk.....",
    "....kffeeFffffFeefk.....",
    "....kFfFFffffffFFFk.....",
    "....kFffffFffFfffFk.....",
    ".....kssffFFFffssk......",
    ".....ksssfffffsssk......",
    ".....kssseeeessk........",
    "......ksssssssk.........",
    ".......kFffffFk.........",
    ".....kkkwwfffwwkkk......",
    "...kkwwwwwkfkwwwwwkk....",
    "..kwwwwwwwwkwwwwwwwwk...",
    ".kwwwWwwwwwwwwwwwWwwwk..",
    "kwwwWkwwwwwkwwwwwkWwwwk.",
    "kwwWwkwwwwwwwwwwwkwWwwk.",
    "kwwWwkwwWwwkwwWwwkwWwwk.",
    "kwwwwkwwWwwwwwWwwkwwwwk.",
    "kwwWwkwwWwwkwwWwwkwWwwk.",
    "kwwwwkwwwwwwwwwwwkwwwwk.",
    "kwwWwkWwwwwkwwwwWkwWwwk.",
    "kwwwwkwwwwwwwwwwwkwwwwk.",
    "kwwwwkWWWWWWWWWWWkwwwwk.",
    "kffffkttttttttttkffffk..",
    "kfFffttttttTtttttffFfk..",
    "ktttttttttTTtttttttttk..",
    "ktttttttttTTtttttttttk..",
    ".kttttttk.kk.kttttttk...",
    "..kttttk.....ktttTk.....",
    "..kttttk.....ktttTk.....",
    "..kttttk.....ktttTk.....",
    "..kttttk.....ktttTk.....",
    "..kttttk.....ktttTk.....",
    "..kttttk.....ktttTk.....",
    "..kttttk.....ktttTk.....",
    "..kttttk.....ktttTk.....",
    "..kbbbbk.....kbbbbk.....",
    ".kbbbbbk.....kbbbbbk....",
    ".kkkkkkk.....kkkkkkk....",
]
K_SIEDZI_PAL = {"k": "#0e0c14", "h": "#33200f", "H": "#4e3016", "f": "#c89070", "F": "#8a5a46",
                "e": "#1c1a26", "s": "#6e5a50", "w": "#9c98a6", "W": "#7d7a8c", "t": "#2e2c3c",
                "T": "#1f1e2a", "b": "#1c1a26"}

# K. na rynku o świcie (epilog), z profilu, patrzy w prawo, na ratusz: chudy, przygarbiony (głowa
# wysunięta przed ramiona), zarośnięty (s), oczy zmrużone (e), ucho (F). Za duża pikowana kufajka
# (j, J cień, q pikowanie, a rękaw) na szarej koszuli (w kołnierzyk), ręce w kieszeniach, ciemne
# spodnie (t, T cień), buty (b). N i n to miejsca, gdzie przy śniegu leży śnieg (włosy i kołnierz);
# bez śniegu mają kolor włosów i kufajki.
K_STOI = [
    "....kkkk.....",
    "...kNNNNk....",
    "..kNhhHhhk...",
    "..khhhhhhhk..",
    "..khhhhhhffk.",
    "..khhFhhfefk.",
    "..khhFFfffffk",
    "..kkhhffffk..",
    "...khsssssk..",
    "....kssssk...",
    "....kFFk.....",
    "...knnjjwwk..",
    "..knnnjjjjjk.",
    ".kjjjJaaJjjk.",
    ".kqqqJaaJqqk.",
    ".kjjjJaaJjjk.",
    ".kjjjJaaJjjk.",
    ".kqqqJaaJqqk.",
    ".kjjjJaaJjjk.",
    ".kjjjJaaJjjk.",
    ".kqqqkkkkqqk.",
    ".kjjjjjjjjjk.",
    "..kJjjjjjJk..",
    "..kttttttk...",
    "..ktttTtttk..",
    "..kttkTtttk..",
    "..kttkkTttk..",
    "..kttk.kTtk..",
    "..kttk.kTtk..",
    "..kttk.kTtk..",
    "..kbbk.kbbbk.",
    ".kbbbk.kbbbbk",
    ".kkkkk.kkkkkk",
]
K_STOI_PAL = {"k": "#0e0c14", "h": "#33200f", "H": "#4e3016", "N": "#33200f", "f": "#c89070",
              "F": "#8a5a46", "e": "#1c1a26", "s": "#6e5a50", "w": "#9c98a6", "j": "#4a4434",
              "J": "#2e2a20", "q": "#3a3528", "a": "#5a5442", "n": "#4a4434", "t": "#2e2c3c",
              "T": "#1f1e2a", "b": "#1c1a26"}
K_STOI_SNIEG = {"N": "#a8a8bc", "n": "#c8c8d6"}

# Ekran terminala BORNIT-a (18x11): linijki tekstu z kursorem za znakiem zachęty; przewijane
# kolumny numerów telefonów (BORNIT wolny); rwący się obraz z jasnymi pasami (gniazdo zalane).
# d tło, g litery, G jaśniejsze (kursor, bieżąca linijka).
EKRAN_TEKST = [
    "dddddddddddddddddd",
    "dgggdggggdggdgggdd",
    "dddddddddddddddddd",
    "dggggdgggdggggdddd",
    "dddddddddddddddddd",
    "dgggdggdgggggdgggd",
    "dddddddddddddddddd",
    "dggggggdgggddddddd",
    "dddddddddddddddddd",
    "dgdGdddddddddddddd",
    "dddddddddddddddddd",
]
EKRAN_NUMERY = [
    "dggdggdgggdggdggdd",
    "dddddddddddddddddd",
    "dgdggdggdgdgggdggd",
    "dddddddddddddddddd",
    "dggdgdgggdggdgdggd",
    "dddddddddddddddddd",
    "dgggdggdgdgggdggdd",
    "dddddddddddddddddd",
    "dGGdGGdGGGdGGdGGdd",
    "dddddddddddddddddd",
    "dGdGGdGdddddddddGd",
]
EKRAN_MIGA = [
    "dddddddddddddddddd",
    "ddddgggdggdgggdddd",
    "GGGGGGGGGGGGGGGGGG",
    "dddddddddddddddddd",
    "ggdggggddddddgggdd",
    "dddddddddddddddddd",
    "dddddddddGGGGGGGGG",
    "dddddddddddddddddd",
    "dgggddddddggdggggd",
    "GGGGGGGddddddddddd",
    "dddddddddddddddddd",
]
# Płytka modemu wsunięta w slot w gnieździe: zielony laminat (g), kości (c), złocone styki (s),
# diody: zielone (G), czerwona (r), żółta (Y).
PLYTKA_W_SLOCIE = [
    "kkkkkkkkkkkkkk",
    "kGgrgYgGgrgGgk",
    "kgcccggcccgggk",
    "kgcccggcccggsk",
    "kggggggggggssk",
    "kkkkkkkkkkkkkk",
]
PLYTKA_W_SLOCIE_PAL = {"k": "#0e0c14", "g": "#2e6a34", "c": "#1c1a26", "s": "#c9a227", "G": "#a8f09a",
                       "r": "#ff4020", "Y": "#f0d264"}

EKRAN_PAL = {"d": "#0a2a14", "g": "#5cc85a", "G": "#a8f09a"}



def plate(lines, bg="w", frame="s"):
    """Tabliczka z kilku linijek wyśrodkowanych jedna pod drugą. lines: lista (tekst, znak koloru
    liter); tło bg, ramka frame. Ogonek Ę i Ą schodzi w odstęp pod linijką."""
    blocks = []
    for text, ink in lines:
        glyphs = [FONT[ch] for ch in text]
        width = sum(len(g[0]) for g in glyphs) + len(glyphs) - 1
        rows = []
        for y in range(6):
            line = ""
            for i, g in enumerate(glyphs):
                gw = len(g[0])
                line += g[y].replace("w", ink).replace(".", bg) if y < len(g) else bg * gw
                if i < len(glyphs) - 1:
                    line += bg
            rows.append(line)
        blocks.append((width, rows))
    inner = max(w for w, _ in blocks) + 4
    out = [frame * (inner + 2), frame + bg * inner + frame]
    for width, rows in blocks:
        left = (inner - width) // 2
        out += [frame + bg * left + row + bg * (inner - width - left) + frame for row in rows]
    out += [frame * (inner + 2)]
    return out


# Tabliczka na drzwiach pracowni: emalia, nazwa czarnymi literami, zakaz czerwonymi.
TABLICZKA_PRACOWNI = plate([("PRACOWNIA", "k"), ("NR 7", "k"), ("WSTĘP", "r"), ("WZBRONIONY", "r")])
TABLICZKA_PRACOWNI_PAL = {"s": "#45435a", "w": "#dcd6d4", "k": "#1c1a26", "r": "#9c3229"}
# Podpis wyłącznika zasilania gniazda w rozdzielni.
TABLICZKA_GNIAZDO = plate([("GNIAZDO", "k")])
TABLICZKA_GNIAZDO_PAL = TABLICZKA_PRACOWNI_PAL
# Zielona tabliczka nad drzwiami awaryjnymi w laboratorium.
TABLICZKA_SZYBU = plate([("SZYB", "w"), ("DRABINOWY", "w")], bg="g")
TABLICZKA_SZYBU_PAL = {"s": "#1c1a26", "g": "#2e6a34", "w": "#e8e4dc"}

# Kółko z napisem „P7” pod numerem kolumny 44, malowane farbą (mine.paint, znak „k”).
P7_KOLKO = [
    "....kkkkk....",
    "..kk.....kk..",
    ".k.........k.",
    "k..kk..kkk..k",
    "k..k.k...k..k",
    "k..kk...k...k",
    "k..k....k...k",
    "k..k....k...k",
    ".k.........k.",
    "..kk.....kk..",
    "....kkkkk....",
]


# Szyld sklepu mięsnego na rynku: biały napis na czerwonym tle.
MIESO = sign("MIĘSO")
MIESO_PAL = {"r": "#9c3229", "w": "#f2ece4"}


def shade(pal, k, tint=NIGHT_TINT):
    """Paleta sprite'a w półmroku: kolory zmieszane z granatem (k=0 bez zmian, k=1 sam granat)."""
    t = hx(tint).astype(float)
    return {ch: "#%02x%02x%02x" % tuple(int(round(c)) for c in hx(col) * (1 - k) + t * k)
            for ch, col in pal.items()}


def stamp(img, rows, pal, x0, y0):
    """Stawia sprite w obrazie (np.ndarray RGB), lewym górnym rogiem w (x0, y0)."""
    for dy, row in enumerate(rows):
        for dx, ch in enumerate(row):
            if ch in pal and 0 <= y0 + dy < img.shape[0] and 0 <= x0 + dx < img.shape[1]:
                img[y0 + dy, x0 + dx] = hx(pal[ch])


def bike(img, x, y, dim=0.0):
    """Rower pana Henryka. dim: przyciemnienie po zmroku, jak w shade()."""
    c = shade({"k": "#0e0c14", "r": "#9c3229", "g": "#7d7a8c"}, dim)
    k, r, g = hx(c["k"]), hx(c["r"]), hx(c["g"])
    for cx in (x, x + 14):
        for a in np.linspace(0, 2 * np.pi, 40):
            img[int(round(y + 4.5 * np.sin(a))), int(round(cx + 4.5 * np.cos(a)))] = k
        img[y, cx] = g
    for (x0, y0), (x1, y1) in (((x, y), (x + 5, y - 6)), ((x + 5, y - 6), (x + 12, y - 6)),
                               ((x + 12, y - 6), (x + 14, y)), ((x + 5, y - 6), (x + 7, y)),
                               ((x + 7, y), (x, y)), ((x + 7, y), (x + 12, y - 6))):
        for t in np.linspace(0, 1, 16):
            img[int(round(y0 + (y1 - y0) * t)), int(round(x0 + (x1 - x0) * t))] = r
    img[y - 8, x + 3:x + 7] = k
    img[y - 9, x + 11:x + 15] = k
