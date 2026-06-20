# Requirements Document

## Introduction

A Node.js CLI tool that generates images using the Amazon Nova Canvas model via the AWS Bedrock SDK. The CLI accepts a Markdown file containing the image generation prompt along with optional arguments that control image quality, dimensions, style, and other generation parameters. The only required argument is the path to the prompt Markdown file — all other arguments have sensible defaults chosen to produce the largest possible, highest-quality output without further configuration. Generated images are written as PNG files to a local output directory. The repository is structured following Node.js best practices and minimizes third-party dependencies.

## Glossary

- **CLI**: The command-line interface executable, invoked as `nova-image-generator` (or via `node`).
- **Prompt_File**: A Markdown file provided by the user that contains the text prompt and optional negative prompt used to guide image generation.
- **Prompt**: The primary text description used to instruct the Nova Canvas model on what to generate. Sourced from the body of the Prompt_File.
- **Negative_Prompt**: An optional text description of what should be excluded from the generated image. May be specified via CLI argument.
- **Nova_Canvas**: The Amazon Nova Canvas model (`amazon.nova-canvas-v1:0`) accessed through the AWS Bedrock Runtime API.
- **Bedrock_Client**: The AWS SDK v3 `BedrockRuntimeClient` instance used to invoke the Nova_Canvas model.
- **Output_Directory**: The local filesystem directory where generated images are written.
- **Image_File**: A PNG file written to the Output_Directory containing a single generated image.
- **cfgScale**: The classifier-free guidance scale value that controls how strictly the model adheres to the prompt. Valid range is 1.1–10.0.
- **Seed**: An integer that controls the initial noise for generation, enabling reproducible outputs. Valid range is 0–2,147,483,646.
- **Quality**: The generation quality tier, either `standard` or `premium`.
- **Style**: An optional visual style preset applied during generation (e.g., `PHOTOREALISM`, `FLAT_VECTOR_ILLUSTRATION`).

---

## Requirements

### Requirement 1: Accept a Markdown Prompt File

**User Story:** As a developer, I want to pass a Markdown file as the only required argument to the CLI, so that I can generate images immediately without needing to configure any other options.

#### Acceptance Criteria

1. THE CLI SHALL accept a positional argument specifying the path to a Markdown file as the sole required argument; all other arguments SHALL be optional with defaults.
2. WHEN the specified Markdown file exists and is readable, THE CLI SHALL parse the file contents and use the resulting plain text as the Prompt sent to Nova_Canvas.
3. IF the specified Markdown file path does not exist, THEN THE CLI SHALL print an error message indicating the file was not found to stderr and exit with a non-zero exit code.
4. IF the specified Markdown file is empty or contains only whitespace characters (spaces, tabs, newlines), THEN THE CLI SHALL print an error message indicating the file contains no content to stderr and exit with a non-zero exit code.
5. WHEN the CLI parses the Markdown file, THE CLI SHALL strip Markdown syntax elements — including headings (`#`), bold (`**`), italic (`*`, `_`), inline code (`` ` ``), code fences (` ``` `), blockquotes (`>`), and horizontal rules (`---`, `***`) — from the file content to produce the plain-text Prompt.
6. IF the plain-text Prompt produced after stripping Markdown syntax is empty or contains only whitespace characters, THEN THE CLI SHALL print an error message indicating no usable prompt content was found to stderr and exit with a non-zero exit code.
7. IF the plain-text Prompt exceeds 1024 characters, THEN THE CLI SHALL truncate the Prompt to 1024 characters and print a warning message indicating the prompt was truncated to stderr before proceeding.

---

### Requirement 2: Configure Output Directory

**User Story:** As a developer, I want to specify where generated images are saved, so that I can direct output to a project-specific folder.

#### Acceptance Criteria

1. THE CLI SHALL accept an `--output-dir` argument (short form: `-o`) that specifies the Output_Directory path.
2. WHEN `--output-dir` is not provided, THE CLI SHALL use the current working directory as the Output_Directory.
3. WHEN the Output_Directory does not exist, THE CLI SHALL create it (including any missing intermediate directories) before writing Image_Files.
4. IF the Output_Directory path exists but is not a directory, THEN THE CLI SHALL print an error message indicating the path exists but is not a directory to stderr and exit with a non-zero exit code.
5. IF the Output_Directory does not exist and cannot be created (e.g., due to insufficient permissions), THEN THE CLI SHALL print an error message indicating the directory could not be created to stderr and exit with a non-zero exit code.
6. IF the Output_Directory exists but is not writable by the current process, THEN THE CLI SHALL print an error message indicating the directory is not writable to stderr and exit with a non-zero exit code.

