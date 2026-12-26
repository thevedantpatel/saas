import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGstinLocally, validateGstinChecksum } from './gstin';

test('validates real Indian GSTIN checksum & decodes Maharashtra company metadata', () => {
  const parsed = parseGstinLocally('27AAPFU0939F1ZV');
  assert.equal(parsed.validFormat, true);
  assert.equal(parsed.checksumValid, true);
  assert.equal(parsed.stateCode, '27');
  assert.equal(parsed.state, 'Maharashtra');
  assert.equal(parsed.pan, 'AAPFU0939F');
  assert.equal(parsed.entityType, 'Partnership / LLP');
});

test('detects bad checksum digit while preserving format & state info', () => {
  const parsed = parseGstinLocally('24ABCDE1234F1Z0');
  assert.equal(parsed.validFormat, true);
  assert.equal(parsed.stateCode, '24');
  assert.equal(parsed.state, 'Gujarat');
  assert.equal(validateGstinChecksum('24ABCDE1234F1Z0'), false);
});

test('rejects invalid GSTIN format', () => {
  const parsed = parseGstinLocally('NOT-A-GSTIN');
  assert.equal(parsed.validFormat, false);
  assert.equal(parsed.checksumValid, false);
  assert.equal(parsed.state, null);
});
