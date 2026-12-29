"""Makes public/paper.jpg, a sheet of rough drawing paper. Needs numpy and Pillow.

The surface is random noise at the sizes of real paper's dents and fibres, lit from the
top left. The same seed always gives the same sheet.
"""

import numpy as np
from PIL import Image

# The proportions of the sheet in the app, and enough detail for large exports.
WIDTH, HEIGHT = 3000, 2100
PAPER_COLOR = np.array([238, 239, 241])
# Sizes of the bumps in pixels, how much longer than high they are, and their weights.
GRAINS = [(3.2, 1.6, 0.35), (7, 1.3, 1.0), (15, 1.1, 0.75)]
CONTRAST = 7.5
QUALITY = 80

random = np.random.default_rng(7)
frequency_y = np.fft.fftfreq(HEIGHT)[:, None]
frequency_x = np.fft.rfftfreq(WIDTH)[None, :]


def bumps(size, stretch):
    """Noise with bumps of about one size only."""
    distance = np.hypot(frequency_x * stretch, frequency_y) * size
    band = distance**2 * np.exp(-(distance**2) * 4)
    noise = np.fft.irfft2(np.fft.rfft2(random.standard_normal((HEIGHT, WIDTH))) * band, (HEIGHT, WIDTH))
    return noise / noise.std()


# Slopes that face the light are bright, the others are dark.
shade = np.zeros((HEIGHT, WIDTH))
for size, stretch, weight in GRAINS:
    slope_y, slope_x = np.gradient(bumps(size, stretch))
    slope = slope_y * 0.8 + slope_x * 0.6
    shade += weight * slope / slope.std()
shade *= CONTRAST / shade.std()

# Large, faint clouds, as no sheet is evenly thick.
shade += bumps(700, 1) * 0.8

image = np.clip(PAPER_COLOR + shade[..., None], 0, 255).round().astype(np.uint8)
Image.fromarray(image).save("public/paper.jpg", quality=QUALITY, optimize=True, progressive=True)
