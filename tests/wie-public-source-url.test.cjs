const assert = require('node:assert/strict');
const test = require('node:test');
const { safeSourceUrl } = require('../wie/assets/live.js');

test('public source links retain valid HTTPS destinations', () => {
  assert.equal(safeSourceUrl('https://www.sec.gov/Archives/edgar/data/1/?a=2#section'),
    'https://www.sec.gov/Archives/edgar/data/1/?a=2#section');
});

test('public source links reject executable and ambiguous destinations', () => {
  for (const value of [
    'javascript:alert(1)', 'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)', 'http://example.com/', '//example.com/',
    ' https://example.com/', 'https://user:password@example.com/',
    'https://', '', null, {},
  ]) assert.equal(safeSourceUrl(value), null, String(value));
});
