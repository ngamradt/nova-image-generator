# nova-image-generator

A Node.js CLI tool that generates images using the [Amazon Nova Canvas](https://aws.amazon.com/bedrock/nova/) model via AWS Bedrock. You supply a Markdown file containing your prompt — that's the only required argument. The tool calls Nova Canvas, decodes the response, and writes the result as PNG files to a local output directory. The seed used for each run is printed to stdout so you can reproduce any image exactly.

Key features:

- Prompt is read from a Markdown file; syntax is automatically stripped before the text is sent to the model
- Generates up to five image variations per invocation
- Outputs standard PNG files named with an ISO timestamp and zero-based index
- Every generation parameter has a sensible default so you can start with no configuration beyond your prompt file and AWS credentials
- Seeds are always echoed to stdout, making results fully reproducible

---

## Prerequisites

**Node.js 18 or later** — the tool relies on `util.parseArgs` and `node:test`, both of which require Node 18+.

**AWS account with Bedrock access** — you need an AWS account and must request access to the Nova Canvas model (`amazon.nova-canvas-v1:0`) in the AWS Bedrock console before the CLI can invoke it.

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
                             Valid values: 3D_ANIMATED_FAMILY_FILM, DESIGN_SKETCH,
                             FLAT_VECTOR_ILLUSTRATION, GRAPHIC_NOVEL_ILLUSTRATION,
                             MAXIMALISM, MIDCENTURY_RETRO, PHOTOREALISM, SOFT_DIGITAL_PAINTING
  -n, --negative-prompt <text>  Elements to exclude from the image (max 1024 chars)
  -c, --count <integer>      Number of images to generate, 1-5 (default: 1)
  --region <region>          AWS region for Bedrock API (default: us-east-1)
  -h, --help                 Show this help message and exit
```

### Minimal usage

Generate one image using all defaults (2048×2048, premium quality, random seed, output to `./output`):

```bash
node src/index.js my-prompt.md
```

### `<prompt-file>` — required positional argument

The only required argument. Must be a path to a Markdown file whose content describes the image to generate. Markdown syntax is stripped automatically before the text is sent to Nova Canvas.

```bash
node src/index.js my-prompt.md
```

### `-o, --output-dir` — output directory

Write generated images to a specific directory. The directory is created if it does not exist.

```bash
node src/index.js my-prompt.md --output-dir ./images
node src/index.js my-prompt.md -o ./images
```

### `--width` — image width in pixels

Set the image width. Must be a positive integer divisible by 16, in the range 320–4096. Default is 2048.

```bash
node src/index.js my-prompt.md --width 1024
```

### `--height` — image height in pixels

Set the image height. Same constraints as `--width`. Default is 2048.

```bash
node src/index.js my-prompt.md --height 1024
```

Custom aspect ratio (width and height together):

```bash
node src/index.js my-prompt.md --width 1920 --height 1080
```

### `--quality` — generation quality

Choose between `standard` and `premium`. Default is `premium`.

```bash
node src/index.js my-prompt.md --quality standard
```

### `--cfg-scale` — prompt adherence scale

A floating-point value from 1.1 to 10.0 that controls how strictly the model follows the prompt. Higher values produce outputs that adhere more closely to the prompt text; lower values allow more creative interpretation. Default is 6.5.

```bash
node src/index.js my-prompt.md --cfg-scale 8.0
```

### `--seed` — reproducibility seed

An integer from 0 to 2,147,483,646 that determines the initial noise used for generation. When not provided, a random seed is chosen and printed to stdout. Supply the same seed to recreate a previous output.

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

### `--style` — visual style preset

Apply a style preset to guide the aesthetic of the generated image. The argument is optional and has no default. Accepted values are case-sensitive uppercase strings.

```bash
node src/index.js my-prompt.md --style PHOTOREALISM
node src/index.js my-prompt.md --style FLAT_VECTOR_ILLUSTRATION
node src/index.js my-prompt.md --style 3D_ANIMATED_FAMILY_FILM
node src/index.js my-prompt.md --style DESIGN_SKETCH
node src/index.js my-prompt.md --style GRAPHIC_NOVEL_ILLUSTRATION
node src/index.js my-prompt.md --style MAXIMALISM
node src/index.js my-prompt.md --style MIDCENTURY_RETRO
node src/index.js my-prompt.md --style SOFT_DIGITAL_PAINTING
```

### `-n, --negative-prompt` — negative prompt

Text describing elements to exclude from the generated image. Maximum 1024 characters.

```bash
node src/index.js my-prompt.md --negative-prompt "blurry, low quality, watermark"
node src/index.js my-prompt.md -n "text, letters, words"
```

### `-c, --count` — number of images

Generate between 1 and 5 images in a single invocation. Each image is written as a separate file. Default is 1.

```bash
node src/index.js my-prompt.md --count 4
node src/index.js my-prompt.md -c 3
```

### `--region` — AWS region

Specify the AWS region used for the Bedrock API call. Default is `us-east-1`. This overrides the `AWS_DEFAULT_REGION` environment variable.

```bash
node src/index.js my-prompt.md --region us-west-2
```

### Combined example

Generate three premium-quality images at 1920×1080, applying a photorealism style with a negative prompt, using a fixed seed, writing output to a specific directory:

```bash
node src/index.js my-prompt.md \
  --output-dir ./renders \
  --width 1920 \
  --height 1080 \
  --quality premium \
  --cfg-scale 7.5 \
  --seed 99887766 \
  --style PHOTOREALISM \
  --negative-prompt "cartoon, illustration, painting" \
  --count 3 \
  --region us-east-1
```

---

## Output

Each generated image is written as a PNG file named using the pattern `YYYYMMDDTHHMMSS-N.png`, where the timestamp is the ISO 8601 date-time of the invocation and `N` is a zero-based index. For example, a run with `--count 3` produces:

```
20240615T143022-0.png
20240615T143022-1.png
20240615T143022-2.png
```

After writing all files, the CLI prints the seed and the absolute path of each file to stdout:

```
Seed: 1083291746
/home/user/renders/20240615T143022-0.png
/home/user/renders/20240615T143022-1.png
/home/user/renders/20240615T143022-2.png
```
