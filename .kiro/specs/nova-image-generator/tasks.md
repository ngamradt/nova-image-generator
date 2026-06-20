# Implementation Plan: nova-image-generator

## Overview

Implement a Node.js CLI tool that generates images via the Amazon Nova Canvas model on AWS Bedrock. The pipeline flows through five modules (`args.js`, `prompt.js`, `validate.js`, `bedrock.js`, `output.js`) orchestrated by `src/index.js`. All modules are implemented incrementally, with property-based tests (fast-check) and unit tests (node:test) co-located under `src/__tests__/`.

## Tasks

- [x] 1. Set up repository structure and project scaffolding
  - Create `src/`, `src/__tests__/` directories
  - Create `package.json` with `name`, `version`, `type: "module"`, `bin.nova-image-generator`, `scripts` (`start`, `lint`, `test`), and `devDependencies` (`fast-check`)
  - Create `.gitignore` excluding `node_modules/`, OS files, editor files, and default output directories
  - Create a stub `src/index.js` that simply prints "not implemented" and exits 0 (will be filled in during wiring step)
  - _Requirements: 14.1, 14.2, 14.3, 14.5_

- [x] 2. Implement argument parsing (`src/args.js`)
  - [x] 2.1 Implement `parseCliArgs` using `util.parseArgs`
    - Define the full option schema (all flags, short aliases, types, defaults as documented in the design)
    - Detect `--help` / `-h` first: print usage text to stdout and call `process.exit(0)`
    - Collect the positional `promptFile` argument; throw if missing
    - Coerce string→number for `--width`, `--height`, `--cfg-scale`, `--seed`, `--count`
    - Validate per-field: quality enum, style enum, cfg-scale range, seed range/type, count range, region pattern, negative-prompt length/whitespace
    - Export `randomSeed()` (used by `index.js` when `--seed` is not supplied)
    - _Requirements: 1.1, 4.1, 4.2, 5.1–5.3, 6.1–6.3, 7.1–7.3, 8.1, 8.3, 8.5, 11.1–11.3, 12.1–12.3, 13.1–13.2_

  - [ ]* 2.2 Write property tests for `parseCliArgs` (args.property.test.js)
    - **Property 8: Invalid enum values (quality, style) are always rejected**
    - **Validates: Requirements 4.1, 4.2, 7.2, 7.3**
    - **Property 9: cfg-scale values outside [1.1, 10.0] are always rejected**
    - **Validates: Requirements 5.2**
    - **Property 10: Randomly generated seeds always fall within valid range**
    - **Validates: Requirements 6.2**
    - **Property 11: Invalid seed values are always rejected**
    - **Validates: Requirements 6.3**
    - **Property 15: Negative prompts exceeding 1024 characters are always rejected**
    - **Validates: Requirements 8.3**
    - **Property 16: Whitespace-only negative prompts are always rejected**
    - **Validates: Requirements 8.5**
    - **Property 19: --count values outside [1, 5] are always rejected**
    - **Validates: Requirements 11.2**
    - **Property 20: Invalid AWS region formats are always rejected**
    - **Validates: Requirements 12.3**

  - [ ]* 2.3 Write unit tests for `parseCliArgs` (args.unit.test.js)
    - Test `--help` exits 0 and prints usage
    - Test all defaults applied when no flags given
    - Test `--output-dir` default is `process.cwd()`
    - Test `--region` default is `us-east-1`, `--quality` default is `premium`, `--cfg-scale` default is 6.5, `--count` default is 1, `--width`/`--height` defaults are 2048
    - _Requirements: 1.1, 2.1, 2.2, 3.1, 3.2, 4.1, 4.3, 5.1, 5.4, 6.1, 11.1, 12.1, 13.1_

- [x] 3. Implement Markdown prompt loading (`src/prompt.js`)
  - [x] 3.1 Implement `loadPrompt`
    - Read file via `fs/promises`; throw descriptive `Error` if not found
    - Throw if file content is empty or whitespace-only
    - Apply regex stripping pipeline (fences → inline code → headings → horizontal rules → blockquotes → bold → italic → collapse blank lines → trim)
    - Throw if post-strip content is empty or whitespace-only
    - Truncate to 1024 chars and write warning to stderr if over limit; return the (possibly truncated) plain-text prompt
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_

  - [ ]* 3.2 Write property tests for `loadPrompt` (prompt.property.test.js)
    - **Property 1: Whitespace-only file content is always rejected**
    - **Validates: Requirements 1.4**
    - **Property 2: Markdown syntax stripping preserves plain text content**
    - **Validates: Requirements 1.5**
    - **Property 3: Prompts exceeding 1024 characters are truncated to exactly 1024**
    - **Validates: Requirements 1.7**

  - [ ]* 3.3 Write unit tests for `loadPrompt` (prompt.unit.test.js)
    - Test file not found throws descriptive error
    - Test valid Markdown file is read and stripped correctly (headings, bold, italic, fences, blockquotes, inline code, horizontal rules)
    - _Requirements: 1.3, 1.5_