---

### Requirement 3: Control Image Dimensions

**User Story:** As a developer, I want to specify the width and height of the generated image, so that I can produce images at the exact resolution my project requires.

#### Acceptance Criteria

1. THE CLI SHALL accept a `--width` argument specifying the image width in pixels. The default value SHALL be 2048.
2. THE CLI SHALL accept a `--height` argument specifying the image height in pixels. The default value SHALL be 2048.
3. IF the provided `--width` or `--height` value is not a positive integer evenly divisible by 16 (including non-numeric values such as `"abc"` or decimal values such as `"3.5"`), THEN THE CLI SHALL print an error message indicating the value must be a positive integer divisible by 16 to stderr and exit with a non-zero exit code.
4. IF the provided `--width` or `--height` value is outside the range 320–4096 pixels (inclusive), THEN THE CLI SHALL print an error message indicating the value is out of the valid range (320–4096) to stderr and exit with a non-zero exit code.
5. IF the ratio of the larger dimension to the smaller dimension exceeds 4:1, THEN THE CLI SHALL print an error message indicating the aspect ratio exceeds the maximum allowed 4:1 ratio to stderr and exit with a non-zero exit code.
6. IF the product of `--width` and `--height` exceeds 4,194,304 pixels, THEN THE CLI SHALL print an error message indicating the total pixel count exceeds the maximum of 4,194,304 to stderr and exit with a non-zero exit code.
7. WHEN Nova_Canvas returns the generated image, THE image dimensions SHALL match the requested `--width` and `--height` values.
8. WHEN neither `--width` nor `--height` is provided, THE generated image SHALL be 2048×2048 pixels.

---

### Requirement 4: Control Image Quality

**User Story:** As a developer, I want to select the image quality tier, so that I can balance generation time and visual fidelity based on my use case.

#### Acceptance Criteria

1. THE CLI SHALL accept a `--quality` argument. The accepted values SHALL be `standard` and `premium`. The default value SHALL be `premium`.
2. IF the provided `--quality` value is not `standard` or `premium` (comparison is case-sensitive), THEN THE CLI SHALL print an error message indicating the value is invalid and listing the accepted values (`standard`, `premium`) to stderr and exit with a non-zero exit code.
3. WHEN `--quality` is not provided, THE CLI SHALL use `premium` as the quality value passed in the Nova_Canvas request.

---

### Requirement 5: Control Prompt Adherence (cfgScale)

**User Story:** As a developer, I want to control how strictly the model follows my prompt, so that I can tune the balance between creative interpretation and exact prompt adherence.

#### Acceptance Criteria

1. THE CLI SHALL accept a `--cfg-scale` argument specifying the cfgScale value as a floating-point number. The default value SHALL be 6.5.
2. IF the provided `--cfg-scale` value is outside the range 1.1–10.0 (inclusive), THEN THE CLI SHALL print an error message indicating the value is out of the valid range (1.1–10.0) to stderr and exit with a non-zero exit code.
3. IF the provided `--cfg-scale` value is not a valid number (e.g., non-numeric string), THEN THE CLI SHALL print an error message indicating the value must be a number to stderr and exit with a non-zero exit code.
4. WHEN `--cfg-scale` is not provided, THE CLI SHALL use 6.5 as the cfgScale value passed in the Nova_Canvas request.

---

### Requirement 6: Control Reproducibility via Seed

**User Story:** As a developer, I want to supply a seed value so that I can reproduce a previously generated image or systematically explore variations.

#### Acceptance Criteria

1. THE CLI SHALL accept a `--seed` argument specifying the Seed value as an integer.
2. WHEN `--seed` is not provided, THE CLI SHALL generate a random integer in the range 0–2,147,483,646 and use it as the Seed.
3. IF the provided `--seed` value is not a non-negative integer in the range 0–2,147,483,646 (inclusive) — including non-integer numeric values such as floats and non-numeric strings — THEN THE CLI SHALL print an error message indicating the value must be an integer between 0 and 2,147,483,646 to stderr and exit with a non-zero exit code.
4. WHEN generation completes, THE CLI SHALL print the Seed value used to stdout in the format `Seed: <value>` (e.g., `Seed: 42`) so that the user can reproduce the result.

