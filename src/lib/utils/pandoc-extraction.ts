/**
 * Pandoc-based DOC/DOCX to Markdown extraction utility for RAGBox
 *
 * Standalone primitive — NOT wired into upload-processor.ts yet.
 * Converts .docx and .doc files to markdown via the Pandoc CLI.
 *
 * .docx support: works with Pandoc alone.
 * .doc support: best-effort — depends on host having additional converters
 *   (e.g. AbiWord or LibreOffice) alongside Pandoc. Will throw a clear
 *   error if conversion fails on the host.
 */

import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { randomUUID } from 'crypto';

const ALLOWED_EXTENSIONS = ['.docx', '.doc'];

function validateExtension(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    throw new Error(
      `Unsupported file extension "${ext}" for Pandoc extraction. ` +
      `Only ${ALLOWED_EXTENSIONS.join(', ')} are allowed.`
    );
  }
  return ext;
}

function pandocFormatForExtension(ext: string): string {
  return ext === '.docx' ? 'docx' : 'doc';
}

/**
 * Check whether Pandoc is callable on the host.
 * Returns true if `pandoc --version` exits with code 0, false otherwise.
 */
export async function isPandocAvailable(): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    execFile('pandoc', ['--version'], { timeout: 5000 }, (error) => {
      resolve(!error);
    });
  });
}

/**
 * Convert a DOCX or DOC buffer to Markdown using Pandoc.
 *
 * @param buffer     - Raw file bytes
 * @param originalName - Original filename including extension (used to determine format)
 * @returns Markdown string extracted by Pandoc
 * @throws Error if extension is unsupported, Pandoc fails, or output is empty
 */
export async function extractMarkdownFromWordWithPandoc(
  buffer: Buffer,
  originalName: string
): Promise<string> {
  const ext = validateExtension(originalName);
  const format = pandocFormatForExtension(ext);

  const tmpDir = os.tmpdir();
  const id = randomUUID();
  const inputPath = path.join(tmpDir, `pandoc-input-${id}${ext}`);
  const outputPath = path.join(tmpDir, `pandoc-output-${id}.md`);

  try {
    await fs.writeFile(inputPath, buffer);

    await new Promise<void>((resolve, reject) => {
      execFile(
        'pandoc',
        ['-f', format, '-t', 'markdown', '--wrap=none', inputPath, '-o', outputPath],
        { timeout: 60_000, encoding: 'utf-8' },
        (error, _stdout, stderr) => {
          if (error) {
            const detail = stderr?.trim() || error.message;
            reject(
              new Error(
                `Pandoc conversion failed for "${originalName}": ${detail}`
              )
            );
          } else {
            resolve();
          }
        }
      );
    });

    const markdown = await fs.readFile(outputPath, 'utf-8');

    if (!markdown.trim()) {
      throw new Error(
        `Pandoc produced empty output for "${originalName}". The file may be empty or unsupported.`
      );
    }

    return markdown.trim();
  } finally {
    await fs.unlink(inputPath).catch(() => {});
    await fs.unlink(outputPath).catch(() => {});
  }
}
