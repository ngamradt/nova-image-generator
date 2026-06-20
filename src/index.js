#!/usr/bin/env node

import { parseCliArgs, randomSeed } from './args.js';
import { loadPrompt } from './prompt.js';
import { validateDimensions } from './validate.js';
import { generateImages } from './bedrock.js';
import { formatTimestamp, writeImages } from './output.js';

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
