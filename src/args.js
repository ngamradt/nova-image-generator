import { parseArgs } from 'node:util';

// Valid aspect ratios supported by Stability Image Ultra
const VALID_ASPECT_RATIOS = ['16:9', '1:1', '21:9', '2:3', '3:2', '4:5', '5:4', '9:16', '9:21'];

// Valid output formats
const VALID_OUTPUT_FORMATS = ['png', 'jpeg'];

// AWS region pattern: lowercase letters/digits separated by hyphens
const REGION_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/;

const USAGE = `Usage: nova-image-generator [options] <prompt-file>

Generate images using Stability Image Ultra via AWS Bedrock.

Arguments:
  <prompt-file>              Path to a Markdown file containing the image prompt (required)

Options:
  -o, --output-dir <dir>     Directory to write generated images (default: ./output)
  --aspect-ratio <ratio>     Aspect ratio of the generated image (default: 16:9)
                             Valid values: ${VALID_ASPECT_RATIOS.join(', ')}
  --output-format <format>   Output image format: png or jpeg (default: png)
  --seed <integer>           Seed for reproducibility, 0-4,294,967,295 (default: random)
  -n, --negative-prompt <text>  Elements to exclude from the image (max 10,000 chars)
  --region <region>          AWS region for Bedrock API (default: us-west-2)
  --profile <name>           AWS credentials profile name from ~/.aws/credentials (optional)
  -h, --help                 Show this help message and exit
`;

/**
 * Returns a random seed integer in the valid Stability Image Ultra range [0, 4,294,967,295].
 *
 * @returns {number}
 */
export function randomSeed() {
  return Math.floor(Math.random() * 4_294_967_296);
}

/**
 * Parse and coerce CLI arguments from process.argv (or a supplied argv array).
 * Throws an Error with a human-readable message for any invalid argument.
 *
 * @param {string[]} [argv=process.argv]
 * @returns {{
 *   promptFile: string,
 *   outputDir: string,
 *   aspectRatio: string,
 *   outputFormat: string,
 *   seed: number | null,
 *   negativePrompt: string | null,
 *   region: string,
 *   profile: string | null,
 * }}
 */
export function parseCliArgs(argv = process.argv) {
  const { values, positionals } = parseArgs({
    args: argv.slice(2),
    allowPositionals: true,
    options: {
      'output-dir':      { type: 'string', short: 'o' },
      'aspect-ratio':    { type: 'string' },
      'output-format':   { type: 'string' },
      'seed':            { type: 'string' },
      'negative-prompt': { type: 'string', short: 'n' },
      'region':          { type: 'string' },
      'profile':         { type: 'string' },
      'help':            { type: 'boolean', short: 'h', default: false },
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

  // --- --aspect-ratio ---
  const aspectRatio = values['aspect-ratio'] ?? '16:9';
  if (!VALID_ASPECT_RATIOS.includes(aspectRatio)) {
    throw new Error(
      `--aspect-ratio must be one of: ${VALID_ASPECT_RATIOS.join(', ')}`
    );
  }

  // --- --output-format ---
  const outputFormat = (values['output-format'] ?? 'png').toLowerCase();
  if (!VALID_OUTPUT_FORMATS.includes(outputFormat)) {
    throw new Error(
      `--output-format must be one of: ${VALID_OUTPUT_FORMATS.join(', ')}`
    );
  }

  // --- --seed ---
  // Pass 0 to use a random seed per the Stability API; we track null internally
  // to mean "not supplied" so we can print a resolved seed after generation.
  let seed = null;
  if (values.seed !== undefined) {
    const raw = Number(values.seed);
    if (!Number.isInteger(raw) || raw < 0 || raw > 4_294_967_295) {
      throw new Error('--seed must be an integer between 0 and 4,294,967,295');
    }
    seed = raw;
  }

  // --- --negative-prompt ---
  const negativePrompt = values['negative-prompt'] ?? null;
  if (negativePrompt !== null) {
    if (negativePrompt.trim().length === 0) {
      throw new Error('--negative-prompt must be non-empty');
    }
    if (negativePrompt.length > 10_000) {
      throw new Error('--negative-prompt must not exceed 10,000 characters');
    }
  }

  // --- --region ---
  const region = values.region ?? 'us-west-2';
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
    aspectRatio,
    outputFormat,
    seed,
    negativePrompt,
    region,
    profile,
  };
}
