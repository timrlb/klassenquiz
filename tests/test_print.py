"""Printing the teacher key. Computers and Safari tabs use the browser's print dialog. In the iPad Home Screen app iOS ignores
window.print(), so "Drucken" makes an A4 PDF of the paper layout and opens the share sheet (which has "Drucken").
Checks the PDF itself (structure, page images, same page breaks as the browser's print, images, long entries) and the hints."""
import asyncio, base64, re, zlib
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check
SH = SHOTS + 'print_'
IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
STUBS = '''window.__shared = []; window.__reject = false; window.__printed = 0; window.print = () => { window.__printed++; };
  navigator.canShare = () => true;
  navigator.share = d => { window.__shared.push(d); return window.__reject ? Promise.reject(new DOMException('no tap', 'NotAllowedError')) : Promise.resolve(); };'''
errors = []

def read_pdf(data):
    """Structure of a PDF made by buildPdf(): xref offsets, page count and the decoded page images."""
    info = {'ok': data.startswith(b'%PDF-1.4') and data.rstrip().endswith(b'%%EOF'), 'images': []}
    xref = int(re.search(rb'startxref\n(\d+)', data).group(1))
    n = int(re.match(rb'xref\n0 (\d+)\n', data[xref:]).group(1))
    rows = data[xref:].split(b'\n')[2:2 + n]
    info['ok'] &= rows[0] == b'0000000000 65535 f ' and all(len(r) == 19 and data[int(r[:10]):].startswith(b'%d 0 obj' % i) for i, r in enumerate(rows) if i)
    info['pages'] = len(re.findall(rb'/Type /Page /', data))
    info['count'] = int(re.search(rb'/Type /Pages /Count (\d+)', data).group(1))
    for m in re.finditer(rb'/Width (\d+) /Height (\d+) /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /(\w+) /Length (\d+) >>\nstream\n', data):
        w, h, f, n = int(m.group(1)), int(m.group(2)), m.group(3), int(m.group(4))
        raw = data[m.end():m.end() + n]
        info['ok'] &= data[m.end() + n:m.end() + n + 10] == b'\nendstream'
        info['images'].append((w, h, f, zlib.decompress(raw) if f == b'FlateDecode' else raw))
    return info

async def shared_file(pg, i):
    f = await pg.evaluate('''async i => { const f = window.__shared[i].files[0], b = new Uint8Array(await f.arrayBuffer()); let s = '';
      for (let j = 0; j < b.length; j += 32768) s += String.fromCharCode.apply(null, b.subarray(j, j + 32768));
      return { name: f.name, type: f.type, b64: btoa(s) }; }''', i)
    f['data'] = base64.b64decode(f.pop('b64'))
    return f

