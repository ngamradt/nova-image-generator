import { readFile } from 'fs/promises';

// Stability Image Ultra supports up to 10,000 characters for the prompt
const PROMPT_MAX_LENGTH = 10_000;

/**
 * Read a Markdown file, strip syntax, and return plain-text prompt.
 * Throws an Error for missing file, empty file, or empty post-strip content.
 * Prints a warning to stderr and truncates if the result exceeds 10,000 chars.
 *
 * @param {string} filePath - Absolute or relative path to the .md file
 * @returns {Promise<string>} Validated plain-text prompt (≤ 10,000 chars)
 */
export async function loadPrompt(filePath) {
  // 1. Read file — throw descriptive error if not found
  let content;
  try {
    content = await readFile(filePath, 'utf8');
  } catch {
    throw new Error(`File not found: ${filePath}`);
  }

  // 2. Throw if file content is empty or whitespace-only
  if (content.trim().length === 0) {
    throw new Error(`Prompt file contains no content: ${filePath}`);
  }

  // 3. Apply regex stripping pipeline in exact order
  let text = content;

  // 3.1 Remove fenced code blocks (triple backtick fences, including content)
  text = text.replace(/```[\s\S]*?```/g, '');

  // 3.2 Remove inline code (single backtick spans)
  text = text.replace(/`[^`]*`/g, '');

  // 3.3 Remove headings (lines starting with #)
  text = text.replace(/^#{1,6}[^\n]*/gm, '');

  // 3.4 Remove horizontal rules (lines that are ---, ***, or ___)
  text = text.replace(/^[ \t]*(---|\*\*\*|___)[  \t]*$/gm, '');

  // 3.5 Remove blockquotes (lines starting with >)
  text = text.replace(/^>[ \t]?[^\n]*/gm, '');

  // 3.6 Remove bold (**text** and __text__)
  text = text.replace(/\*\*([^*]*)\*\*/g, '$1');
  text = text.replace(/__([^_]*)__/g, '$1');

  // 3.7 Remove italic (*text* and _text_) — single * or _ only
  text = text.replace(/\*([^*]+)\*/g, '$1');
  text = text.replace(/_([^_]+)_/g, '$1');

  // 3.8 Collapse multiple consecutive blank lines into a single newline
  text = text.replace(/\n{3,}/g, '\n\n');

  // 3.9 Trim
  text = text.trim();

  // 4. Throw if post-strip content is empty or whitespace-only
  if (text.length === 0) {
    throw new Error('No usable prompt content found after stripping Markdown syntax');
  }

  // 5. Truncate with warning if over the model's limit
  if (text.length > PROMPT_MAX_LENGTH) {
    process.stderr.write(`Warning: Prompt was truncated to ${PROMPT_MAX_LENGTH} characters\n`);
    text = text.slice(0, PROMPT_MAX_LENGTH);
  }

  return text;
}
