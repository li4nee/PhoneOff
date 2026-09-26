#!/usr/bin/env python3
"""Compose Play Store phone screenshots (1080x1920, 9:16) from raw device captures.

Capture each screen with the app running (adb exec-out screencap -p > store/raw/<name>.png),
then run:  python3 store/make_screenshots.py
Names: home, apppicker, active, blocking, settings, complete. Missing files are skipped.
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(ROOT, '..', 'android', 'app', 'src', 'main', 'assets', 'fonts')
SHOTS = [  # (file, headline, subline)
    ('home', 'Choose your time.', 'Leave your phone alone.'),
    ('apppicker', 'Pick the apps', 'that pull you away.'),
    ('active', 'A calm countdown.', 'Put the phone down.'),
    ('blocking', 'Clear about', 'what it can see.'),
    ('settings', 'Pomodoro, breaks,', 'themes. Your way.'),
    ('complete', 'Time is up.', 'Your phone is yours again.'),
]
W, H = 1080, 1920
BG = (6, 6, 6)
INK = (233, 231, 224)
MUTED = (140, 140, 135)


def font(name, size, wght=None):
    f = ImageFont.truetype(os.path.join(FONTS, name), size)
    if wght:
        try:
            f.set_variation_by_axes([wght])
        except Exception:
            pass
    return f


def rounded(im, r):
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), radius=r, fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


os.makedirs(os.path.join(ROOT, 'graphics', 'screenshots'), exist_ok=True)
n = 0
for i, (name, head, sub) in enumerate(SHOTS, 1):
    raw = os.path.join(ROOT, 'raw', name + '.png')
    if not os.path.exists(raw):
        print('skip (no raw capture):', name)
        continue
    shot = Image.open(raw).convert('RGB')
    # drop the status bar and nav bar so the screen reads as the app, not the phone
    top, bottom = int(shot.height * 0.045), int(shot.height * 0.955)
    shot = shot.crop((0, top, shot.width, bottom))
    w = 760
    shot = shot.resize((w, int(shot.height * w / shot.width)), Image.LANCZOS)
    canvas = Image.new('RGBA', (W, H), BG + (255,))
    d = ImageDraw.Draw(canvas)
    d.text((80, 118), head, font=font('SpaceGrotesk.ttf', 72, 500), fill=INK)
    d.text((80, 208), sub, font=font('SpaceGrotesk.ttf', 72, 500), fill=MUTED)
    x, y = (W - w) // 2, 360
    frame = rounded(shot, 44)
    # hairline edge
    ImageDraw.Draw(canvas).rounded_rectangle((x - 2, y - 2, x + w + 1, y + shot.height + 1), radius=46, outline=(60, 60, 58), width=2)
    canvas.alpha_composite(frame, (x, y))
    canvas = canvas.crop((0, 0, W, H)).convert('RGB')
    out = os.path.join(ROOT, 'graphics', 'screenshots', f'{i:02d}-{name}.png')
    canvas.save(out)
    print('wrote', os.path.relpath(out, ROOT))
    n += 1
print(n, 'screenshots (Play needs 2 to 8)')