---

### Requirement 7: Apply a Visual Style Preset

**User Story:** As a developer, I want to optionally apply a visual style preset, so that I can direct the aesthetic of the generated image without lengthening the prompt.

#### Acceptance Criteria

1. THE CLI SHALL accept a `--style` argument specifying a Nova_Canvas style preset. The argument is optional and has no default value.
2. THE accepted values for `--style` SHALL be (case-sensitive, uppercase): `3D_ANIMATED_FAMILY_FILM`, `DESIGN_SKETCH`, `FLAT_VECTOR_ILLUSTRATION`, `GRAPHIC_NOVEL_ILLUSTRATION`, `MAXIMALISM`, `MIDCENTURY_RETRO`, `PHOTOREALISM`, `SOFT_DIGITAL_PAINTING`.
3. IF the provided `--style` value is not one of the accepted values (including lowercase or mixed-case variants), THEN THE CLI SHALL print an error message to stderr that lists all valid style values and exit with a non-zero exit code.
4. WHEN `--style` is not provided, THE CLI SHALL omit the `style` field from the Nova_Canvas request body entirely.

---

### Requirement 8: Specify a Negative Prompt

**User Story:** As a developer, I want to provide a negative prompt to exclude specific elements from the generated image, so that I can achieve more precise results without cluttering my main prompt.

#### Acceptance Criteria

1. THE CLI SHALL accept a `--negative-prompt` argument (short form: `-n`) providing supplementary text describing elements to exclude from the generated image.
2. WHEN `--negative-prompt` is provided, THE CLI SHALL pass the value as the `negativeText` field in the Nova_Canvas request.
3. IF the provided `--negative-prompt` value exceeds 1024 characters, THEN THE CLI SHALL print an error message indicating the argument name (`--negative-prompt`) and the 1024-character limit to stderr and exit with a non-zero exit code.
4. WHEN `--negative-prompt` is not provided, THE CLI SHALL omit the `negativeText` field from the Nova_Canvas request body entirely.
5. IF the provided `--negative-prompt` value is an empty string or contains only whitespace characters, THEN THE CLI SHALL print an error message indicating the value must be non-empty to stderr and exit with a non-zero exit code.

---

### Requirement 9: Invoke the Nova Canvas Model

**User Story:** As a developer, I want the CLI to call the Nova Canvas model on AWS Bedrock, so that image generation is performed without me having to write the integration code.

#### Acceptance Criteria

1. THE Bedrock_Client SHALL invoke the Nova_Canvas model using the AWS SDK v3 `@aws-sdk/client-bedrock-runtime` package.
2. THE Bedrock_Client SHALL use the model identifier `amazon.nova-canvas-v1:0`.
3. THE Bedrock_Client SHALL be configured with an HTTP socket timeout of at least 300,000 milliseconds (300 seconds) to accommodate long-running generation requests.
4. WHEN invoked, THE Bedrock_Client SHALL pass all user-supplied parameters (`text`, `negativeText`, `style`, `width`, `height`, `quality`, `cfgScale`, `seed`, `numberOfImages`) as the request body, omitting optional fields that were not provided by the user.
5. IF the Bedrock API returns an error response, THEN THE CLI SHALL print the error code and message to stderr and exit with a non-zero exit code.
6. THE CLI SHALL read AWS credentials from the standard AWS credential chain (environment variables `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`, shared credentials file `~/.aws/credentials`, IAM role) without requiring credentials to be embedded in the source code.
7. IF no valid AWS credentials are found in the credential chain, THEN THE CLI SHALL print an error message indicating credentials could not be resolved to stderr and exit with a non-zero exit code.

---

### Requirement 10: Write Generated Images to Disk

**User Story:** As a developer, I want each generated image written as a PNG file in the output directory, so that I can use the images in downstream workflows without any additional conversion.

#### Acceptance Criteria

