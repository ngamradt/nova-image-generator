# Design Document

## nova-image-generator

---

## Overview

`nova-image-generator` is a Node.js command-line tool that generates images by invoking the Amazon Nova Canvas model through the AWS Bedrock Runtime API. Users supply a Markdown file whose content becomes the generation prompt — this is the only required argument. All other options have sensible defaults chosen to produce the largest possible, highest-quality PNG output without further configuration. The CLI writes the resulting PNG image(s) to a local output directory and prints the file paths and used seed to stdout.

### Key Design Goals

- **Minimal dependencies**: leverage Node.js built-ins (`util.parseArgs`, `fs/promises`, `path`, `crypto`) for everything except the AWS SDK, which is unavoidable for Bedrock access.
- **Single responsibility modules**: each source file owns one concern — argument parsing, Markdown processing, validation, Bedrock invocation, and file I/O are separate modules.
- **Fail-fast validation**: all user inputs are validated before any AWS call is made, providing quick, clear error messages.
- **Reproducibility**: the seed used for generation is always printed so results can be recreated.

### Research Summary

**Nova Canvas API shape** (from AWS documentation):

The `InvokeModelCommand` request body for `amazon.nova-canvas-v1:0` is:

```json
{
  "taskType": "TEXT_IMAGE",
  "textToImageParams": {
    "text": "<prompt>",
    "negativeText": "<optional negative prompt>",
    "style": "<optional style preset>"
  },
  "imageGenerationConfig": {
    "width": 2048,
    "height": 2048,
    "quality": "premium",
    "cfgScale": 6.5,
    "seed": 12345,
    "numberOfImages": 1
  }
}
```

The response body contains an `images` array of Base64-encoded PNG strings. Optional fields (`negativeText`, `style`) must be omitted entirely when not supplied — passing `null` or `undefined` causes API errors.

**Node.js built-in argument parsing**: `util.parseArgs` (stable since Node.js 18) supports typed options (`string`, `boolean`), short aliases, and positional collection. It eliminates the need for `yargs`, `commander`, or `minimist`.

**Markdown stripping**: A small set of regex replacements handles all the Markdown syntax elements specified in the requirements (headings, bold, italic, inline code, fences, blockquotes, horizontal rules). No external Markdown library is needed.

---

## Architecture

The CLI follows a pipeline architecture with a clear linear flow:

```
stdin / filesystem
        │
        ▼
┌───────────────┐
│  src/index.js │  Entry point — orchestrates the pipeline
└───────┬───────┘
        │
        ▼
┌───────────────────┐
│  src/args.js      │  Parse & validate CLI arguments (util.parseArgs)
└───────┬───────────┘
        │
        ▼
┌───────────────────┐
│  src/prompt.js    │  Read Markdown file, strip syntax, validate prompt
└───────┬───────────┘
        │
        ▼
┌───────────────────┐
│  src/validate.js  │  Cross-field validation (dimensions, aspect ratio, etc.)
└───────┬───────────┘
        │
        ▼
┌───────────────────┐
│  src/bedrock.js   │  Build request, invoke Nova Canvas, decode response
└───────┬───────────┘
        │
        ▼
┌───────────────────┐
│  src/output.js    │  Decode Base64 images, write PNG files, print paths
└───────────────────┘
```

### Module Responsibilities

| Module | Responsibility |
|---|---|
| `src/index.js` | Top-level orchestrator; calls modules in order; handles top-level try/catch; manages process exit codes |
| `src/args.js` | Defines option schema, invokes `util.parseArgs`, validates and coerces individual argument types/ranges |
| `src/prompt.js` | Reads the Markdown file from disk, strips Markdown syntax, validates non-empty content, enforces 1024-char limit |
| `src/validate.js` | Cross-field checks — dimension ranges, divisibility by 16, aspect ratio, total pixel limit |
| `src/bedrock.js` | Constructs the `BedrockRuntimeClient` (with timeout), builds the request body, invokes `InvokeModelCommand`, handles API errors |
| `src/output.js` | Creates output directory, generates filenames, decodes Base64 image data, writes PNG files |

---

## Components and Interfaces

### `src/args.js`

Exports a single function:

```js
/**
 * Parse and coerce CLI arguments from process.argv.
 * Throws an Error with a human-readable message for any invalid argument.
 *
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
 *   help: boolean
 * }}
 */
export function parseCliArgs(argv = process.argv)
```

