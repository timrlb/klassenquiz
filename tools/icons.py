"""Renders tools/icon.svg (1024 px, full-bleed; iOS/Android round the corners) to the PNG app icons in the repository root."""
import asyncio, pathlib
from PIL import Image
from playwright.async_api import async_playwright
root = pathlib.Path(__file__).resolve().parent.parent

async def render(svg, png):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1024, 'height': 1024})
        await pg.goto(svg.as_uri()); await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(png)); await b.close()

big = root / 'icon-1024.png'
asyncio.run(render(root / 'tools' / 'icon.svg', big))
im = Image.open(big).convert('RGB')
for name, size in [('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)]:
    im.resize((size, size), Image.LANCZOS).save(root / name, optimize=True)
big.unlink()
print('icons ok')
