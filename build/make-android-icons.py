# Writes the Android icon from one drawing: vector layers for the launcher, plus SVG files to render as PNG.
# Usage: python build/make-android-icons.py  (then: npx electron build/render-android-icons.js)
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
OUT = os.path.join(ROOT, 'build', 'android-icon')


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf8', newline='\n') as f:
        f.write(text)


def rrect(x, y, w, h, r):
    return (f'M{x + r},{y}h{w - 2 * r}a{r},{r} 0,0 1,{r} {r}v{h - 2 * r}a{r},{r} 0,0 1,{-r} {r}'
            f'h{-(w - 2 * r)}a{r},{r} 0,0 1,{-r} {-r}v{-(h - 2 * r)}a{r},{r} 0,0 1,{r} {-r}z')


def circle(x, y, r):
    return f'M{x - r},{y}a{r},{r} 0,1 1,{2 * r} 0a{r},{r} 0,1 1,{-2 * r} 0z'


# The couch on a 108 x 108 canvas. Everything important stays inside the 66 unit safe circle.
BACK = rrect(35, 31, 38, 38, 10)
SEAT = rrect(34, 61, 40, 13, 5)
ARM_L = rrect(27, 51, 13, 24, 6.5)
ARM_R = rrect(68, 51, 13, 24, 6.5)
LEG_L = rrect(33, 73, 5, 6, 2)
LEG_R = rrect(70, 73, 5, 6, 2)
BUTTONS = [(54, 38.2, '#4C8DFF'), (45.8, 46.4, '#3FB950'), (62.2, 46.4, '#E5484D'), (54, 54.6, '#F5C542')]
R = 4.7

# (path, flat color or (top color, bottom color, top y, bottom y))
LAYERS = [
    (LEG_L, '#2A1466'), (LEG_R, '#2A1466'),
    (BACK, ('#EDE5FF', '#C7B2FF', 31, 69)),
    (SEAT, ('#FFFFFF', '#E2D6FF', 61, 74)),
    (ARM_L, ('#FFFFFF', '#D8C8FF', 51, 75)), (ARM_R, ('#FFFFFF', '#D8C8FF', 51, 75)),
]
for bx, by, color in BUTTONS:
    LAYERS.append((circle(bx, by, R), color))
    LAYERS.append((circle(bx - 1.4, by - 1.5, 1.2), '#80FFFFFF'))

HEAD = ('<vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt"\n'
        '    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n')


def vec(path, fill):
    if isinstance(fill, str):
        return f'    <path android:fillColor="{fill}" android:pathData="{path}"/>\n'
    a, b, y1, y2 = fill
    return (f'    <path android:pathData="{path}"><aapt:attr name="android:fillColor"><gradient android:type="linear" '
            f'android:startX="0" android:startY="{y1}" android:endX="0" android:endY="{y2}" '
            f'android:startColor="{a}" android:endColor="{b}"/></aapt:attr></path>\n')


write(f'{RES}/drawable/ic_launcher_foreground.xml', HEAD + ''.join(vec(p, f) for p, f in LAYERS) + '</vector>\n')
write(f'{RES}/drawable/ic_launcher_background.xml', HEAD
      + '    <path android:pathData="M0,0h108v108h-108z"><aapt:attr name="android:fillColor"><gradient android:type="linear" '
        'android:startX="0" android:startY="0" android:endX="108" android:endY="108" '
        'android:startColor="#9B6BFF" android:centerColor="#6D35E0" android:endColor="#2F1578"/></aapt:attr></path>\n'
      + vec(circle(34, 26, 46), '#1FFFFFFF') + '</vector>\n')
# One-color version for Android 13 themed icons: the couch outline with holes for the buttons.
holes = ''.join(circle(x, y, R) for x, y, _ in BUTTONS)
write(f'{RES}/drawable/ic_launcher_monochrome.xml', HEAD
      + f'    <path android:fillColor="#FFFFFF" android:fillType="evenOdd" android:pathData="{BACK}{holes}"/>\n'
      + ''.join(vec(p, '#FFFFFF') for p in (SEAT, ARM_L, ARM_R, LEG_L, LEG_R)) + '</vector>\n')
write(f'{RES}/mipmap-anydpi-v26/ic_launcher.xml',
      '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
      '    <background android:drawable="@drawable/ic_launcher_background"/>\n'
      '    <foreground android:drawable="@drawable/ic_launcher_foreground"/>\n'
      '    <monochrome android:drawable="@drawable/ic_launcher_monochrome"/>\n</adaptive-icon>\n')


def svg_layers():
    out, defs = '', ''
    for i, (p, f) in enumerate(LAYERS):
        if isinstance(f, tuple):
            defs += f'<linearGradient id="g{i}" gradientUnits="userSpaceOnUse" x1="0" y1="{f[2]}" x2="0" y2="{f[3]}"><stop stop-color="{f[0]}"/><stop offset="1" stop-color="{f[1]}"/></linearGradient>'
            f = f'url(#g{i})'
        elif len(f) == 9:
            f = f'#{f[3:]}" fill-opacity=".5'
        out += f'<path d="{p}" fill="{f}"/>'
    return defs, out


defs, couch = svg_layers()
BG = '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#9B6BFF"/><stop offset=".5" stop-color="#6D35E0"/><stop offset="1" stop-color="#2F1578"/></linearGradient>'
write(f'{OUT}/icon.svg', f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72"><defs>{BG}{defs}<clipPath id="c"><rect x="19" y="19" width="70" height="70" rx="17"/></clipPath></defs>'
      f'<g clip-path="url(#c)"><rect x="19" y="19" width="70" height="70" fill="url(#bg)"/><circle cx="34" cy="26" r="46" fill="#fff" fill-opacity=".12"/></g>{couch}</svg>')
stars = ''.join(f'<rect x="{x}" y="{y}" width="{s}" height="{s}" fill="#fff" fill-opacity="{o}"/>' for x, y, s, o in
                [(22, 24, 2, .5), (128, 18, 2, .35), (176, 40, 3, .3), (238, 22, 2, .55), (296, 34, 3, .4), (290, 150, 2, .45), (210, 158, 3, .3), (150, 146, 2, .4), (16, 140, 3, .3), (262, 60, 2, .3)])
write(f'{OUT}/banner.svg', f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs>{BG}{defs}</defs>'
      f'<rect width="320" height="180" fill="url(#bg)"/><circle cx="72" cy="50" r="120" fill="#fff" fill-opacity=".1"/>{stars}'
      f'<g transform="translate(-26 -10.5) scale(1.85)"><ellipse cx="54" cy="79.5" rx="27" ry="2.6" fill="#12062f" fill-opacity=".4"/>{couch}</g>'
      '<g font-family="Segoe UI, Arial, sans-serif" font-weight="800" font-size="42" fill="#fff" letter-spacing="-1">'
      '<text x="146" y="86">Pixel</text><text x="146" y="126" fill="#F5C542">Couch</text></g></svg>')
print('icon files written')
