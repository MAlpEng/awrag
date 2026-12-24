import browser from 'webextension-polyfill';

/**
 * Laedt Manrope (Display) und Inter (Text) aus dist/fonts nach.
 *
 * Warum nicht @font-face im CSS: das Side Panel wird als <style> in die
 * besuchte Seite injiziert, dort wuerde eine relative url() gegen den
 * Seiten-Origin aufgeloest und ins Leere laufen. Die FontFace-API bekommt
 * dagegen die absolute chrome-extension://-URL aus runtime.getURL().
 *
 * Faellt der Load aus (Seiten-CSP, fehlende Datei), bleibt der System-Fallback
 * aus den Token-Stacks stehen - Layout und Lesbarkeit sind davon unabhaengig.
 */
let started = false;

const FACES: Array<{ family: string; file: string; weight: string }> = [
  { family: 'Manrope', file: 'fonts/manrope-latin-var.woff2', weight: '400 800' },
  { family: 'Inter', file: 'fonts/inter-latin-var.woff2', weight: '400 700' },
];

export const loadExtensionFonts = (): void => {
  if (started) return;
  if (typeof document === 'undefined' || !('fonts' in document) || typeof FontFace === 'undefined') return;
  started = true;

  // `document.fonts` ist in aelteren lib.dom-Fassungen ohne add()/delete()
  // typisiert; die Laufzeit (Chrome/Firefox) hat beides.
  const fontSet = document.fonts as unknown as {
    add(face: FontFace): void;
    delete(face: FontFace): void;
  };

  for (const { family, file, weight } of FACES) {
    try {
      const url = browser.runtime.getURL(file);
      const face = new FontFace(family, `url("${url}") format("woff2")`, {
        weight,
        style: 'normal',
        display: 'swap',
      });
      fontSet.add(face);
      void face.load().catch(() => {
        fontSet.delete(face);
      });
    } catch {
      // stiller Fallback auf den System-Stack
    }
  }
};
