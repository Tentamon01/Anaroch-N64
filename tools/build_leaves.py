# The textures of the trees' cards (tools/meshlib.mjs card): a clump of leaves and a fir's outline, 64 x 64, grey with
# a cut-out alpha (IA8 in the ROM: 4 KB, the N64's texture memory). The vertex colours give the green; the grey gives the
# leaves' light and shade (lit from above, darker below and inside the clump). Like the trees of the N64's own games:
# a few crossed cards instead of many polygons.
# Writes assets/tex_leaves.png and assets/tex_pine.png.
#
# usage: python tools/build_leaves.py
from PIL import Image, ImageDraw
import math, random

N = 64
rnd = random.Random(7)


def leaves():
  im = Image.new('LA', (N, N), (0, 0))
  d = ImageDraw.Draw(im)
  cx, cy = N / 2, N / 2 + 1
  # the clump's outline: a ragged round, a little flat at the bottom
  def inside(x, y):
    a = math.atan2(y - cy, x - cx)
    r = 27 + 3 * math.sin(a * 5 + 1) + 2 * math.sin(a * 9) - (4 if y > cy + 12 else 0)
    return math.hypot(x - cx, (y - cy) * 1.05) < r
  # dark leaves first (deep in the clump), then lighter ones on top, the lightest up and left
  for layer in range(3):
    for _ in range(260):
      x, y = rnd.uniform(3, N - 4), rnd.uniform(3, N - 4)
      if not inside(x, y): continue
      lift = (cy - y) / 30 + (cx - x) / 60
      v = int(max(40, min(255, 110 + layer * 45 + lift * 60 + rnd.uniform(-20, 20))))
      a = rnd.uniform(0, math.pi)
      lx, ly = math.cos(a) * 3.2, math.sin(a) * 3.2
      d.polygon([(x - lx, y - ly), (x - ly * 0.45, y + lx * 0.45), (x + lx, y + ly), (x + ly * 0.45, y - lx * 0.45)], fill=(v, 255))
  return im


def pine():
  im = Image.new('LA', (N, N), (0, 0))
  d = ImageDraw.Draw(im)
  # four tiers of branches, each a jagged triangle, narrower going up
  for t in range(4):
    top, bot = 2 + t * 13, 24 + t * 13
    half = 9 + t * 6.5
    pts = [(N / 2, top)]
    teeth = 5 + t
    for k in range(teeth + 1):
      f = k / teeth
      pts.append((N / 2 + half * f, top + (bot - top) * f + (3 if k % 2 else 0)))
    pts.append((N / 2, bot - 4))
    for k in range(teeth, -1, -1):
      f = k / teeth
      pts.append((N / 2 - half * f, top + (bot - top) * f + (3 if k % 2 else 0)))
    shade = 120 + t * 25
    d.polygon(pts, fill=(shade, 255))
    for _ in range(60):                                    # needles: light flecks on the tier
      x, y = rnd.uniform(N / 2 - half, N / 2 + half), rnd.uniform(top, bot)
      if im.getpixel((int(x), int(min(N - 1, y))))[1]:
        v = max(60, min(255, shade + int(rnd.uniform(-40, 50)) + int((N / 2 - x) * 0.8)))
        d.line([(x, y), (x + rnd.uniform(-2, 2), y + 2)], fill=(v, 255))
  return im


for name, im in (('leaves', leaves()), ('pine', pine())):
  px = im.load()                                           # a clear edge all round (the card's texture does not bleed), alpha cut
  for y in range(N):
    for x in range(N):
      v, a = px[x, y]
      px[x, y] = (v if a >= 128 else 0, 255 if a >= 128 and 0 < x < N - 1 and 0 < y < N - 1 else 0)
  im.save(f'assets/tex_{name}.png')
  im.resize((N * 4, N * 4), Image.NEAREST).save(f'out/tex_{name}_view.png')
print('made tex_leaves, tex_pine')
