/**
 * Cross-field validation of parsed arguments.
 * Throws Error with message for any violated constraint.
 *
 * Checks are applied in this order:
 *   1. Each dimension is a positive integer divisible by 16
 *   2. Each dimension is in range 320–4096 inclusive
 *   3. max(width, height) / min(width, height) <= 4 (aspect ratio)
 *   4. width * height <= 4,194,304 (pixel budget)
 *
 * @param {{ width: number, height: number }} args
 */
export function validateDimensions({ width, height }) {
  // 1. Each value must be a positive integer divisible by 16
  if (!Number.isInteger(width) || width <= 0 || width % 16 !== 0) {
    throw new Error('--width/--height must be a positive integer divisible by 16');
  }
  if (!Number.isInteger(height) || height <= 0 || height % 16 !== 0) {
    throw new Error('--width/--height must be a positive integer divisible by 16');
  }

  // 2. Each value must be in range 320–4096 inclusive
  if (width < 320 || width > 4096) {
    throw new Error('--width/--height must be between 320 and 4096 pixels');
  }
  if (height < 320 || height > 4096) {
    throw new Error('--width/--height must be between 320 and 4096 pixels');
  }

  // 3. Aspect ratio: max / min must not exceed 4
  const larger = Math.max(width, height);
  const smaller = Math.min(width, height);
  if (larger / smaller > 4) {
    throw new Error('Aspect ratio exceeds maximum allowed 4:1 ratio');
  }

  // 4. Pixel budget: width * height must not exceed 4,194,304
  if (width * height > 4_194_304) {
    throw new Error('Total pixel count exceeds the maximum of 4,194,304');
  }
}