1. WHEN Nova_Canvas returns one or more Base64-encoded images, THE CLI SHALL decode each image and write it as a PNG file to the Output_Directory. PNG is the only supported output format.
2. THE CLI SHALL name each Image_File using the pattern `<timestamp>-<index>.png`, where `<timestamp>` is the ISO 8601 date-time of the invocation (formatted as `YYYYMMDDTHHMMSS`) and `<index>` is a zero-based integer (e.g., `20240101T120000-0.png`).
3. WHEN all Image_Files have been written, THE CLI SHALL print the absolute path of each Image_File to stdout.
4. IF writing any Image_File fails due to a filesystem error, THEN THE CLI SHALL print an error message indicating the failed file path and the reason for failure to stderr and exit with a non-zero exit code.
5. IF the Output_Directory does not exist at the time of writing, THE CLI SHALL attempt to create it (including any missing parent directories); IF creation fails, THE CLI SHALL print an error message indicating the directory could not be created to stderr and exit with a non-zero exit code.

---

### Requirement 11: Control the Number of Images Generated

**User Story:** As a developer, I want to request multiple image variations in a single invocation, so that I can compare different outputs and choose the best result.

#### Acceptance Criteria

1. THE CLI SHALL accept a `--count` argument (short form: `-c`) specifying the number of images to generate in a single request. WHEN `--count` is not provided, THE CLI SHALL default to 1.
2. THE accepted range for `--count` SHALL be 1–5 (inclusive).
3. IF the provided `--count` value is not an integer in the range 1–5 (inclusive), THEN THE CLI SHALL print an error message indicating the invalid value and the accepted range (1–5) to stderr and exit with a non-zero exit code.
4. WHEN `--count` is N, THE CLI SHALL generate exactly N images and write each as a separate Image_File with a unique zero-based index suffix in the filename (e.g., `20240101T120000-0.png`, `20240101T120000-1.png`, ..., `20240101T120000-(N-1).png`).

---

### Requirement 12: Specify the AWS Region

**User Story:** As a developer, I want to explicitly set the AWS region for the Bedrock API call, so that I can target a region where Nova Canvas is available without relying solely on environment configuration.

#### Acceptance Criteria

1. THE CLI SHALL accept a `--region` argument specifying the AWS region string (e.g., `us-east-1`). WHEN `--region` is not provided, THE Bedrock_Client SHALL use `us-east-1` as the region.
2. WHEN `--region` is provided, THE Bedrock_Client SHALL use the specified region value for all API calls, overriding any region set in the environment (e.g., `AWS_DEFAULT_REGION`).
3. IF the provided `--region` value does not match the pattern of a valid AWS region string (lowercase letters, digits, and hyphens, e.g., `us-east-1`), THEN THE CLI SHALL print an error message indicating the value is not a valid AWS region format to stderr and exit with a non-zero exit code.

---

### Requirement 13: Display Help Information

**User Story:** As a developer, I want to run a help command, so that I can quickly discover all available arguments and their descriptions without consulting external documentation.

#### Acceptance Criteria

1. THE CLI SHALL accept a `--help` argument (short form: `-h`).
2. WHEN `--help` is invoked, THE CLI SHALL take precedence over all other arguments (including the positional Markdown file argument), print usage information to stdout describing all supported arguments with their accepted values, default values, and valid ranges, then exit with exit code 0.

---

### Requirement 14: Repository Structure

**User Story:** As a developer, I want the repository organized following Node.js best practices, so that the project is easy to navigate, maintain, and contribute to.

#### Acceptance Criteria

1. THE CLI SHALL be structured with all application source files under a `src/` directory.
2. THE CLI SHALL include a `package.json` that defines the binary entry point (named `nova-image-generator`), scripts (`start`, `lint`), and declares only dependencies that are directly consumed by the CLI source code.
3. THE CLI SHALL include a `.gitignore` file that excludes `node_modules/`, build output directories, OS-generated files (e.g., `.DS_Store`), editor configuration files, and any directories used as default output paths.
4. THE CLI SHALL include a `README.md` that contains at minimum: an overview section, a prerequisites section (AWS credentials setup, Bedrock model access), an installation section, and a usage section with a CLI example for every supported argument.
5. THE CLI entry point SHALL be `src/index.js`, invokable via `node src/index.js` and as the registered npm binary named `nova-image-generator`.
