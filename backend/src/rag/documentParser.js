const { PDFParse } = require('pdf-parse');
const mammoth = require('mammoth');

async function extractText(buffer, mimeType, fileName) {
  if (mimeType === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf')) {
    const parser = new PDFParse({ data: buffer });
    try {
      const parsed = await parser.getText();
      return parsed.text || '';
    } finally {
      await parser.destroy();
    }
  }
  if (mimeType.includes('word') || fileName.toLowerCase().endsWith('.docx')) {
    const parsed = await mammoth.extractRawText({ buffer });
    return parsed.value || '';
  }
  return buffer.toString('utf8');
}

function chunkText(text, maxChars = 1400, overlap = 150) {
  const clean = text.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim();
  const chunks = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + maxChars, clean.length);
    if (end < clean.length) {
      const breakAt = clean.lastIndexOf('\n', end);
      if (breakAt > start + maxChars * 0.6) end = breakAt;
    }
    chunks.push(clean.slice(start, end).trim());
    start = Math.max(end - overlap, end);
  }
  return chunks.filter(Boolean);
}

module.exports = { extractText, chunkText };
