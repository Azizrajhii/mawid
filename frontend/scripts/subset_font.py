"""Write src/fonts/archivo.woff2: the Archivo file every page loads, cut to the letters and widths the site uses.

Usage, in frontend/ after `npm ci`: python scripts/subset_font.py   (needs `pip install fonttools brotli`, only to run this)
Any other letter a visitor types still comes from the full files of @fontsource-variable/archivo (see src/fonts/fonts.css).
"""
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

FRONTEND = Path(__file__).parent.parent
SOURCE = FRONTEND / "node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2"
TARGET = FRONTEND / "src/fonts/archivo.woff2"
FRENCH = "ÀÂÄÆÇÈÉÊËÎÏÔÖÙÛÜŸŒàâäæçèéêëîïôöùûüÿœ"
SIGNS = "\u00a0«»°·×–—‘’“”•…€−"  # • is the mask in names and phones
AXES = {"wght": (400, 750), "wdth": (65, 100)}  # the --wdth-* tokens and the weights in use

font = TTFont(SOURCE)
have = set(font.getBestCmap())
wanted = set(range(0x20, 0x7F)) | {ord(c) for c in FRENCH + SIGNS}
kept = sorted(wanted & have)
print("not in Archivo:", [chr(c) for c in sorted(wanted - have)])

instantiateVariableFont(font, AXES, inplace=True)
options = Options()
options.layout_features = ["ccmp", "locl", "kern", "liga", "mark", "tnum"]
options.hinting = False
options.flavor = "woff2"
subsetter = Subsetter(options)
subsetter.populate(unicodes=kept)
subsetter.subset(font)
font.flavor = "woff2"
font.save(TARGET)

ranges: list[list[int]] = []
for c in kept:
    if ranges and c == ranges[-1][1] + 1:
        ranges[-1][1] = c
    else:
        ranges.append([c, c])
print("unicode-range:", ", ".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in ranges))
print(f"{SOURCE.stat().st_size} -> {TARGET.stat().st_size} bytes, {len(kept)} characters")
