import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';
import { fromIni } from '@aws-sdk/credential-providers';
import { NodeHttpHandler } from '@aws-sdk/node-http-handler';

const MODEL_ID = 'amazon.nova-canvas-v1:0';

/**
 * Build the Nova Canvas request body, omitting optional fields when not provided.
 *
 * @param {{
 *   prompt: string,
 *   negativePrompt?: string | null,
 *   style?: string | null,
 *   width: number,
 *   height: number,
 *   quality: string,
 *   cfgScale: number,
 *   seed: number,
 *   count: number
 * }} params
 * @returns {object} Nova Canvas request body
 */
export function buildRequestBody({ prompt, negativePrompt, style, width, height, quality, cfgScale, seed, count }) {
  const textToImageParams = { text: prompt };

  // Only include optional fields when explicitly provided
  if (negativePrompt != null) {
    textToImageParams.negativeText = negativePrompt;
  }
  if (style != null) {
    textToImageParams.style = style;
  }

  return {
    taskType: 'TEXT_IMAGE',
    textToImageParams,
    imageGenerationConfig: {
      width,
      height,
      quality,
      cfgScale,
      seed,
      numberOfImages: count,
    },
  };
}

/**
 * Invoke the Nova Canvas model and return decoded image buffers.
 *
 * @param {{
 *   prompt: string,
 *   negativePrompt?: string | null,
 *   style?: string | null,
 *   width: number,
 *   height: number,
 *   quality: string,
 *   cfgScale: number,
 *   seed: number,
 *   count: number,
 *   region: string,
 *   profile?: string | null
 * }} params
 * @returns {Promise<Buffer[]>} Array of PNG image buffers (length = count)
 */
export async function generateImages(params) {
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

  if (response.error) {
    const { code = 'UnknownError', message = response.error } = response.error;
    throw new Error(`Bedrock API error [${code}]: ${message}`);
  }

  return response.images.map(b64 => Buffer.from(b64, 'base64'));
}