Internally uses `util.parseArgs` with `allowPositionals: true`. After parsing, applies per-field type coercion and range checks, throwing descriptive `Error` instances for any violation. The caller (`index.js`) catches these and writes them to stderr before exiting with code 1.

The `--help` flag is detected first; when present the function prints usage text to stdout and calls `process.exit(0)`.

**Accepted options (summary)**:

| Flag | Short | Type | Default |
|---|---|---|---|
| `--output-dir` | `-o` | string | `process.cwd()` |
| `--width` | — | string→number | 2048 |
| `--height` | — | string→number | 2048 |
| `--quality` | — | string | `premium` |
| `--cfg-scale` | — | string→number | 6.5 |
| `--seed` | — | string→number | null (random) |
| `--style` | — | string | null |
| `--negative-prompt` | `-n` | string | null |
| `--count` | `-c` | string→number | 1 |
| `--region` | — | string | `us-east-1` |
| `--help` | `-h` | boolean | false |

### `src/prompt.js`

```js
/**
 * Read a Markdown file, strip syntax, and return plain-text prompt.
 * Throws an Error for missing file, empty file, empty post-strip content.
 * Prints a warning to stderr and truncates if the result exceeds 1024 chars.
 *
 * @param {string} filePath - Absolute or relative path to the .md file
 * @returns {Promise<string>} Validated plain-text prompt (≤ 1024 chars)
 */
export async function loadPrompt(filePath)
```

Markdown stripping regex pipeline (applied in order):
1. Remove fenced code blocks (` ``` ... ``` `)
2. Remove inline code (`` `...` ``)
3. Remove headings (`#`, `##`, …)
4. Remove horizontal rules (`---`, `***`, `___`)
5. Remove blockquotes (`>` at line start)
6. Remove bold (`**text**`, `__text__`)
7. Remove italic (`*text*`, `_text_`)
8. Collapse multiple blank lines to a single newline
9. `trim()`

### `src/validate.js`

```js
/**
 * Cross-field validation of parsed arguments.
 * Throws Error with message for any violated constraint.
 *
 * @param {{ width: number, height: number }} args
 */
export function validateDimensions({ width, height })
```

Checks (in order):
1. Each value is a positive integer divisible by 16 (value % 16 === 0)
2. Each value is in range 320–4096 inclusive
3. `max(width, height) / min(width, height) <= 4` (aspect ratio)
4. `width * height <= 4_194_304` (pixel budget)

### `src/bedrock.js`

```js
/**
 * Invoke the Nova Canvas model and return decoded image buffers.
 *
 * @param {{
 *   prompt: string,
 *   negativePrompt?: string,
 *   style?: string,
 *   width: number,
 *   height: number,
 *   quality: string,
 *   cfgScale: number,
 *   seed: number,
 *   count: number,
 *   region: string
 * }} params
 * @returns {Promise<Buffer[]>} Array of PNG image buffers (length = count)
 */
export async function generateImages(params)
```

Implementation details:
- Creates `BedrockRuntimeClient` with `{ region, requestHandler: { requestTimeout: 300_000 } }` using the `NodeHttpHandler` from `@aws-sdk/node-http-handler`.
- Builds the request body, omitting `negativeText` and `style` when not provided.
- Sends `InvokeModelCommand` with `contentType: 'application/json'` and `accept: 'application/json'`.
- Parses the response `body` (a `Uint8Array`) via `JSON.parse(Buffer.from(body).toString('utf8'))`.
- Returns `response.images.map(b64 => Buffer.from(b64, 'base64'))`.

### `src/output.js`

```js
/**
 * Write image buffers as PNG files to the output directory.
 * Creates the directory if it does not exist.
 *
 * @param {Buffer[]} images - PNG image buffers
 * @param {string} outputDir - Target directory path
 * @param {string} timestamp - ISO timestamp string (YYYYMMDDTHHMMSS)
 * @returns {Promise<string[]>} Absolute paths of written files
 */
export async function writeImages(images, outputDir, timestamp)
```

Filename construction: `path.join(outputDir, `${timestamp}-${index}.png`)`.

Timestamp format: `new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', 'T')` → `YYYYMMDDTHHMMSS`.

### `src/index.js`

Top-level orchestrator:

