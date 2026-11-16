# Paints the pictures of the 36 skills: each skill's glyph from the original game's icon set (game-icons.net, CC BY 3.0,
# the SVGs in Anaroch_Engine/public/img/anaroch_icons, rasterised by ImageMagick) engraved in gold on a dark medallion
# tinted by its tree (melee: ember red, ranged: forest green, spells: deep blue), with a bevelled bronze frame.
# Writes assets/skills/s<id>.png (40 x 40). Order = the S_* enum of src/skills.h.
#
# usage: python tools/build_skill_icons.py
import os, subprocess, tempfile
from PIL import Image, ImageFilter, ImageChops, ImageDraw

ICONS = 'G:/GitHub/Anaroch_Engine/public/img/anaroch_icons'
GLYPHS = ['weapons/flanged-mace', 'weapons/crossed-swords', 'medieval/barbarian', 'weapons/sword-spin', 'medieval/hammer-drop', 'weapons/blade-fall',
          'weapons/bow-arrow', 'weapons/heavy-arrow', 'weapons/arrowhead', 'misc/flaming-arrow', 'weapons/spiral-thrust', 'misc/fire-bomb',
          'medieval/fireball', 'materials/snowflake-1', 'potions/heart-drop', 'medieval/fire-ring', 'medieval/lightning-arc', 'medieval/magic-swirl',
          # the second eighteen (src/skills.h order): melee passives and Ground Stomp, ranged, spells
          'weapons/broadsword', 'medieval/brutal-helm', 'weapons/dripping-sword', 'weapons/battle-axe', 'misc/crowned-heart', 'medieval/golem-head',
          'weapons/bow-string', 'misc/crystal-eye', 'medieval/angel-wings', 'weapons/crossbow', 'medieval/paw-print', 'medieval/ice-bolt',
          'materials/crystal-ball', 'potions/bottle-vapors', 'medieval/pentagram-rose', 'misc/flame', 'potions/holy-water', 'misc/eruption']
TREE_TINT = [(120, 34, 22), (34, 84, 40), (30, 50, 120)]
S, OUT = 160, 40                      # painted at 4x, then reduced

def glyph(name):
    with tempfile.TemporaryDirectory() as d:
        png = os.path.join(d, 'g.png')
        subprocess.run(['magick', '-background', 'none', '-density', '300', f'{ICONS}/{name}.svg', '-resize', f'{S - 40}x{S - 40}', png], check=True)
        return Image.open(png).convert('RGBA').getchannel('A')

def medallion(tree, mask):
    base = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    # a radial glow of the tree's colour on near black
    tint = TREE_TINT[tree]
    bg = Image.new('RGBA', (S, S))
    px = bg.load()
    for y in range(S):
        for x in range(S):
            d = ((x - S * 0.42) ** 2 + (y - S * 0.38) ** 2) ** 0.5 / (S * 0.75)
            k = max(0.0, 1 - d)
            px[x, y] = (int(12 + tint[0] * k), int(10 + tint[1] * k), int(10 + tint[2] * k), 255)
    base.alpha_composite(bg)
    # the glyph: a soft dark shadow, then gold that is lighter at the top
    g = Image.new('L', (S, S), 0); g.paste(mask, (20, 20))
    shadow = g.filter(ImageFilter.GaussianBlur(4))
    base.alpha_composite(Image.merge('RGBA', (Image.new('L', (S, S), 0),) * 3 + (shadow.point(lambda v: int(v * 0.8)),)), (4, 5))
    gold = Image.new('RGBA', (S, S)); gp = gold.load()
    for y in range(S):
        t = y / S
        c = (int(255 - 70 * t), int(226 - 90 * t), int(140 - 90 * t), 255)
        for x in range(S): gp[x, y] = c
    edge = ImageChops.subtract(g, g.filter(ImageFilter.MinFilter(5)))   # a bright rim on the glyph's upper edges
    gold.putalpha(g)
    base.alpha_composite(gold)
    hi = ImageChops.subtract(g, ImageChops.offset(g, 0, 3)).point(lambda v: int(v * 0.5))
    base.alpha_composite(Image.merge('RGBA', (Image.new('L', (S, S), 255),) * 3 + (hi,)))
    # a bronze frame, bevelled: light top-left, dark bottom-right
    d = ImageDraw.Draw(base)
    for i in range(10):
        c = (int(170 - i * 9), int(120 - i * 7), int(60 - i * 4), 255)
        d.rectangle([i, i, S - 1 - i, S - 1 - i], outline=c)
    d.line([(10, S - 11), (S - 11, S - 11), (S - 11, 10)], fill=(40, 26, 14, 255), width=2)
    return base.resize((OUT, OUT), Image.LANCZOS)

TREE_OF = [i // 6 for i in range(18)] + [i // 6 for i in range(18)]   # (six of each tree, twice over)
os.makedirs('assets/skills', exist_ok=True)
sheet = Image.new("RGBA", (OUT * 6 + 25, OUT * 6 + 25), (24, 20, 18, 255))
for i, name in enumerate(GLYPHS):
    im = medallion(TREE_OF[i], glyph(name))
    im.save(f'assets/skills/s{i:02d}.png')
    sheet.alpha_composite(im, ((i % 6) * (OUT + 5), (i // 6) * (OUT + 5)))
sheet.resize((sheet.width * 3, sheet.height * 3), Image.LANCZOS).save('out/skills_sheet.png')
print('painted', len(GLYPHS), 'skill pictures')
