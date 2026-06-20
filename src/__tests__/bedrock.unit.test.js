import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';

// ─── Helpers ────────────────────────────────────────────────────────────────

// Import the pure buildRequestBody separately — no SDK call needed for these.
import { buildRequestBody } from '../bedrock.js';

const BASE_PARAMS = {
  prompt: 'a scenic mountain landscape',
  width: 1024,
  height: 1024,
  quality: 'premium',
  cfgScale: 6.5,
  seed: 42,
  count: 1,
  region: 'us-east-1',
};

// ─── buildRequestBody unit tests ────────────────────────────────────────────

describe('buildRequestBody', () => {
  it('produces the correct taskType and top-level shape', () => {
    const body = buildRequestBody({ ...BASE_PARAMS });
    assert.equal(body.taskType, 'TEXT_IMAGE');
    assert.ok(body.textToImageParams);
    assert.ok(body.imageGenerationConfig);
  });

  it('maps prompt to textToImageParams.text', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, prompt: 'hello world' });
    assert.equal(body.textToImageParams.text, 'hello world');
  });

  it('maps count to imageGenerationConfig.numberOfImages', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, count: 3 });
    assert.equal(body.imageGenerationConfig.numberOfImages, 3);
  });

  it('maps cfgScale to imageGenerationConfig.cfgScale', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, cfgScale: 8.0 });
    assert.equal(body.imageGenerationConfig.cfgScale, 8.0);
  });

  it('omits negativeText when negativePrompt is null', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, negativePrompt: null });
    assert.equal(Object.prototype.hasOwnProperty.call(body.textToImageParams, 'negativeText'), false);
  });

  it('omits negativeText when negativePrompt is undefined', () => {
    const body = buildRequestBody({ ...BASE_PARAMS });
    assert.equal(Object.prototype.hasOwnProperty.call(body.textToImageParams, 'negativeText'), false);
  });

  it('includes negativeText when negativePrompt is provided', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, negativePrompt: 'blurry, dark' });
    assert.equal(body.textToImageParams.negativeText, 'blurry, dark');
  });

  it('omits style when style is null', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, style: null });
    assert.equal(Object.prototype.hasOwnProperty.call(body.textToImageParams, 'style'), false);
  });

  it('omits style when style is undefined', () => {
    const body = buildRequestBody({ ...BASE_PARAMS });
    assert.equal(Object.prototype.hasOwnProperty.call(body.textToImageParams, 'style'), false);
  });

  it('includes style when style is provided', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, style: 'PHOTOREALISM' });
    assert.equal(body.textToImageParams.style, 'PHOTOREALISM');
  });

  it('includes both negativeText and style when both are provided', () => {
    const body = buildRequestBody({
      ...BASE_PARAMS,
      negativePrompt: 'ugly, distorted',
      style: 'FLAT_VECTOR_ILLUSTRATION',
    });
    assert.equal(body.textToImageParams.negativeText, 'ugly, distorted');
    assert.equal(body.textToImageParams.style, 'FLAT_VECTOR_ILLUSTRATION');
  });
});

// ─── Property 13: Optional fields present iff provided ──────────────────────
// Feature: nova-image-generator, Property 13: Optional request fields are included iff provided, omitted otherwise

describe('Property 13: optional fields present iff provided', () => {
  it('style and negativeText appear iff their params are supplied', () => {
    fc.assert(
      fc.property(
        fc.record({
          style: fc.option(fc.constantFrom(
            '3D_ANIMATED_FAMILY_FILM', 'PHOTOREALISM', 'FLAT_VECTOR_ILLUSTRATION',
          ), { nil: null }),
          negativePrompt: fc.option(
            fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length > 0),
            { nil: null },
          ),
        }),
        ({ style, negativePrompt }) => {
          const body = buildRequestBody({ ...BASE_PARAMS, style, negativePrompt });
          const hasStyle = Object.prototype.hasOwnProperty.call(body.textToImageParams, 'style');
          const hasNegText = Object.prototype.hasOwnProperty.call(body.textToImageParams, 'negativeText');

          assert.equal(hasStyle, style != null);
          assert.equal(hasNegText, negativePrompt != null);

          if (style != null) assert.equal(body.textToImageParams.style, style);
          if (negativePrompt != null) assert.equal(body.textToImageParams.negativeText, negativePrompt);
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ─── Property 14: Valid negative prompts round-trip to the request body ─────
// Feature: nova-image-generator, Property 14: Valid negative prompts are passed through to the request body

describe('Property 14: negative prompt round-trips to request body', () => {
  it('any valid negativePrompt appears verbatim as negativeText', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 1024 }).filter(s => s.trim().length > 0),
        (negativePrompt) => {
          const body = buildRequestBody({ ...BASE_PARAMS, negativePrompt });
          assert.equal(body.textToImageParams.negativeText, negativePrompt);
        }
      ),
      { numRuns: 100 }
    );
  });
});