```js
async function main() {
  const args = parseCliArgs();                          // exits on --help
  const prompt = await loadPrompt(args.promptFile);
  validateDimensions(args);
  const seed = args.seed ?? randomSeed();
  const images = await generateImages({ ...args, prompt, seed });
  const timestamp = formatTimestamp();
  const paths = await writeImages(images, args.outputDir, timestamp);
  console.log(`Seed: ${seed}`);
  paths.forEach(p => console.log(p));
}

main().catch(err => {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exit(1);
});
```

`randomSeed()` uses `Math.floor(Math.random() * 2_147_483_647)` to stay within the valid range.

---

## Data Models

### CLI Arguments Object

```js
{
  promptFile: string,         // Positional arg — path to .md file (required)
  outputDir: string,          // --output-dir / -o (default: cwd)
  width: number,              // --width (default: 2048)
  height: number,             // --height (default: 2048)
  quality: 'standard'|'premium', // --quality (default: 'premium')
  cfgScale: number,           // --cfg-scale (default: 6.5)
  seed: number | null,        // --seed (null = generate random)
  style: string | null,       // --style (null = omit from request)
  negativePrompt: string | null, // --negative-prompt / -n (null = omit)
  count: number,              // --count / -c (default: 1)
  region: string,             // --region (default: 'us-east-1')
}
```

### Nova Canvas Request Body

```js
{
  taskType: "TEXT_IMAGE",
  textToImageParams: {
    text: string,              // Required — plain-text prompt (≤ 1024 chars)
    negativeText?: string,     // Omitted when not provided
    style?: string,            // Omitted when not provided
  },
  imageGenerationConfig: {
    width: number,
    height: number,
    quality: 'standard' | 'premium',
    cfgScale: number,
    seed: number,
    numberOfImages: number,    // maps from --count
  }
}
```

### Nova Canvas Response Body

```js
{
  images: string[],           // Base64-encoded PNG strings, length = numberOfImages
  error?: string              // Present when the model signals a content error
}
```

### Output File Record

```js
{
  path: string,      // Absolute path, e.g. /home/user/out/20240101T120000-0.png
  index: number,     // Zero-based index
  timestamp: string  // YYYYMMDDTHHMMSS
}
```

### Validation Error

All validation failures throw a plain `Error` with a human-readable `.message`. The top-level handler writes `Error: <message>` to stderr and exits with code 1.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The following properties are derived from the acceptance criteria. This feature operates on pure validation and transformation logic (argument parsing, Markdown stripping, request-body construction, filename generation), making it well-suited for property-based testing.

---

### Property 1: Whitespace-only file content is always rejected

*For any* string composed entirely of whitespace characters (spaces, tabs, newlines, or combinations thereof), calling `loadPrompt` with a file containing that string SHALL throw an error and not return a prompt.

**Validates: Requirements 1.4**

---

### Property 2: Markdown syntax stripping preserves plain text content

*For any* non-empty plain-text string (containing no Markdown syntax), wrapping it in Markdown syntax elements (headings, bold, italic, blockquotes, inline code, fences, horizontal rules) and then passing the result through the Markdown stripper SHALL produce output that contains the original plain-text string.

**Validates: Requirements 1.5**

---

### Property 3: Prompts exceeding 1024 characters are truncated to exactly 1024

*For any* plain-text string longer than 1024 characters, `loadPrompt` SHALL return a string of exactly 1024 characters (and write a warning to stderr).

**Validates: Requirements 1.7**

---

### Property 4: Non-divisible-by-16 dimension values are always rejected

*For any* positive integer that is not evenly divisible by 16, supplying it as `--width` or `--height` SHALL cause `validateDimensions` to throw an error.

**Validates: Requirements 3.3**

---

### Property 5: Out-of-range dimension values are always rejected

*For any* integer (divisible by 16) that is less than 320 or greater than 4096, supplying it as `--width` or `--height` SHALL cause `validateDimensions` to throw an error.

**Validates: Requirements 3.4**

---

### Property 6: Dimension pairs violating the 4:1 aspect ratio are always rejected

*For any* pair of valid in-range dimensions `(width, height)` where `max(width, height) / min(width, height) > 4`, calling `validateDimensions` SHALL throw an error.

**Validates: Requirements 3.5**

---

### Property 7: Dimension pairs exceeding the pixel budget are always rejected

*For any* pair of valid in-range dimensions `(width, height)` where `width × height > 4,194,304`, calling `validateDimensions` SHALL throw an error.

**Validates: Requirements 3.6**

---

### Property 8: Invalid enum argument values are always rejected

