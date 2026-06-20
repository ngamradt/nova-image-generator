# nova-image-generator

A Node.js CLI tool that generates images using the [Stability Image Ultra](https://aws.amazon.com/bedrock/stability-ai/) model via AWS Bedrock. You supply a Markdown file containing your prompt — that's the only required argument. The tool calls Stability Image Ultra, decodes the response, and writes the result as a PNG or JPEG file to a local output directory. The seed used for each run is printed to stdout so you can reproduce any image exactly.

Key features:

- Prompt is read from a Markdown file; syntax is automatically stripped before the text is sent to the model
- Supports all Stability Image Ultra aspect ratios (9 presets)
- Outputs PNG or JPEG files named with an ISO timestamp
- Every generation parameter has a sensible default so you can start with no configuration beyond your prompt file and AWS credentials
- Seeds are always echoed to stdout, making results fully reproducible

---

## Prerequisites

**Node.js 18 or later** — the tool relies on `util.parseArgs` and `node:test`, both of which require Node 18+.

**AWS account with Bedrock access** — you need an AWS account and must request access to the Stability Image Ultra model (`stability.stable-image-ultra-v1:1`) in the AWS Bedrock console before the CLI can invoke it. The model is available in `us-west-2`.

**AWS credentials** — the tool reads credentials from the standard AWS credential chain in this order:

1. Environment variables (`AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`, optionally `AWS_SESSION_TOKEN`)
2. Shared credentials file (`~/.aws/credentials`)
3. IAM role attached to the compute environment (EC2 instance profile, ECS task role, Lambda execution role, etc.)

No credentials are embedded in the source code. If no valid credentials are found the CLI exits with an error.

---

## Installation

Clone the repository and install dependencies:

```bash
git clone https://github.com/your-org/nova-image-generator.git
cd nova-image-generator
npm install
```

Run directly with Node:

```bash
node src/index.js my-prompt.md
```

Optionally link the package globally so the `nova-image-generator` binary is available on your PATH:

```bash
npm link
nova-image-generator my-prompt.md
```

---

## Usage

### Help

Print all supported arguments and exit:

```bash
node src/index.js --help
```

```
Usage: nova-image-generator [options] <prompt-file>

Generate images using Stability Image Ultra via AWS Bedrock.

Arguments:
  <prompt-file>              Path to a Markdown file containing the image prompt (required)

Options:
  -o, --output-dir <dir>     Directory to write generated images (default: ./output)
  --aspect-ratio <ratio>     Aspect ratio of the generated image (default: 16:9)
                             Valid values: 16:9, 1:1, 21:9, 2:3, 3:2, 4:5, 5:4, 9:16, 9:21
  --output-format <format>   Output image format: png or jpeg (default: png)
  --seed <integer>           Seed for reproducibility, 0-4,294,967,295 (default: random)
  -n, --negative-prompt <text>  Elements to exclude from the image (max 10,000 chars)
  --region <region>          AWS region for Bedrock API (default: us-west-2)
  --profile <name>           AWS credentials profile name from ~/.aws/credentials (optional)
  -h, --help                 Show this help message and exit
```

### Minimal usage

Generate one image using all defaults (16:9 aspect ratio, PNG output, random seed, saved to `./output`):

```bash
node src/index.js my-prompt.md
```

### `<prompt-file>` — required positional argument

The only required argument. Must be a path to a Markdown file whose content describes the image to generate. Markdown syntax is stripped automatically before the text is sent to Stability Image Ultra.

```bash
node src/index.js my-prompt.md
```

### `-o, --output-dir` — output directory

Write the generated image to a specific directory. The directory is created if it does not exist.

```bash
node src/index.js my-prompt.md --output-dir ./renders
node src/index.js my-prompt.md -o ./renders
```

### `--aspect-ratio` — image aspect ratio

Control the shape of the generated image using one of the supported presets. Default is `1:1`.

| Value | Orientation |
|-------|-------------|
| `16:9` | Landscape widescreen (default) |
| `1:1` | Square |
| `9:16` | Portrait widescreen |
| `4:5` | Portrait (social) |
| `5:4` | Landscape (social) |
| `3:2` | Classic landscape |
| `2:3` | Classic portrait |
| `21:9` | Ultra-wide cinematic |
| `9:21` | Ultra-tall |

```bash
node src/index.js my-prompt.md --aspect-ratio 16:9
node src/index.js my-prompt.md --aspect-ratio 9:16
```

### `--output-format` — output file format

Choose between `png` (lossless, default) and `jpeg` (smaller file size).

```bash
node src/index.js my-prompt.md --output-format jpeg
```

### `--seed` — reproducibility seed

An integer from 0 to 4,294,967,295 that determines the initial noise used for generation. When not provided, a random seed is chosen and printed to stdout. Supply the same seed to recreate a previous output.

```bash
node src/index.js my-prompt.md --seed 42
```

### Reproducing an image

The seed is always printed to stdout after generation. To reproduce a previous result, copy the seed from that run and pass it with `--seed`:

```bash
# Original run — seed is printed to stdout
node src/index.js my-prompt.md
# Seed: 1083291746

# Reproduce the same image
node src/index.js my-prompt.md --seed 1083291746
```

### `-n, --negative-prompt` — negative prompt

Text describing elements to exclude from the generated image. Maximum 10,000 characters.

```bash
node src/index.js my-prompt.md --negative-prompt "blurry, low quality, watermark"
node src/index.js my-prompt.md -n "text, letters, words"
```

### `--region` — AWS region

Specify the AWS region used for the Bedrock API call. Default is `us-west-2`, where Stability Image Ultra is available. This overrides the `AWS_DEFAULT_REGION` environment variable.

```bash
node src/index.js my-prompt.md --region us-east-1
```

### `--profile` — AWS credentials profile

Use a named profile from `~/.aws/credentials` instead of the default credential chain.

```bash
node src/index.js my-prompt.md --profile my-aws-profile
```

### Combined example

Generate a widescreen image in JPEG format with a negative prompt, using a fixed seed, writing output to a specific directory:

```bash
node src/index.js my-prompt.md \
  --output-dir ./renders \
  --aspect-ratio 16:9 \
  --output-format jpeg \
  --seed 99887766 \
  --negative-prompt "cartoon, illustration, painting" \
  --region us-west-2
```

---

## Output

Each generated image is written as a file named using the pattern `YYYYMMDDTHHMMSS.<ext>`, where the timestamp is the ISO 8601 date-time of the invocation. For example:

```
20240615T143022.png
```

After writing the file, the CLI prints the seed and the absolute path to stdout:

```
Seed: 1083291746
/home/user/renders/20240615T143022.png
```