async def open_key(pg):
    await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
    await pg.locator('.mitem', has_text='Lehrerschlüssel').click(); await pg.wait_for_timeout(250)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        async def page(ua=None, standalone=False):
            ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE', **({'user_agent': ua} if ua else {}))
            await ctx.add_init_script(STUBS + ("Object.defineProperty(navigator, 'standalone', { value: true });" if standalone else ''))
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
            pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
            await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")')
            return pg

        # computer and Safari tab on the iPad: the browser's print dialog, as before
        for label, ua in (('computer', None), ('iPad Safari tab', IPAD)):
            pg = await page(ua)
            await open_key(pg); await pg.click('#printBtn'); await pg.wait_for_timeout(300)
            check(errors, label + ': print dialog, no share sheet', await pg.evaluate('window.__printed') == 1 and await pg.evaluate('window.__shared.length') == 0)
            await pg.context.close()

        # Home Screen app on the iPad
        pg = await page(IPAD, standalone=True)
        await open_key(pg)
        native = await pg.pdf(format='A4', prefer_css_page_size=True)
        native_pages = len(re.findall(rb'/Type\s*/Page[^s]', native))
        await pg.wait_for_function('__cq.keyPdfReady()', timeout=60000)   # made in the background after opening (waited 2.5 s before D6, too short on a busy machine)
        await pg.click('#printBtn'); await pg.wait_for_timeout(200)
        check(errors, 'home screen app: no print dialog, share sheet right away with a hint', await pg.evaluate('window.__printed') == 0 and await pg.evaluate('window.__shared.length') == 1
              and 'Drucken' in await pg.inner_text('#toast'), await pg.inner_text('#toast'))
        f = await shared_file(pg, 0)
        check(errors, 'a PDF named after the quiz', f['type'] == 'application/pdf' and f['name'].startswith('Klassenquiz - Lösung - ') and f['name'].endswith('.pdf'), f['name'])
        pdf = read_pdf(f['data'])
        check(errors, 'PDF structure is valid (xref, streams, page tree)', pdf['ok'] and pdf['pages'] == pdf['count'] == len(pdf['images']) > 1, pdf['pages'], pdf['count'])
        check(errors, 'same page breaks as the browser print', pdf['pages'] == native_pages, pdf['pages'], native_pages)
        w, h, flt, px = pdf['images'][0]
        check(errors, 'A4 page images at 240 dpi, lossless', (w, h) == (1984, 2806) and flt == b'FlateDecode' and len(px) == w * h * 3, w, h, flt)
        check(errors, 'every page has content', all(len(i[3]) - i[3].count(b'\xff') > 20000 for i in pdf['images']))
        check(errors, 'indigo and green from the paper layout are there', re.search(rb'[\x30-\x60][\x30-\x50][\xc0-\xf0]', px) is not None and re.search(rb'[\x00-\x10][\x70-\x99][\x50-\x70]', px) is not None)
        check(errors, 'PDF title', 'Lösung'.encode('utf-16-be').hex().encode() in f['data'])
        for i, url in enumerate(await pg.evaluate('__cq.keyPages(1, cv => cv.toDataURL("image/png"))')):
            if i < 2: open(SH + '01_page%d.png' % (i + 1), 'wb').write(base64.b64decode(url.split(',')[1]))

        # an image, characters outside Latin-1 and an entry longer than a page; tapping before the PDF is ready
        await pg.click('#closeTeacher'); await pg.wait_for_timeout(300)
        await pg.evaluate('''() => { const c = document.createElement('canvas'); c.width = c.height = 80; const x = c.getContext('2d'); x.fillStyle = '#ff0000'; x.fillRect(0, 0, 80, 80);
          const it = __cq.quiz.categories[0].items; it[0].img = c.toDataURL('image/png'); it[0].q = 'H₂O, π ≈ 3,14 → 🧪 ' + it[0].q;
          it[1].a = Array.from({ length: 140 }, (_, i) => 'Zeile ' + (i + 1) + ' der langen Lösung').join('\\n'); }''')
        await open_key(pg); await pg.click('#printBtn')
        check(errors, 'tap before the PDF is ready: says it is being prepared', 'vorbereitet' in await pg.inner_text('#toast'), await pg.inner_text('#toast'))
        await pg.wait_for_function('window.__shared.length === 2', timeout=30000)
        long = read_pdf((await shared_file(pg, 1))['data'])
        check(errors, 'then the share sheet opens with the new PDF', long['ok'] and long['pages'] > pdf['pages'], long['pages'])
        check(errors, 'the question image is drawn', b'\xff\x00\x00' * 3 in long['images'][0][3])
        shots = await pg.evaluate('__cq.keyPages(1, cv => cv.toDataURL("image/png"))')
        for i in range(min(3, len(shots))): open(SH + '02_long%d.png' % (i + 1), 'wb').write(base64.b64decode(shots[i].split(',')[1]))
        await pg.click('#printBtn'); await pg.wait_for_timeout(200)
        check(errors, 'second tap reuses the ready PDF', await pg.evaluate('window.__shared.length') == 3)

        # iOS refuses the share sheet when the PDF took too long after the tap: ask for one more tap
        await pg.click('#closeTeacher'); await pg.wait_for_timeout(300)
        await pg.evaluate('__cq.quiz.categories[1].items[0].q += " (geändert)"; window.__reject = true')
        await open_key(pg); await pg.click('#printBtn')
        await pg.wait_for_function('window.__shared.length === 4', timeout=30000); await pg.wait_for_timeout(200)
        check(errors, 'refused share sheet: asks to tap once more', 'noch einmal' in await pg.inner_text('#toast'), await pg.inner_text('#toast'))
        await b.close()
    print('errors', errors)

asyncio.run(main())