*For any* string that is not a member of the accepted values for `--quality` (`standard`, `premium`) or `--style` (`3D_ANIMATED_FAMILY_FILM`, `DESIGN_SKETCH`, `FLAT_VECTOR_ILLUSTRATION`, `GRAPHIC_NOVEL_ILLUSTRATION`, `MAXIMALISM`, `MIDCENTURY_RETRO`, `PHOTOREALISM`, `SOFT_DIGITAL_PAINTING`), supplying that string to the respective argument SHALL cause `parseCliArgs` to throw an error.

**Validates: Requirements 4.1, 4.2, 7.2, 7.3**

---

### Property 9: cfg-scale values outside [1.1, 10.0] are always rejected

*For any* numeric value outside the range 1.1–10.0 (inclusive), supplying it as `--cfg-scale` SHALL cause `parseCliArgs` to throw an error.

**Validates: Requirements 5.2**

---

### Property 10: Randomly generated seeds always fall within the valid range

*For any* invocation of `randomSeed()`, the returned value SHALL be a non-negative integer in the range 0–2,147,483,646 (inclusive).

**Validates: Requirements 6.2**

---

### Property 11: Invalid seed values are always rejected

*For any* value that is not a non-negative integer in the range 0–2,147,483,646 (inclusive) — including negative integers, floats, and non-numeric strings — supplying it as `--seed` SHALL cause `parseCliArgs` to throw an error.

**Validates: Requirements 6.3**

---

### Property 12: Seed value is always echoed in stdout output

*For any* integer seed in the valid range [0, 2,147,483,646], formatting the seed output SHALL produce a string equal to `"Seed: <N>"` where `<N>` is the decimal representation of the seed.

**Validates: Requirements 6.4**

---

### Property 13: Optional request fields are included iff provided, omitted otherwise

*For any* combination of optional parameters (`style`, `negativePrompt`) being present or absent, the request body built by `buildRequestBody` SHALL contain `style` in `textToImageParams` if and only if `style` is provided, and SHALL contain `negativeText` in `textToImageParams` if and only if `negativePrompt` is provided.

**Validates: Requirements 7.4, 8.4, 9.4**

---

### Property 14: Valid negative prompts are passed through to the request body

*For any* non-empty string of length ≤ 1024 characters, supplying it as `--negative-prompt` SHALL result in the request body containing a `negativeText` field equal to that string.

**Validates: Requirements 8.2**

---

### Property 15: Negative prompts exceeding 1024 characters are always rejected

*For any* string longer than 1024 characters, supplying it as `--negative-prompt` SHALL cause `parseCliArgs` to throw an error.

**Validates: Requirements 8.3**

---

### Property 16: Whitespace-only negative prompts are always rejected

*For any* string composed entirely of whitespace characters, supplying it as `--negative-prompt` SHALL cause `parseCliArgs` to throw an error.

**Validates: Requirements 8.5**

---

### Property 17: Base64 image decoding is a faithful round-trip

*For any* PNG image buffer, encoding it to Base64 and then decoding the resulting Base64 string SHALL produce a buffer byte-for-byte identical to the original.

**Validates: Requirements 10.1**

---

### Property 18: File count and filename indices always match the requested count

*For any* count N in the range [1, 5] and any timestamp string, calling `writeImages` with N image buffers SHALL write exactly N files to the output directory, with filenames following the pattern `<timestamp>-<index>.png` for zero-based indices 0 through N−1.

**Validates: Requirements 10.2, 11.4**

---

### Property 19: --count values outside [1, 5] are always rejected

*For any* integer outside the range 1–5 (inclusive), supplying it as `--count` SHALL cause `parseCliArgs` to throw an error.

**Validates: Requirements 11.2**

---

### Property 20: Invalid AWS region formats are always rejected

*For any* string that does not match the pattern of a valid AWS region (one or more groups of lowercase letters or digits separated by hyphens, e.g. `us-east-1`), supplying it as `--region` SHALL cause `parseCliArgs` to throw an error.

**Validates: Requirements 12.3**

---

## Error Handling

All user-facing errors follow a consistent pattern: the error message is written to `process.stderr` and the process exits with code 1. The top-level `main()` function contains a single `catch` block that handles all thrown errors uniformly.

### Error Categories and Messages

