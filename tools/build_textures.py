# Makes the N64 textures of the world from the ORIGINAL game's own texture set (Anaroch_Engine/public/img/pbr: 1024 px
# colour maps; trees/bark.jpg): each becomes a 64 x 64 grey "detail" texture (I8: 4 KB, exactly the N64's texture memory)
# that the game multiplies with the vertex colours of the area. The colours and the baked light stay; the texture adds
# the grain of the surface: blades of grass, cobbles, the courses of a stone wall, shingles, planks, bark.
# The 1024 px sources tile, and so does a straight reduction of them. Contrast is raised a little (detail shrinks) and the
# mean set so the surfaces keep about their brightness (the builders brighten textured vertex colours to match).
# Writes assets/tex_<name>.png.
#
# usage: python tools/build_textures.py
from PIL import Image, ImageOps, ImageStat, ImageFilter
import os

SRC = 'G:/GitHub/Anaroch_Engine/public/img'
TEX = {
  'grass': 'pbr/grass_c.webp', 'dirt': 'pbr/dirt_c.webp', 'cobble': 'pbr/cobble_c.webp', 'sand': 'pbr/sand_c.webp',
  'water': 'pbr/water_c.webp', 'rock': 'pbr/rock_c.webp', 'stonewall': 'pbr/wall_stone_c.webp', 'plaster': 'pbr/wall_plaster_c.webp',
  'roof': 'pbr/roof_shingle_c.webp', 'slate': 'pbr/roof_slate_c.webp', 'planks': 'pbr/wall_planks_c.webp', 'moss': 'pbr/moss_c.webp',
  'bark': 'trees/bark.jpg', 'darkstone': 'pbr/darkstone_c.webp', 'mud': 'pbr/mud_c.webp',
}
MEAN, CONTRAST = 0.80, 1.45
OWN = {'cobble': 2.4, 'plaster': 2.2, 'water': 1.0, 'sand': 2.0, 'darkstone': 1.0, 'moss': 1.1}   # contrast of their own
os.makedirs('assets', exist_ok=True)
sheet = Image.new('L', (66 * len(TEX), 64), 0)
for i, (name, f) in enumerate(TEX.items()):
  im = Image.open(f'{SRC}/{f}').convert('L')
  im = im.resize((128, 128), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 60, 2)).resize((64, 64), Image.LANCZOS)
  m = ImageStat.Stat(im).mean[0] / 255
  im = im.point(lambda v: max(0, min(255, int(((v / 255 - m) * OWN.get(name, CONTRAST) + MEAN) * 255))))
  im.save(f'assets/tex_{name}.png')
  sheet.paste(im, (i * 66, 0))
sheet.resize((sheet.width * 2, 128), Image.NEAREST).save('out/textures_sheet.png')
print('made', len(TEX), 'textures')