- [x] 4. Implement cross-field dimension validation (`src/validate.js`)
  - [x] 4.1 Implement `validateDimensions`
    - Check each dimension is a positive integer divisible by 16; throw with descriptive message if not
    - Check each dimension is in range 320–4096; throw if not
    - Check `max(w,h) / min(w,h) <= 4`; throw if exceeded
    - Check `w * h <= 4,194,304`; throw if exceeded
    - Apply checks in the order specified in the design
    - _Requirements: 3.3, 3.4, 3.5, 3.6_

  - [ ]* 4.2 Write property tests for `validateDimensions` (validate.property.test.js)
    - **Property 4: Non-divisible-by-16 dimension values are always rejected**
    - **Validates: Requirements 3.3**
    - **Property 5: Out-of-range dimension values are always rejected**
    - **Validates: Requirements 3.4**
    - **Property 6: Dimension pairs violating the 4:1 aspect ratio are always rejected**
    - **Validates: Requirements 3.5**
    - **Property 7: Dimension pairs exceeding the pixel budget are always rejected**
    - **Validates: Requirements 3.6**

- [x] 5. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement Bedrock invocation (`src/bedrock.js`)
  - [x] 6.1 Implement `generateImages` and `buildRequestBody`
    - Construct `BedrockRuntimeClient` with `{ region, requestHandler: { requestTimeout: 300_000 } }` using `NodeHttpHandler` from `@aws-sdk/node-http-handler`
    - Build the request body using `buildRequestBody`, omitting `negativeText` and `style` entirely when not provided
    - Send `InvokeModelCommand` with model ID `amazon.nova-canvas-v1:0`, `contentType: 'application/json'`, `accept: 'application/json'`
    - Parse the response `Uint8Array` body; throw descriptive error if the response contains `error` or if the API call fails (propagate code and message)
    - Return `response.images.map(b64 => Buffer.from(b64, 'base64'))`
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7_

  - [ ]* 6.2 Write unit tests for `buildRequestBody` and `generateImages` (bedrock.unit.test.js)
    - **Property 13: Optional request fields are included iff provided, omitted otherwise** (use fc.record with optional style/negativePrompt)
    - **Validates: Requirements 7.4, 8.4, 9.4**
    - **Property 14: Valid negative prompts are passed through to the request body**
    - **Validates: Requirements 8.2**
    - Test client is constructed with 300s timeout
    - Test model ID is `amazon.nova-canvas-v1:0`
    - Test API error propagates with error code and message
    - _Requirements: 8.2, 9.1–9.5_

- [x] 7. Implement image output (`src/output.js`)
  - [x] 7.1 Implement `writeImages`
    - Create the output directory (including intermediate dirs) with `fs/promises.mkdir({ recursive: true })`; throw with descriptive error if creation fails
    - Validate the path is a directory and is writable; throw appropriate errors if not
    - Generate filenames as `${timestamp}-${index}.png` for zero-based indices
    - Write each `Buffer` as a PNG file; throw descriptive error on write failure
    - Return array of absolute paths via `path.resolve`
    - Export `formatTimestamp()` helper that produces `YYYYMMDDTHHMMSS` from `new Date().toISOString()`
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 10.1, 10.2, 10.3, 10.4, 10.5, 11.4_

  - [ ]* 7.2 Write property tests for `writeImages` and filename generation (output.property.test.js)
    - **Property 12: Seed value is always echoed as "Seed: N"**
    - **Validates: Requirements 6.4**
    - **Property 17: Base64 image decoding is a faithful round-trip**
    - **Validates: Requirements 10.1**
    - **Property 18: File count and filename indices always match the requested count**
    - **Validates: Requirements 10.2, 11.4**

  - [ ]* 7.3 Write unit tests for `writeImages` (output.unit.test.js)
    - Test creates output directory if it doesn't exist
    - Test prints absolute paths to stdout after writing
    - Test file write failure throws descriptive error
    - _Requirements: 2.3, 10.3, 10.4_

- [x] 8. Wire modules together in `src/index.js`
  - [x] 8.1 Implement the `main()` pipeline
    - Call `parseCliArgs()` (handles `--help` internally)
    - Call `loadPrompt(args.promptFile)`
    - Call `validateDimensions(args)`
    - Resolve seed: `args.seed ?? randomSeed()`
    - Call `generateImages({ ...args, prompt, seed })`
    - Call `formatTimestamp()` then `writeImages(images, args.outputDir, timestamp)`
    - Print `Seed: ${seed}` and each absolute path to stdout
    - Wrap in `main().catch(err => { process.stderr.write(...); process.exit(1); })`
    - Verify `node src/index.js --help` and `node src/index.js --help` exit cleanly
    - _Requirements: 1.1–1.7, 2.1–2.6, 3.1–3.8, 4.1–4.3, 5.1–5.4, 6.1–6.4, 7.1–7.4, 8.1–8.5, 9.1–9.7, 10.1–10.5, 11.1–11.4, 12.1–12.3_

- [x] 9. Add README.md and finalize repository
  - [x] 9.1 Write `README.md`
    - Include: overview section, prerequisites (AWS credentials setup, Bedrock model access), installation section, usage section with a CLI example for every supported argument
    - _Requirements: 14.4_

- [x] 10. Final checkpoint — Ensure all tests pass
  - Run `node --test src/__tests__/**/*.test.js` and confirm all tests pass; ask the user if any questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests use `fast-check` (devDependency only) with `numRuns: 100`
- Unit tests use the Node.js built-in `node:test` runner — no Jest or Vitest needed
- The design uses ES modules (`type: "module"` in package.json); all source files use `import`/`export`
- `@aws-sdk/client-bedrock-runtime` and `@aws-sdk/node-http-handler` are the only runtime dependencies

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "3.1", "4.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "3.2", "3.3", "4.2"] },
    { "id": 3, "tasks": ["6.1", "7.1"] },
    { "id": 4, "tasks": ["6.2", "7.2", "7.3"] },
    { "id": 5, "tasks": ["8.1"] },
    { "id": 6, "tasks": ["9.1"] }
  ]
}
```
