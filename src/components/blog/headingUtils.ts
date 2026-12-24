export function extractHeadings(markdown: string): { text: string; level: number; id: string }[] {
  const lines = markdown.split('\n');
  return lines
    .filter((line) => /^#{2,3} /.test(line))
    .map((line) => {
      const level = line.startsWith('### ') ? 3 : 2;
      const text = line.replace(/^#{2,3} /, '').trim();
      const id = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      return { text, level, id };
    });
}
