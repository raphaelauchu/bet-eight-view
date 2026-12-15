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

test('manifest has distinct 512x512 and 1024x1024 "any" icons, and no "maskable" entry', () => {
  const any512 = manifest.icons.find(icon => icon.sizes === '512x512' && icon.purpose === 'any');
  const any1024 = manifest.icons.find(icon => icon.sizes === '1024x1024' && icon.purpose === 'any');

  expect(any512).toBeTruthy();
  expect(any1024).toBeTruthy();
  expect(stripQuery(any512.src)).not.toBe(stripQuery(any1024.src));

  // Chrome macOS picks a "maskable" icon over the rounded "any" ones, bringing back the
  // full-bleed black square with square corners at the Launchpad -- keep it out of the manifest.
  const maskable = manifest.icons.find(icon => (icon.purpose || '').split(' ').includes('maskable'));
  expect(maskable).toBeUndefined();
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
