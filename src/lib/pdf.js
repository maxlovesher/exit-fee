// Reads PDF text in the browser. The file itself never leaves the device.

const MAX_BYTES = 15 * 1024 * 1024;

export async function readPdf(file) {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    throw new Error('That file is not a PDF. Choose a PDF, or paste the text instead.');
  }
  if (file.size > MAX_BYTES) throw new Error('That PDF is over 15 MB. Paste the text instead.');

  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n += 1) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      pages.push(items.map((it) => (it.str ?? '') + (it.hasEOL ? '\n' : '')).join(''));
    }
    const text = pages.join('\n\n').trim();
    if (text.length < 80) {
      throw new Error('This PDF has no readable text, so it is probably a scan. Paste the text instead.');
    }
    return text;
  } catch (err) {
    if (err?.name === 'PasswordException') {
      throw new Error('This PDF is locked with a password. Unlock it first, or paste the text.');
    }
    if (err?.name === 'InvalidPDFException') {
      throw new Error('This PDF could not be opened. Paste the text instead.');
    }
    throw err;
  } finally {
    task.destroy();
  }
}
