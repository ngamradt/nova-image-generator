import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';

// Import the pure buildRequestBody — no SDK call needed for these tests.
import { buildRequestBody } from '../bedrock.js';

const BASE_PARAMS = {
  prompt: 'a scenic mountain landscape',
  aspectRatio: '1:1',
  outputFormat: 'png',
  seed: 42,
  region: 'us-west-2',
};

// ─── buildRequestBody unit tests ────────────────────────────────────────────

describe('buildRequestBody', () => {
  it('includes prompt at top level', () => {
    const body = buildRequestBody({ ...BASE_PARAMS });
    assert.equal(body.prompt, 'a scenic mountain landscape');
  });

  it('sets mode to text-to-image', () => {
    const body = buildRequestBody({ ...BASE_PARAMS });
    assert.equal(body.mode, 'text-to-image');
  });

  it('includes aspect_ratio in the request body', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, aspectRatio: '16:9' });
    assert.equal(body.aspect_ratio, '16:9');
  });

  it('includes aspect_ratio when a non-default value is provided', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, aspectRatio: '9:16' });
    assert.equal(body.aspect_ratio, '9:16');
  });

  it('includes output_format in lowercase', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, outputFormat: 'png' });
    assert.equal(body.output_format, 'png');
  });

  it('includes output_format as jpeg when jpeg is requested', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, outputFormat: 'jpeg' });
    assert.equal(body.output_format, 'jpeg');
  });

  it('omits seed when seed is null', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, seed: null });
    assert.equal(Object.prototype.hasOwnProperty.call(body, 'seed'), false);
  });

  it('omits seed when seed is 0 (means random in Stability API)', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, seed: 0 });
    assert.equal(Object.prototype.hasOwnProperty.call(body, 'seed'), false);
  });

  it('includes seed when a non-zero value is provided', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, seed: 99 });
    assert.equal(body.seed, 99);
  });

  it('omits negative_prompt when negativePrompt is null', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, negativePrompt: null });
    assert.equal(Object.prototype.hasOwnProperty.call(body, 'negative_prompt'), false);
  });

  it('omits negative_prompt when negativePrompt is undefined', () => {
    const body = buildRequestBody({ ...BASE_PARAMS });
    assert.equal(Object.prototype.hasOwnProperty.call(body, 'negative_prompt'), false);
  });

  it('includes negative_prompt when negativePrompt is provided', () => {
    const body = buildRequestBody({ ...BASE_PARAMS, negativePrompt: 'blurry, dark' });
    assert.equal(body.negative_prompt, 'blurry, dark');
  });
});

// ─── Property 13: Optional fields present iff provided ──────────────────────
// Feature: nova-image-generator, Property 13: Optional request fields are included iff provided, omitted otherwise

describe('Property 13: optional fields present iff provided', () => {
  it('negative_prompt appears iff negativePrompt param is supplied', () => {
    fc.assert(
      fc.property(
        fc.record({
          negativePrompt: fc.option(
            fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length > 0),
            { nil: null },
          ),
        }),
        ({ negativePrompt }) => {
          const body = buildRequestBody({ ...BASE_PARAMS, negativePrompt });
          const hasNegPrompt = Object.prototype.hasOwnProperty.call(body, 'negative_prompt');

          assert.equal(hasNegPrompt, negativePrompt != null);
          if (negativePrompt != null) assert.equal(body.negative_prompt, negativePrompt);
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ─── Property 14: Valid negative prompts round-trip to the request body ─────
// Feature: nova-image-generator, Property 14: Valid negative prompts are passed through to the request body

describe('Property 14: negative prompt round-trips to request body', () => {
  it('any valid negativePrompt appears verbatim as negative_prompt', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 1024 }).filter(s => s.trim().length > 0),
        (negativePrompt) => {
          const body = buildRequestBody({ ...BASE_PARAMS, negativePrompt });
          assert.equal(body.negative_prompt, negativePrompt);
        }
      ),
      { numRuns: 100 }
    );
  });
});
