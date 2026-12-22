"""Shade the HMRG v21 Pacific Islands Ocean Observing System NetCDF subset.

Write a private terrain.seafloor fragment for the island guide. The colors
are designed for the screen; the output deliberately lacks depth readings.
"""

import argparse
import base64
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.io import netcdf_file
from scipy.ndimage import gaussian_filter


def shade(depth, valid):
    # Normalized convolution avoids cliffs along the edges of survey gaps.
    # Combine slopes over three scales, lit from the NW like the land.
    def smooth(sigma):
        weight = gaussian_filter(valid.astype("f"), sigma)
        return gaussian_filter(depth, sigma) / np.maximum(weight, 1e-6)

    def light(heights, gain):
        dy, dx = np.gradient(heights, 55.6, 51.6)
        return np.tanh(-gain * (dx + dy))

    fine, middle, broad = (smooth(s) for s in (1.1, 4, 16))
    shadow = 0.44 * light(fine, 5) + 0.36 * light(middle, 4) + 0.20 * light(broad, 3)
    shadow += 0.24 * np.tanh((broad - fine) / (5 + 0.02 * fine))
    stops = [0, 10, 40, 120, 350, 1200, 2500, 4800]
    colors = [
        (120, 229, 202), (49, 207, 189), (8, 159, 169), (7, 115, 150),
        (6, 87, 133), (8, 63, 111), (7, 42, 85), (6, 25, 61),
    ]
    channels = [np.interp(fine, stops, values) for values in zip(*colors)]
    rgb = np.stack(channels, axis=-1)
    rgb += shadow[:, :, None] * np.array([27, 63, 58])
    # Preserve holes and taper the relief at the edge of the crop.
    h, w = depth.shape
    y, x = np.ogrid[:h, :w]
    edge = np.minimum(np.minimum(y, h - 1 - y), np.minimum(x, w - 1 - x))
    alpha = 255 * np.minimum(edge / 140, 1) * valid
    return Image.fromarray(np.dstack((rgb, alpha)).clip(0, 255).astype("uint8"))


def subset(path):
    with netcdf_file(path, mmap=False) as nc:
        if nc.id != b"hmrg_bathy_50m_mhi" or nc.product_version != b"21":
            raise ValueError("Expected HMRG 50 m bathymetry, edition 21")
        lat, lon, z = (nc.variables[name] for name in ("latitude", "longitude", "z"))
        if (z.units != b"meters" or z.dimensions != ("latitude", "longitude")
                or z.shape != (1801, 2001)
                or not np.allclose(lat.data, np.linspace(21.6, 22.5, 1801), atol=1e-7, rtol=0)
                or not np.allclose(lon.data, np.linspace(-160.05, -159.05, 2001), atol=1e-7, rtol=0)):
            raise ValueError("Unexpected coordinates or units")
        depth = -z.data[::-1].astype("f")
        good = np.isfinite(depth) & (depth > 0) & (depth < 6200) & (depth != -z._FillValue)
        if good.mean() < 0.7:
            raise ValueError("Incomplete survey")
        image = shade(np.where(good, depth, 0), good)
        buf = io.BytesIO()
        image.save(buf, format="WEBP", quality=91, method=6)
        # The guide's equirectangular projection. Grid coordinates mark
        # pixel centers; extend by half a sample for the image bounds.
        return dict(x=round((lon.data[0] + 159.88 - .00025) * 730, 5),
                    y=round((22.36 - lat.data[-1] - .00025) * 788, 5),
                    width=z.shape[1] * .0005 * 730, height=z.shape[0] * .0005 * 788,
                    data=base64.b64encode(buf.getvalue()).decode("ascii"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    payload = subset(args.input)
    with args.output.open("x", encoding="utf-8") as output:
        json.dump(payload, output, separators=(",", ":"))
