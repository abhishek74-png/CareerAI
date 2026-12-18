const fs = require('fs');
const path = require('path');
const pdf = require('pdf-parse');
const mammoth = require('mammoth');

class ResumeParserService {
  /**
   * Clean extracted resume text while preserving section line breaks for ATS readability evaluation.
   */
  cleanExtractedText(rawText) {
    if (typeof rawText !== 'string') return '';
    return rawText
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  /**
   * Validate that extracted text contains meaningful readable content (not empty or image-only scanned PDF).
   */
  validateExtractedText(text, sourceLabel = 'resume') {
    const cleaned = this.cleanExtractedText(text);
    const nonWhitespaceLength = cleaned.replace(/\s+/g, '').length;
    const words = cleaned.split(/\s+/).filter(w => /[a-zA-Z0-9]{2,}/.test(w));

    if (!cleaned || nonWhitespaceLength < 40 || words.length < 6) {
      const err = new Error(
        `Could not extract readable text from ${sourceLabel}. If this is a scanned or image-only PDF, please upload a text-based PDF or DOCX resume.`
      );
      err.statusCode = 422;
      throw err;
    }

    return cleaned;
  }

  /**
   * Extract readable ASCII/UTF-16LE text runs from legacy binary .doc files.
   */
  extractLegacyDocText(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) return '';

    // Check if it is actually a DOCX ZIP file saved with .doc extension
    if (buffer[0] === 0x50 && buffer[1] === 0x4b) {
      return null; // Signal caller to try mammoth
    }

    const asciiRuns = [];
    const utf16Runs = [];

    // Extract contiguous printable ASCII sequences >= 4 chars
    const asciiText = buffer.toString('latin1');
    const asciiMatches = asciiText.match(/[\x20-\x7E\n\r\t]{4,}/g) || [];
    for (const chunk of asciiMatches) {
      const trimmed = chunk.trim();
      // Filter obvious binary/OLE header noise
      if (
        trimmed.length >= 4 &&
        /[a-zA-Z]{2,}/.test(trimmed) &&
        !trimmed.includes('Root Entry') &&
        !trimmed.includes('WordDocument') &&
        !trimmed.includes('Microsoft Word') &&
        !trimmed.includes('Normal.dot')
      ) {
        asciiRuns.push(trimmed);
      }
    }

    // Extract UTF-16LE readable sequences
    const utf16Text = buffer.toString('utf16le');
    const utf16Matches = utf16Text.match(/[\x20-\x7E\n\r\t]{4,}/g) || [];
    for (const chunk of utf16Matches) {
      const trimmed = chunk.trim();
      if (
        trimmed.length >= 4 &&
        /[a-zA-Z]{2,}/.test(trimmed) &&
        !trimmed.includes('Root Entry') &&
        !trimmed.includes('WordDocument')
      ) {
        utf16Runs.push(trimmed);
      }
    }

    const combined = utf16Runs.join(' ').length > asciiRuns.join(' ').length
      ? utf16Runs.join('\n')
      : asciiRuns.join('\n');

    return combined;
  }

  /**
   * Extract and validate readable text directly from a Buffer (e.g. downloaded from Supabase Storage).
   */
  async extractTextFromBuffer(buffer, mimeType = '', fileName = '') {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      const err = new Error('Resume file buffer is empty or unreadable.');
      err.statusCode = 400;
      throw err;
    }

    const lowerMime = String(mimeType || '').toLowerCase();
    const lowerName = String(fileName || '').toLowerCase();
    const ext = path.extname(lowerName);

    let extracted = '';

    try {
      if (lowerMime === 'application/pdf' || ext === '.pdf' || buffer.subarray(0, 4).toString() === '%PDF') {
        const pdfData = await pdf(buffer);
        extracted = pdfData?.text || '';
      } else if (
        lowerMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        ext === '.docx'
      ) {
        const docxData = await mammoth.extractRawText({ buffer });
        extracted = docxData?.value || '';
      } else if (lowerMime === 'application/msword' || ext === '.doc') {
        const legacyText = this.extractLegacyDocText(buffer);
        if (legacyText === null) {
          const docxData = await mammoth.extractRawText({ buffer });
          extracted = docxData?.value || '';
        } else {
          extracted = legacyText;
        }
      } else if (lowerMime === 'text/plain' || ext === '.txt') {
        extracted = buffer.toString('utf8');
      } else {
        const err = new Error('Unsupported resume file format. Please upload a PDF, DOCX, DOC, or TXT document.');
        err.statusCode = 400;
        throw err;
      }
    } catch (error) {
      if (error.statusCode) throw error;
      const err = new Error(`Failed to extract text from resume (${fileName || 'document'}): ${error.message}`);
      err.statusCode = 422;
      throw err;
    }

    return this.validateExtractedText(extracted, fileName || 'the uploaded resume');
  }

  /**
   * Extract text from a local file path on disk (used by upload middleware route).
   */
  async extractText(filePath, mimeType = '') {
    if (!filePath || !fs.existsSync(filePath)) {
      const err = new Error('Uploaded file does not exist on disk.');
      err.statusCode = 404;
      throw err;
    }

    const fileBuffer = fs.readFileSync(filePath);
    return this.extractTextFromBuffer(fileBuffer, mimeType, path.basename(filePath));
  }
}

module.exports = new ResumeParserService();