| Category | Trigger | Stderr Message Pattern |
|---|---|---|
| File not found | `--prompt-file` path does not exist | `Error: File not found: <path>` |
| Empty prompt file | File exists but is empty/whitespace | `Error: Prompt file contains no content: <path>` |
| Empty prompt after stripping | Markdown content has no plain text | `Error: No usable prompt content found after stripping Markdown syntax` |
| Invalid dimension | Width/height not divisible by 16 | `Error: --width/--height must be a positive integer divisible by 16` |
| Dimension out of range | Width/height outside 320–4096 | `Error: --width/--height must be between 320 and 4096 pixels` |
| Aspect ratio exceeded | max/min > 4 | `Error: Aspect ratio exceeds maximum allowed 4:1 ratio` |
| Pixel budget exceeded | w×h > 4,194,304 | `Error: Total pixel count exceeds the maximum of 4,194,304` |
| Invalid quality | Not standard/premium | `Error: --quality must be one of: standard, premium` |
| Invalid cfg-scale range | Outside 1.1–10.0 | `Error: --cfg-scale must be between 1.1 and 10.0` |
| Non-numeric cfg-scale | Not a valid number | `Error: --cfg-scale must be a number` |
| Invalid seed | Not integer in range | `Error: --seed must be an integer between 0 and 2,147,483,646` |
| Invalid style | Not in accepted list | `Error: --style must be one of: 3D_ANIMATED_FAMILY_FILM, DESIGN_SKETCH, ...` |
| Negative prompt too long | > 1024 chars | `Error: --negative-prompt must not exceed 1024 characters` |
| Empty negative prompt | Empty/whitespace only | `Error: --negative-prompt must be non-empty` |
| Invalid count | Outside 1–5 | `Error: --count must be an integer between 1 and 5` |
| Invalid region format | Doesn't match region pattern | `Error: --region must be a valid AWS region format (e.g. us-east-1)` |
| Output dir not a directory | Path exists as file | `Error: Output path exists but is not a directory: <path>` |
| Output dir not writable | Permissions error | `Error: Output directory is not writable: <path>` |
| Output dir creation failed | mkdir fails | `Error: Could not create output directory: <path>` |
| AWS credentials missing | No credentials in chain | `Error: AWS credentials could not be resolved` |
| Bedrock API error | Non-2xx response | `Error: Bedrock API error [<code>]: <message>` |
| File write failure | fs.writeFile rejects | `Error: Failed to write image file <path>: <reason>` |

### Warnings (non-fatal, written to stderr)

| Trigger | Stderr Message |
|---|---|
| Prompt truncated to 1024 chars | `Warning: Prompt was truncated to 1024 characters` |

### Error Propagation Pattern

```
Each module function throws Error
         │
         ▼
  src/index.js main()
     .catch(err => {
       stderr.write(`Error: ${err.message}\n`);
       process.exit(1);
     })
```

No module swallows errors silently. All AWS SDK errors (including credential resolution failures) propagate as thrown exceptions.

---

## Testing Strategy

### Overview

The testing approach uses **property-based tests** for universal invariants and validation logic, **unit/example tests** for specific behaviors, and **smoke tests** for repository structure verification.

