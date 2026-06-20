import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';
import { fromIni } from '@aws-sdk/credential-providers';
import { NodeHttpHandler } from '@aws-sdk/node-http-handler';

const MODEL_ID = 'stability.stable-image-ultra-v1:1';

/**
 * Build the Stability Image Ultra request body, omitting optional fields when not provided.
 *
 * @param {{
 *   prompt: string,
 *   negativePrompt?: string | null,
 *   aspectRatio?: string,
 *   outputFormat?: string,
 *   seed?: number | null
 * }} params
 * @returns {object} Stability Image Ultra request body
 */
export function buildRequestBody({ prompt, negativePrompt, aspectRatio, outputFormat, seed }) {
  const body = {
    prompt,
    mode: 'text-to-image',
  };

  if (aspectRatio != null) {
    body.aspect_ratio = aspectRatio;
  }

  if (outputFormat != null) {
    body.output_format = outputFormat.toLowerCase();
  }

  // A seed of 0 means "random" in the Stability API, so only include it when
  // the user explicitly supplied a non-zero value.
  if (seed != null && seed !== 0) {
    body.seed = seed;
  }

  if (negativePrompt != null) {
    body.negative_prompt = negativePrompt;
  }

  return body;
}

/**
 * Invoke the Stability Image Ultra model and return a decoded image buffer.
 *
 * @param {{
 *   prompt: string,
 *   negativePrompt?: string | null,
 *   aspectRatio?: string,
 *   outputFormat?: string,
 *   seed?: number | null,
 *   region: string,
 *   profile?: string | null
 * }} params
 * @returns {Promise<{ image: Buffer, seed: number }>} Decoded image buffer and seed used
 */
export async function generateImage(params) {
  const { region, profile } = params;

  const clientConfig = {
    region,
    requestHandler: new NodeHttpHandler({ requestTimeout: 300_000 }),
  };

  // Use a named profile from ~/.aws/credentials when --profile is supplied
  if (profile != null) {
    clientConfig.credentials = fromIni({ profile });
  }

  const client = new BedrockRuntimeClient(clientConfig);

  const body = buildRequestBody(params);

  let rawBody;
  try {
    const command = new InvokeModelCommand({
      modelId: MODEL_ID,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(body),
    });

    const result = await client.send(command);
    rawBody = result.body;
  } catch (err) {
    const code = err.name ?? err.code ?? 'UnknownError';
    const message = err.message ?? 'Unknown error';
    throw new Error(`Bedrock API error [${code}]: ${message}`);
  }

  // Parse the Uint8Array response body
  const response = JSON.parse(Buffer.from(rawBody).toString('utf8'));

  // Check for content-filter or inference errors via finish_reasons
  const finishReason = response.finish_reasons?.[0];
  if (finishReason != null) {
    throw new Error(`Bedrock API error: ${finishReason}`);
  }

  const imageBuffer = Buffer.from(response.images[0], 'base64');
  const usedSeed = response.seeds?.[0] ?? params.seed ?? 0;

  return { image: imageBuffer, seed: usedSeed };
}
