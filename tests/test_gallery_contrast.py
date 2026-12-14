"""Dependency-free regression checks for the static art gallery's text colors."""
import json
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]


def luminance(color):
    channels = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in channels]
    return sum(v * w for v, w in zip(linear, (0.2126, 0.7152, 0.0722)))


def contrast(a, b):
    light, dark = sorted((luminance(a), luminance(b)), reverse=True)
    return (light + 0.05) / (dark + 0.05)


class GalleryContrastTest(unittest.TestCase):
    def test_small_text_matches_tokens_and_meets_aa(self):
        palette = json.loads((ROOT / "art/design-tokens.json").read_text(encoding="utf-8"))["palette"]
        html = (ROOT / "art/index.html").read_text(encoding="utf-8")
        css = re.search(r"<style>(.*?)</style>", html, re.S).group(1)
        paper = re.search(r":root\{[^}]*\bbackground:\s*(#[0-9a-fA-F]{6})\b", css).group(1)
        small = re.search(r"\bsmall\{[^}]*\bcolor:\s*(#[0-9a-fA-F]{6})\b", css).group(1)
        self.assertEqual(paper.upper(), palette["paper"].upper())
        self.assertEqual(small.upper(), palette["mutedText"].upper())
        self.assertGreaterEqual(contrast(small, paper), 4.5)

    def test_previous_color_fails_normal_text_threshold(self):
        self.assertLess(contrast("#60736A", "#F4E9D5"), 4.5)
        self.assertAlmostEqual(contrast("#60736A", "#F4E9D5"), 4.200084636, places=8)


if __name__ == "__main__":
    unittest.main()
