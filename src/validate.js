// Stability Image Ultra does not have numeric dimension constraints —
// aspect ratio is selected from a fixed enum and validated in args.js.
// This module is retained for future cross-field validation needs.

/**
 * Validate cross-field argument constraints for Stability Image Ultra.
 * Currently a no-op; aspect ratio enum validation is handled in parseCliArgs.
 *
 * @param {object} _args - Parsed CLI arguments (unused)
 */
export function validateArgs(_args) {
  // No cross-field constraints at this time.
}
