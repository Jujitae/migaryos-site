'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { stories } = require('../wie/assets/live.js');

const source = {provider:'quotes', provider_symbol:'^EXAMPLE', exchange:'EX', currency:'USD'};
const forecast = {id:'CH-example', title:'CH-example', probability:null, outcome:null, source};

function chartStory(analyses, row = forecast) {
  const data = {diary:[], topics:[], predictions:[], chart:{analyses,forecasts:[row]}, universe:{nodes:[]}};
  return stories(data).find(story => story.id === 'chart-'+row.id);
}

function analysis(symbol, metadata = source) {
  return {symbol,timeframe:'1d',source:metadata,status:'RIGHTS_RESTRICTED'};
}

test('a restricted chart is identifiable through its public series without implying an outcome', () => {
  const story = chartStory([analysis('SAMPLE'),analysis('SAMPLE')]);
  assert.equal(story.title, 'SAMPLE · ^EXAMPLE · CH-example');
  assert.equal(story.star_label, story.title);
  assert.match(story.sections[0].body, /공개 확률 없음/);
  assert.match(story.sections[0].body, /공개 결과 없음/);
});

test('conflicting public names and a different exchange do not identify a historical forecast', () => {
  const cases = [[analysis('ONE'),analysis('TWO')],[analysis('ONE',{...source,exchange:'OTHER'})]];
  for (const rows of cases) assert.equal(chartStory(rows).title, '^EXAMPLE · CH-example');
  assert.equal(chartStory([], {...forecast,source:null}).title,'CH-example');
});

test('a published zero probability and a non-occurrence remain visible', () => {
  const story = chartStory([],{...forecast,title:'Price rose',probability:0,outcome:'did_not_occur'});
  assert.equal(story.star_label,'^EXAMPLE · Price rose · CH-example');
  assert.match(story.sections[0].body,/0\.0%/);
  assert.match(story.sections[0].body,/조건 미충족/);
});
