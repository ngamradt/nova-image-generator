import fs from 'fs/promises';
import path from 'path';

/**
 * Format the current time as YYYYMMDDTHHMMSS.
 *
 * @returns {string} Timestamp string, e.g. "20240101T120000"
 */
export function formatTimestamp() {
  return new Date().toISOString()
    .replace(/[-:]/g, '')
    .replace(/\..+/, '');
}

/**
 * Write an image buffer to the output directory.
 * Creates the directory if it does not exist.
 *
 * @param {Buffer} image - Image buffer (PNG or JPEG)
 * @param {string} outputDir - Target directory path
 * @param {string} timestamp - Timestamp string (YYYYMMDDTHHMMSS)
 * @param {string} [ext='png'] - File extension without leading dot
 * @returns {Promise<string>} Absolute path of the written file
 */
export async function writeImage(image, outputDir, timestamp, ext = 'png') {
  // Create output directory (no-op if it already exists)
  try {
    await fs.mkdir(outputDir, { recursive: true });
  } catch {
    throw new Error(`Could not create output directory: ${outputDir}`);
  }

  // Validate that the path is a directory
  let stat;
  try {
    stat = await fs.stat(outputDir);
  } catch {
    throw new Error(`Could not create output directory: ${outputDir}`);
  }

  if (!stat.isDirectory()) {
    throw new Error(`Output path exists but is not a directory: ${outputDir}`);
  }

  // Validate that the directory is writable
  try {
    await fs.access(outputDir, fs.constants.W_OK);
  } catch {
    throw new Error(`Output directory is not writable: ${outputDir}`);
  }

  const filename = `${timestamp}.${ext}`;
  const filePath = path.join(outputDir, filename);
  const absolutePath = path.resolve(filePath);

  try {
    await fs.writeFile(filePath, image);
  } catch (err) {
    throw new Error(`Failed to write image file ${absolutePath}: ${err.message}`);
  }

  return absolutePath;
}
