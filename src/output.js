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
 * Write image buffers as PNG files to the output directory.
 * Creates the directory if it does not exist.
 *
 * @param {Buffer[]} images - PNG image buffers
 * @param {string} outputDir - Target directory path
 * @param {string} timestamp - Timestamp string (YYYYMMDDTHHMMSS)
 * @returns {Promise<string[]>} Absolute paths of written files
 */
export async function writeImages(images, outputDir, timestamp) {
  // Create output directory (no-op if it already exists)
  try {
    await fs.mkdir(outputDir, { recursive: true });
  } catch (err) {
    throw new Error(`Could not create output directory: ${outputDir}`);
  }

  // Validate that the path is a directory
  let stat;
  try {
    stat = await fs.stat(outputDir);
  } catch (err) {
    throw new Error(`Could not create output directory: ${outputDir}`);
  }

  if (!stat.isDirectory()) {
    throw new Error(`Output path exists but is not a directory: ${outputDir}`);
  }

  // Validate that the directory is writable
  try {
    await fs.access(outputDir, fs.constants.W_OK);
  } catch (err) {
    throw new Error(`Output directory is not writable: ${outputDir}`);
  }

  // Write each buffer as a PNG file
  const absolutePaths = [];

  for (let index = 0; index < images.length; index++) {
    const filename = `${timestamp}-${index}.png`;
    const filePath = path.join(outputDir, filename);
    const absolutePath = path.resolve(filePath);

    try {
      await fs.writeFile(filePath, images[index]);
    } catch (err) {
      throw new Error(`Failed to write image file ${absolutePath}: ${err.message}`);
    }

    absolutePaths.push(absolutePath);
  }

  return absolutePaths;
}
