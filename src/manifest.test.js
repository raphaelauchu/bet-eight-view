const fs = require('fs');
const path = require('path');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'manifest.json'), 'utf8'));

function stripQuery(src) {
  return src.split('?')[0];
}

test('every icon entry in manifest.json points to a file that exists in public/', () => {
  expect(manifest.icons.length).toBeGreaterThan(0);
  manifest.icons.forEach(icon => {
    const filePath = path.join(PUBLIC_DIR, stripQuery(icon.src));
    expect(fs.existsSync(filePath)).toBe(true);
  });
});

test('manifest has a distinct 512x512 "any" icon and a distinct "maskable" icon', () => {
  const any512 = manifest.icons.find(icon => icon.sizes === '512x512' && icon.purpose === 'any');
  const maskable = manifest.icons.find(icon => icon.purpose === 'maskable');

  expect(any512).toBeTruthy();
  expect(maskable).toBeTruthy();
  expect(stripQuery(any512.src)).not.toBe(stripQuery(maskable.src));

  // Never mix "any" and "maskable" purposes on the same icon entry.
  manifest.icons.forEach(icon => {
    if (icon.purpose) {
      expect(icon.purpose.split(' ')).not.toEqual(expect.arrayContaining(['any', 'maskable']));
    }
  });
});

test('index.html references icon files that exist in public/', () => {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  const hrefs = [...html.matchAll(/rel="(?:icon|apple-touch-icon)"[^>]*href="%PUBLIC_URL%\/([^"]+)"/g)].map(
    m => m[1]
  );
  expect(hrefs.length).toBeGreaterThan(0);
  hrefs.forEach(href => {
    const filePath = path.join(PUBLIC_DIR, stripQuery(href));
    expect(fs.existsSync(filePath)).toBe(true);
  });
});
