#!/usr/bin/env node

import { parseCliArgs, randomSeed } from './args.js';
import { loadPrompt } from './prompt.js';
import { generateImage } from './bedrock.js';
import { formatTimestamp, writeImage } from './output.js';

async function main() {
  const args = parseCliArgs();                        // exits on --help
  const prompt = await loadPrompt(args.promptFile);

  // Resolve seed: if user didn't supply one, generate a random seed locally
  // so we can echo it before the API call (the API also returns the seed used).
  const seed = args.seed ?? randomSeed();

  const { image, seed: usedSeed } = await generateImage({ ...args, prompt, seed });

  const timestamp = formatTimestamp();
  const absolutePath = await writeImage(image, args.outputDir, timestamp, args.outputFormat);

  console.log(`Seed: ${usedSeed}`);
  console.log(absolutePath);
}

main().catch(err => {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exit(1);
});