**Property-based testing library**: [`fast-check`](https://fast-check.dev/) for Node.js. It is the most widely used PBT library in the JS ecosystem, supports all required generators (integers, floats, strings, tuples), and has zero transitive runtime dependencies for the CLI itself (it is a `devDependency`).

Each property test runs a minimum of **100 iterations** (`numRuns: 100` in fast-check configuration).

### Test File Organization

```
src/
  __tests__/
    args.property.test.js     # Property tests for parseCliArgs
    args.unit.test.js         # Example/edge-case tests for parseCliArgs
    prompt.property.test.js   # Property tests for loadPrompt / markdown stripping
    prompt.unit.test.js       # Example tests for loadPrompt
    validate.property.test.js # Property tests for validateDimensions
    bedrock.unit.test.js      # Example tests for buildRequestBody
    output.property.test.js   # Property tests for writeImages / filename generation
    output.unit.test.js       # Example tests for writeImages
```

### Property-Based Test Plan

Each test references the design property number it validates.

| Test File | Property | Description | Fast-check Generators |
|---|---|---|---|
| `prompt.property.test.js` | Property 1 | Whitespace file rejected | `fc.string({ unit: 'whitespace' })` |
| `prompt.property.test.js` | Property 2 | Markdown stripping preserves plain text | `fc.string()` as payload, wrapped in syntax |
| `prompt.property.test.js` | Property 3 | Prompts > 1024 chars are truncated | `fc.string({ minLength: 1025 })` |
| `validate.property.test.js` | Property 4 | Non-div-by-16 rejected | `fc.integer().filter(n => n > 0 && n % 16 !== 0)` |
| `validate.property.test.js` | Property 5 | Out-of-range dimension rejected | `fc.integer().filter(n => n % 16 === 0 && (n < 320 \|\| n > 4096))` |
| `validate.property.test.js` | Property 6 | 4:1 aspect ratio exceeded rejected | `fc.tuple(fc.integer({min:320,max:4096}), fc.integer({min:320,max:4096})).filter(([w,h]) => max/min > 4)` |
| `validate.property.test.js` | Property 7 | Pixel budget exceeded rejected | `fc.tuple(...)` filtered to w*h > 4,194,304 |
| `args.property.test.js` | Property 8 | Invalid enum values rejected | `fc.string().filter(s => !validEnums.includes(s))` |
| `args.property.test.js` | Property 9 | cfg-scale out of range rejected | `fc.float().filter(f => f < 1.1 \|\| f > 10.0)` |
| `args.property.test.js` | Property 10 | Random seeds in valid range | Run `randomSeed()` via `fc.assert(fc.property(fc.constant(null), ...))` |
| `args.property.test.js` | Property 11 | Invalid seeds rejected | `fc.oneof(fc.float(), fc.string(), fc.integer({max:-1}))` |
| `output.property.test.js` | Property 12 | Seed echoed as "Seed: N" | `fc.integer({min:0, max:2147483646})` |
| `bedrock.unit.test.js` | Property 13 | Optional fields present iff provided | `fc.record({ style: fc.option(fc.string()), negativePrompt: fc.option(fc.string()) })` |
| `bedrock.unit.test.js` | Property 14 | Negative prompt round-trips to request body | `fc.string({minLength:1, maxLength:1024}).filter(s => s.trim().length > 0)` |
| `args.property.test.js` | Property 15 | Negative prompt > 1024 chars rejected | `fc.string({minLength:1025})` |
| `args.property.test.js` | Property 16 | Whitespace negative prompt rejected | `fc.string({ unit: 'whitespace' }).filter(s => s.length > 0)` |
| `output.property.test.js` | Property 17 | Base64 decode round-trip | `fc.uint8Array()` as PNG payload |
| `output.property.test.js` | Property 18 | File count and index names match count | `fc.integer({min:1,max:5})` |
| `args.property.test.js` | Property 19 | Count outside [1,5] rejected | `fc.integer().filter(n => n < 1 \|\| n > 5)` |
| `args.property.test.js` | Property 20 | Invalid region format rejected | `fc.string().filter(s => !/^[a-z][a-z0-9-]+$/.test(s))` |

### Unit / Example Test Plan

| Test File | Scenario |
|---|---|
| `args.unit.test.js` | `--help` exits 0 and prints usage |
| `args.unit.test.js` | All defaults applied when no flags given |
| `args.unit.test.js` | `--output-dir` default is `process.cwd()` |
| `args.unit.test.js` | `--region` default is `us-east-1` |
| `args.unit.test.js` | `--quality` default is `premium` |
| `args.unit.test.js` | `--cfg-scale` default is 6.5 |
| `args.unit.test.js` | `--count` default is 1 |
| `args.unit.test.js` | `--width`/`--height` defaults are 2048 |
| `prompt.unit.test.js` | File not found throws descriptive error |
| `prompt.unit.test.js` | Valid Markdown file is read and stripped correctly |
| `bedrock.unit.test.js` | Client constructed with 300s timeout |
| `bedrock.unit.test.js` | Model ID is `amazon.nova-canvas-v1:0` |
| `bedrock.unit.test.js` | API error propagates with code and message |
| `output.unit.test.js` | Creates output directory if it doesn't exist |
| `output.unit.test.js` | Prints absolute paths to stdout after writing |
| `output.unit.test.js` | File write failure throws descriptive error |

### Test Runner

Use **Node.js built-in test runner** (`node:test`) with the `--test` flag, available since Node 18. This avoids adding Jest or Vitest as a dependency, keeping the project lean. The `fast-check` library is the only test `devDependency`.

```json
{
  "scripts": {
    "test": "node --test src/__tests__/**/*.test.js"
  }
}
```

### Tag Format for Property Tests

Each property-based test includes a comment identifying the design property it validates:

```js
// Feature: nova-image-generator, Property 4: Non-divisible-by-16 dimension values are always rejected
```
