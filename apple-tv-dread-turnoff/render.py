"""Draw a bedtime message into the image the fake HomeKit camera shows.

Usage: python3 render.py "Headline|smaller line" [calm|warn|urgent] [chaos]

The first part of the message (before "|") is the headline; the rest is a
smaller line underneath. "chaos" (0.0 to 1.0) sets how agitated the
generated background is; it defaults from the level. Every render gets a
fresh random background. Uses only Pillow, so it runs inside Home
Assistant's own container. Writes atomically, so the camera never reads a
half-written file.
"""
import os
import random
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("BEDTIME_OUT", "/config/www/bedtime/notice.png")
HEADLINE_FONT = os.path.join(HERE, "fonts", "InterDisplay-ExtraBold.otf")
SUBLINE_FONT = os.path.join(HERE, "fonts", "InterDisplay-Medium.otf")
LABEL_FONT = os.path.join(HERE, "fonts", "InterDisplay-SemiBold.otf")

WIDTH, HEIGHT, MARGIN = 1280, 720, 96

THEMES = {
    # gradient start, gradient end, contour lines, headline, subline, label, default chaos
    "calm": ((12, 18, 44), (30, 16, 60), (110, 140, 255), (255, 255, 255), (190, 202, 255), "A GENTLE NOTE", 0.15),
    "warn": ((40, 18, 4), (66, 30, 2), (255, 170, 60), (255, 246, 230), (255, 210, 140), "A FIRMER NOTE", 0.5),
    "urgent": ((40, 0, 6), (84, 0, 12), (255, 60, 60), (255, 255, 255), (255, 185, 185), "FINAL NOTICE", 0.9),
}

message = sys.argv[1] if len(sys.argv) > 1 else "Bedtime"
level = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] in THEMES else "calm"
start, end, line_colour, headline_colour, subline_colour, label_text, default_chaos = THEMES[level]
try:
    chaos = min(1.0, max(0.0, float(sys.argv[3])))
except (IndexError, ValueError):
    chaos = default_chaos

rng = random.Random()


