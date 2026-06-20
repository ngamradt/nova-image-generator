import { parseArgs } from 'node:util';

// Valid enum values
const VALID_QUALITY = ['standard', 'premium'];
const VALID_STYLES = [
  '3D_ANIMATED_FAMILY_FILM',
  'DESIGN_SKETCH',
  'FLAT_VECTOR_ILLUSTRATION',
  'GRAPHIC_NOVEL_ILLUSTRATION',
  'MAXIMALISM',
  'MIDCENTURY_RETRO',
  'PHOTOREALISM',
  'SOFT_DIGITAL_PAINTING',
];

// AWS region pattern: lowercase letters/digits separated by hyphens
const REGION_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/;

const USAGE = `Usage: nova-image-generator [options] <prompt-file>

Generate images using Amazon Nova Canvas via AWS Bedrock.

Arguments:
  <prompt-file>              Path to a Markdown file containing the image prompt (required)

Options:
  -o, --output-dir <dir>     Directory to write generated images (default: ./output)
  --width <pixels>           Image width in pixels (default: 2048, range: 320-4096)
  --height <pixels>          Image height in pixels (default: 2048, range: 320-4096)
  --quality <value>          Generation quality: standard or premium (default: premium)
  --cfg-scale <value>        Prompt adherence scale 1.1-10.0 (default: 6.5)
  --seed <integer>           Seed for reproducibility, 0-2,147,483,646 (default: random)
  --style <preset>           Visual style preset (optional, no default)
                             Valid values: ${VALID_STYLES.join(', ')}
  -n, --negative-prompt <text>  Elements to exclude from the image (max 1024 chars)
  -c, --count <integer>      Number of images to generate, 1-5 (default: 1)
  --region <region>          AWS region for Bedrock API (default: us-east-1)
  --profile <name>           AWS credentials profile name from ~/.aws/credentials (optional)
  -h, --help                 Show this help message and exit
`;

/**
 * Returns a random seed integer in the valid Nova Canvas range [0, 2,147,483,646].
 *
 * @returns {number}
 */
export function randomSeed() {
  return Math.floor(Math.random() * 2_147_483_647);
}

/**
 * Parse and coerce CLI arguments from process.argv (or a supplied argv array).
 * Throws an Error with a human-readable message for any invalid argument.
 *
 * @param {string[]} [argv=process.argv]
 * @returns {{
 *   promptFile: string,
 *   outputDir: string,
 *   width: number,
 *   height: number,
 *   quality: 'standard' | 'premium',
 *   cfgScale: number,
 *   seed: number | null,
 *   style: string | null,
 *   negativePrompt: string | null,
 *   count: number,
 *   region: string,
 * }}
 */
export function parseCliArgs(argv = process.argv) {
  const { values, positionals } = parseArgs({
    args: argv.slice(2),
    allowPositionals: true,
    options: {
      'output-dir': { type: 'string', short: 'o' },
      'width':       { type: 'string' },
      'height':      { type: 'string' },
      'quality':     { type: 'string' },
      'cfg-scale':   { type: 'string' },
      'seed':        { type: 'string' },
      'style':       { type: 'string' },
      'negative-prompt': { type: 'string', short: 'n' },
      'count':       { type: 'string', short: 'c' },
      'region':      { type: 'string' },
      'profile':     { type: 'string' },
      'help':        { type: 'boolean', short: 'h', default: false },
    },
  });

  // --help takes precedence over everything else
  if (values.help) {
    process.stdout.write(USAGE);
    process.exit(0);
  }

  // --- positional: promptFile ---
  if (positionals.length === 0) {
    throw new Error('A prompt Markdown file path is required');
  }
  const promptFile = positionals[0];

  // --- --output-dir ---
  const outputDir = values['output-dir'] ?? 'output';

  // --- --width ---
  let width = 2048;
  if (values.width !== undefined) {
    const raw = Number(values.width);
    if (!Number.isInteger(raw) || raw <= 0) {
      throw new Error('--width must be a positive integer divisible by 16');
    }
    width = raw;
  }

  // --- --height ---
  let height = 2048;
  if (values.height !== undefined) {
    const raw = Number(values.height);
    if (!Number.isInteger(raw) || raw <= 0) {
      throw new Error('--height must be a positive integer divisible by 16');
    }
    height = raw;
  }

  // --- --quality ---
  const quality = values.quality ?? 'premium';
  if (!VALID_QUALITY.includes(quality)) {
    throw new Error(`--quality must be one of: ${VALID_QUALITY.join(', ')}`);
  }

  // --- --cfg-scale ---
  let cfgScale = 6.5;
  if (values['cfg-scale'] !== undefined) {
    const raw = Number(values['cfg-scale']);
    if (Number.isNaN(raw)) {
      throw new Error('--cfg-scale must be a number');
    }
    if (raw < 1.1 || raw > 10.0) {
      throw new Error('--cfg-scale must be between 1.1 and 10.0');
    }
    cfgScale = raw;
  }

  // --- --seed ---
  let seed = null;
  if (values.seed !== undefined) {
    const raw = Number(values.seed);
    if (!Number.isInteger(raw) || raw < 0 || raw > 2_147_483_646) {
      throw new Error('--seed must be an integer between 0 and 2,147,483,646');
    }
    seed = raw;
  }

  // --- --style ---
  const style = values.style ?? null;
  if (style !== null && !VALID_STYLES.includes(style)) {
    throw new Error(
      `--style must be one of: ${VALID_STYLES.join(', ')}`
    );
  }

  // --- --negative-prompt ---
  const negativePrompt = values['negative-prompt'] ?? null;
  if (negativePrompt !== null) {
    if (negativePrompt.trim().length === 0) {
      throw new Error('--negative-prompt must be non-empty');
    }
    if (negativePrompt.length > 1024) {
      throw new Error('--negative-prompt must not exceed 1024 characters');
    }
  }

  // --- --count ---
  let count = 1;
  if (values.count !== undefined) {
    const raw = Number(values.count);
    if (!Number.isInteger(raw) || raw < 1 || raw > 5) {
      throw new Error('--count must be an integer between 1 and 5');
    }
    count = raw;
  }

  // --- --region ---
  const region = values.region ?? 'us-east-1';
  if (!REGION_PATTERN.test(region)) {
    throw new Error(
      '--region must be a valid AWS region format (e.g. us-east-1)'
    );
  }

  // --- --profile ---
  const profile = values.profile ?? null;

  return {
    promptFile,
    outputDir,
    width,
    height,
    quality,
    cfgScale,
    seed,
    style,
    negativePrompt,
    count,
    region,
    profile,
  };
}