def fractal_noise():
    """Smooth random field: random pixels at several scales, upscaled and summed."""
    field = Image.new("L", (WIDTH, HEIGHT), 128)
    octaves = 3 + round(chaos * 3)
    persistence = 0.45 + chaos * 0.25  # how much the fine scales count
    weight, total = 1.0, 0.0
    layers = []
    for octave in range(octaves):
        cells = 3 + 2 ** octave + round(chaos * 4)
        small = Image.frombytes(
            "L", (cells, max(2, cells * HEIGHT // WIDTH)),
            bytes(rng.randrange(256) for _ in range(cells * max(2, cells * HEIGHT // WIDTH))),
        )
        layers.append((small.resize((WIDTH, HEIGHT), Image.BICUBIC), weight))
        total += weight
        weight *= persistence
    running = 0.0
    for layer, layer_weight in layers:
        running += layer_weight
        field = Image.blend(field, layer, layer_weight / running)
    return ImageChops.invert(field) if rng.random() < 0.5 else field


def contour_lines(field):
    """Topographic contour lines: cut the noise into height bands, then trace band edges.

    Tracing edges keeps the lines an even width whether the terrain is steep or flat.
    """
    field = field.point(lambda v: max(0, min(255, (v - 128) * 1.7 + 128)))  # stretch contrast
    field = field.filter(ImageFilter.GaussianBlur(5 + (1 - chaos) * 7))  # hide 8-bit stair-steps
    bands = 9 + round(chaos * 20)
    step = 256 / bands
    banded = field.point(lambda v: int(v // step) * 37 % 256)
    edges = banded.filter(ImageFilter.FIND_EDGES).point(lambda v: 255 if v > 0 else 0)
    return edges.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.0))


def background():
    diagonal = int((WIDTH ** 2 + HEIGHT ** 2) ** 0.5) + 2
    gradient = Image.linear_gradient("L").resize((diagonal, diagonal))
    gradient = gradient.rotate(rng.uniform(0, 360), resample=Image.BICUBIC)
    gradient = gradient.crop(((diagonal - WIDTH) // 2, (diagonal - HEIGHT) // 2,
                              (diagonal + WIDTH) // 2, (diagonal + HEIGHT) // 2))
    image = Image.composite(Image.new("RGB", (WIDTH, HEIGHT), end),
                            Image.new("RGB", (WIDTH, HEIGHT), start), gradient)
    lines = contour_lines(fractal_noise())
    opacity = 0.20 + chaos * 0.20
    image = Image.composite(Image.new("RGB", (WIDTH, HEIGHT), line_colour), image,
                            lines.point(lambda v: int(v * opacity)))
    # Glitch: shift horizontal strips sideways. Grows with chaos.
    for _ in range(int(chaos ** 2 * 14)):
        top = rng.randrange(HEIGHT)
        height = rng.randrange(2, 4 + int(chaos * 26))
        shift = rng.randrange(-int(60 * chaos) - 1, int(60 * chaos) + 2)
        strip = image.crop((0, top, WIDTH, min(HEIGHT, top + height)))
        image.paste(strip, (shift, top))
    # Vignette pulls the eye to the centre.
    vignette = Image.radial_gradient("L").resize((int(WIDTH * 1.5), int(HEIGHT * 1.9)))
    vignette = vignette.crop(((vignette.width - WIDTH) // 2, (vignette.height - HEIGHT) // 2,
                              (vignette.width + WIDTH) // 2, (vignette.height + HEIGHT) // 2))
    return Image.composite(Image.new("RGB", (WIDTH, HEIGHT), (0, 0, 0)), image,
                           vignette.point(lambda v: int(v * 0.55)))


def wrap(draw, text, font, width):
    """Greedy wrap, then narrow the width while the line count holds, so lines balance."""
    lines = greedy_wrap(draw, text, font, width)
    if len(lines) > 1:
        narrower = width
        while narrower > 100:
            attempt = greedy_wrap(draw, text, font, narrower - 10)
            if len(attempt) != len(lines):
                break
            lines, narrower = attempt, narrower - 10
    return lines


def greedy_wrap(draw, text, font, width):
    lines, line = [], ""
    for word in text.split():
        candidate = f"{line} {word}".strip()
        if line and draw.textlength(candidate, font=font) > width:
            lines.append(line)
            line = word
        else:
            line = candidate
    return lines + ([line] if line else [])


image = background()
draw = ImageDraw.Draw(image)
headline, _, subline = message.partition("|")
usable_width, usable_height = WIDTH - 2 * MARGIN, HEIGHT - 2 * MARGIN - 40

# Largest size at which headline and subline both fit.
for size in range(150, 30, -3):
    headline_font = ImageFont.truetype(HEADLINE_FONT, size)
    subline_font = ImageFont.truetype(SUBLINE_FONT, int(size * 0.46))
    headline_lines = wrap(draw, headline, headline_font, usable_width)
    subline_lines = wrap(draw, subline, subline_font, usable_width) if subline.strip() else []
    headline_step, subline_step = int(size * 1.05), int(size * 0.62)
    gap = int(size * 0.35) if subline_lines else 0
    block = headline_step * len(headline_lines) + gap + subline_step * len(subline_lines)
    one_line_or_small = len(headline_lines) == 1 or size <= 104
    if block <= usable_height and one_line_or_small:
        break

# Text goes on its own layer so it can cast a soft shadow for legibility.
text_layer = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
text_draw = ImageDraw.Draw(text_layer)
y = (HEIGHT - block) // 2 + 20
placements = []
for line in headline_lines:
    placements.append((line, headline_font, headline_colour, y))
    y += headline_step
y += gap
for line in subline_lines:
    placements.append((line, subline_font, subline_colour, y))
    y += subline_step
for line, font, colour, top in placements:
    left = (WIDTH - text_draw.textlength(line, font=font)) / 2
    text_draw.text((left, top), line, font=font, fill=colour + (255,))

# A wide soft darkening behind the text, then a tighter shadow, so the
# pattern never competes with the words.
alpha = text_layer.split()[3]
plate = alpha.filter(ImageFilter.MaxFilter(31)).filter(ImageFilter.GaussianBlur(40))
image = Image.composite(Image.new("RGB", (WIDTH, HEIGHT), start), image,
                        plate.point(lambda v: int(v * 0.85)))
shadow = alpha.filter(ImageFilter.GaussianBlur(10))
image = Image.composite(Image.new("RGB", (WIDTH, HEIGHT), (0, 0, 0)), image,
                        shadow.point(lambda v: int(v * 0.6)))
image.paste(text_layer, (0, 0), text_layer)

# Small spaced-out label at the top left.
label_font = ImageFont.truetype(LABEL_FONT, 22)
x = MARGIN
for character in label_text:
    draw = ImageDraw.Draw(image)
    draw.text((x, MARGIN - 30), character, font=label_font, fill=subline_colour)
    x += draw.textlength(character, font=label_font) + 5

os.makedirs(os.path.dirname(OUT), exist_ok=True)
temporary = OUT + ".tmp.png"
image.save(temporary, optimize=True)
os.replace(temporary, OUT)
print(f"wrote {OUT}: level {level}, chaos {chaos:.2f}, headline size {size}")
