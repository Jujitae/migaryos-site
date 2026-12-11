(function () {
  'use strict';
  const PRIMARY = 'https://raw.githubusercontent.com/Jujitae/migaryos-site/refs/heads/wie-live-data/wie/live.json';
  const CHART_RIGHTS_NOTE = '이용권에 따라 관측 시각과 출처를 공개합니다.';
  const LABELS = {SUCCESS:'실행 확인', SOURCE_GAPS:'일부 운영 자료 확인 실패', NO_CANDIDATE:'검사 완료 · 후보 없음',
    NEVER:'실행 전', RUNNING:'실행 중', FAILED:'실행 실패', TIMED_OUT:'실행 시간 초과', STOPPED:'운영 정지',
    INTERRUPTED:'이전 실행 중단', BLOCKED:'운영 확인 중단',
    COMPLETE:'자동 실행 완료', COMPLETE_WITH_SOURCE_GAPS:'실행 완료 · 일부 자료 확인 실패', WAITING_FOR_FRESH_SOURCE:'새 자료를 기다립니다',
    WAITING_FOR_DIARY_LEARNING:'확정 결과의 일기 반영 대기', WAITING_FOR_NEXT_CYCLE:'다음 실행 대기',
    BLOCK:'확인이 중단됐습니다', UNAVAILABLE:'아직 확인하지 못했습니다',
    occurred:'조건 충족', did_not_occur:'조건 미충족', partial:'일부 충족',
    invalid:'무효', unresolvable:'판단 불가', INSUFFICIENT_DATA:'비교할 결과 부족',
    unverifiable:'판정 근거 부족', PARTIAL:'일부 자료 확인', SOURCE_FAILURE:'자료 확인 실패',
    COVERAGE_GAPS:'일부 자산 자료 없음', DISABLED:'자료 연결 대기', NO_CLOSED_BARS:'확정된 가격 봉 없음',
    RIGHTS_RESTRICTED:'가격 공개 제한', ANALYZED:'계산 완료', INSUFFICIENT_PIVOTS:'기준 고저점 부족', DESCRIPTIVE_ONLY:'쌓인 표본의 비교 결과',
    NO_SIMULATED_HIT:'합성 경로에서 목표 도달 없음', RARE_TAIL_UNSTABLE:'도달 경로가 적어 시점 추정 불안정',
    MODEL_ESTIMATE_ONLY:'합성 경로의 조건부 시점 추정', AT_TARGET:'기준 가격이 목표에 도달한 상태',
    OBSERVED_GAIN:'비교 표본에서 개선 관측', NO_OBSERVED_GAIN:'비교 표본에서 개선 미관측',
    FITTED:'학습 반영', VERIFIED:'기록 대조 통과', STALE:'오래된 기록', FRESH:'최근 관측', SOURCE_UNAVAILABLE:'자료 확인 실패'};
  const label = value => LABELS[value] || value || '미확정';
  const outcomeLabel = value => value ? label(value) : '공개 결과 없음';
  const YAHOO_DAILY_CUTOFF_LABEL = 'WIE 일봉 판독 기준 시각';
  const YAHOO_DAILY_CUTOFF_NOTE = 'WIE는 Yahoo 일봉을 해당 봉 날짜의 다음 UTC 자정부터 판독합니다.';
  function isYahooDailySource(source) {
    const url = source?.url || '';
    return source?.kind === 'market_data_provider'
      && /^https:\/\/query[12]\.finance\.yahoo\.com\/v8\/finance\/chart\/[^/?#]+\?/.test(url)
      && /[?&]interval=1d(?:&|$)/.test(url);
  }
  const num = value => typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('ko-KR') : '미확인';
  const percent = value => typeof value === 'number' ? (value * 100).toFixed(1) + '%' : '미확인';
  const conditionText = c => ({close:'종가',low:'저가',high:'고가'}[c.field]||c.field)+' '+
    ({gt:'>',lt:'<',gte:'≥',lte:'≤'}[c.operator]||c.operator)+' '+num(c.value);
  const time = value => value && Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('ko-KR', {
    timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false
  }).format(new Date(value)) + ' KST' : '미확인';

  function valid(data) {
    return data?.schema === 'wie.public-live/1' && ['VERIFIED','BLOCK'].includes(data.integrity?.status) &&
      Number.isFinite(Date.parse(data.generated_at)) && Array.isArray(data.diary) &&
      Array.isArray(data.predictions) && Array.isArray(data.topics) && Array.isArray(data.universe?.nodes) &&
      (data.integrity.status === 'BLOCK' || (
        Number.isFinite(Date.parse(data.observed_at)) &&
        Number.isFinite(data.freshness?.stale_after_seconds) && data.freshness.stale_after_seconds > 0
      ));
  }
  function usableSnapshot(data, now = Date.now()) {
    if (!valid(data)) return false;
    const latest = now + 300000;
    return Date.parse(data.generated_at) <= latest &&
      (data.integrity.status === 'BLOCK' || Date.parse(data.observed_at) <= latest);
  }
  function freshness(data, now = Date.now(), connection = 'primary') {
    if (!valid(data) || data.integrity.status !== 'VERIFIED') return {state:'UNAVAILABLE',text:'기록을 검증하지 못했습니다. 마지막 성공을 현재 상태로 표시하지 않습니다.'};
    const observed = Date.parse(data.observed_at), generated = Date.parse(data.generated_at);
    if (!Number.isFinite(observed) || observed > now + 300000 || generated > now + 300000) {
      return {state:'UNAVAILABLE',text:'기록 시각과 현재 시각이 맞지 않아 최신 여부를 판단할 수 없습니다.'};
    }
    const stale = now - observed > data.freshness.stale_after_seconds * 1000;
    let text = stale ? '마지막 실행 확인에서 2시간이 지났습니다. 현재 실행 상태를 뜻하지 않습니다.' : '최근 자동 실행 기록입니다. 자료별 관측 시각은 각 기록에서 확인하세요.';
    const publicationDelayed = now - generated > 1200000;
    if (publicationDelayed) text += ' 공개 기록 갱신도 20분 이상 지연됐습니다.';
    if (connection === 'embedded') text = '자동 갱신 경로를 확인 중입니다. 저장된 공개 기록을 먼저 표시합니다. ' + text;
    else if (connection !== 'primary') text = '자동 갱신 경로에 연결하지 못해 저장된 공개 기록을 표시합니다. ' + text;
    if (data.run?.status === 'BLOCK') text = '마지막 자동 실행이 중단됐습니다. ' + text;
    return {state:stale?'STALE':publicationDelayed?'PUBLICATION_DELAYED':connection !== 'primary'?'CONNECTION_ERROR':'FRESH',text};
  }
  function chartTrackingIndex(row) {
    if (row.symbol !== 'SOXX' || row.source?.provider !== 'yahoo' || row.source.provider_symbol !== 'SOXX') return null;
    return {
      title:'추종 지수 이력',
      body:'SOXX는 2021년 6월 21일 PHLX 반도체 지수(SOX)에서 ICE Semiconductor Index로 추종 지수를 변경했습니다. 이 ICE 지수는 2023년 11월 3일 NYSE Semiconductor Index로 이름이 바뀌었습니다.',
      sources:[
        {label:'iShares 추종 지수 변경 공시',url:'https://www.sec.gov/Archives/edgar/data/1100663/000119312521194045/d165098d497k.htm'},
        {label:'ICE 지수 명칭 변경 공지',url:'https://www.ice.com/publicdocs/ice/notifications/adhoc/110000725074/ICEBIO_ICESEMI_Index_Name_Changes_20231013.pdf'}
      ]
    };
  }
  function stories(data) {
    const cards = new Map([...data.topics,...(data.canonical_chart||[])].map(p => [p.id,p]));
    const items = [];
    for (const d of data.diary) items.push({id:'diary-'+d.day,star_label:d.day+' 일기',title:d.day+' 일기',
      kind:'검증한 일기의 공개 요약',summary:`이날 관측한 자료 ${num(d.mentions_observed)}건, 판단 후보 ${num(d.candidates)}건, 새 결과 ${num(d.resolved)}건입니다.`,
      times:[{label:'일기 대상 날짜',value:d.day},{label:'일기 생성 시각',value:time(d.generated_at)}],
      sections:[{title:'이번 일기에 남긴 결과',body:`새 예측 ${num(d.new_predictions)}건 · 조건대로 결과까지 확인한 기록 ${num(d.closed_loops)}건 · 자료 오류 ${num(d.source_errors)}건입니다.`},
        {title:'해석의 한계',body:'후보는 사건 확정이 아니며, 자료가 늘었다는 사실만으로 학습이나 예측력 향상을 주장하지 않습니다.'}],
      sources:[{label:'날짜별 기록 펼치기',url:'https://migaryos.com'+d.href}],node_labels:[]});
    for (const raw of data.predictions) {
      const p = cards.get(raw.id) || raw;
      items.push(predictionStory(p, raw));
    }
    const instruments = chartInstrumentNames(data.chart || {});
    for (const c of data.chart?.forecasts || []) {
      items.push(predictionStory(c,c,'chart-',chartForecastTitle(c,instruments)));
    }
    for (const c of data.chart?.analyses || []) {
      const restricted = c.status === 'RIGHTS_RESTRICTED';
      const trackingIndex = chartTrackingIndex(c);
      const capture = matchingChartCapture(c, data.chart.asset_statuses);
      const times = [{label:'계산 시각',value:time(c.as_of)}];
      if (restricted) times.push({label:'입력 봉 마감 시각',value:time(c.data_as_of)});
      if (restricted && c.source) times.push(
        {label:'출처 관측 시각',value:time(c.source.observed_at)},
        {label:isYahooDailySource(c.source) ? YAHOO_DAILY_CUTOFF_LABEL : '출처 마지막 자료 시각',
          value:time(c.source.data_as_of)});
      items.push({id:'analysis-'+c.symbol+'-'+c.timeframe,
        star_label:c.symbol+' · '+c.timeframe,title:c.symbol+' · '+c.timeframe,
        kind:restricted ? label(c.status) : '가격 자료에서 계산한 관찰',
        summary:restricted ? CHART_RIGHTS_NOTE : '기준 가격 '+num(c.price)+' · 입력 봉 마감 '+time(c.data_as_of),
        times,
        sections:[...(capture ? [{title:'원천 자료 상태',body:chartSourceLabel(capture.status)}] : []),
          ...(restricted ? [] : [{title:'관찰한 가격대',body:'지지 '+(c.support||[]).map(z=>num(z.price)).join(', ')+' · 저항 '+(c.resistance||[]).map(z=>num(z.price)).join(', ')},
          {title:'해석의 한계',body:'과거 가격에서 고저점과 채널을 계산한 값입니다. 미래의 적중률이나 인과관계를 입증하지 않습니다.'}]),
          ...(trackingIndex ? [{title:trackingIndex.title,body:trackingIndex.body}] : [])],
        sources:[{label:'차트 기록 상세',url:'https://migaryos.com/wie/status/#chart-'+c.symbol+'-'+c.timeframe},
          ...(c.source?.url?[{label:c.source.attribution||'자료 출처',url:c.source.url}]:[]),...(trackingIndex?.sources || [])],node_labels:[]});
    }
    for (const h of data.chart?.hypotheses || []) items.push({id:'hypothesis-'+h.id,star_label:h.symbol+' 목표 가격 가설',title:h.symbol+' 목표 가격 가설',
      kind:'운영자 가설 · 실제 확률 미산출',summary:conditionText(h.target)+' · '+label(h.timing.status),
      times:[{label:'모형 계산 시각',value:time(h.observed_at)}],
      sections:[{title:'모형 결과를 읽는 법',body:'과거 수익률로 만든 합성 경로의 도달 빈도입니다. 목표에 도달한 경로가 없더라도 실제 하락 가능성이 0이라는 뜻은 아닙니다.'},
        ...(h.counterevidence||[]).map(s=>({title:'가설의 한계',body:s}))],
      sources:[{label:'기간별 합성 경로와 무효화 조건',url:'https://migaryos.com/wie/status/#hypothesis-'+h.id}],node_labels:[]});
    return items;
  }
  function outcomeSources(card, raw) {
    const refs = card.outcome_source_refs || raw.outcome_source_refs;
    if(!raw.outcome || !Array.isArray(refs))return [];
    return refs.filter(ref => typeof ref?.url==='string' && ref.url.startsWith('https://'));
  }
  const filingUrl = ref => typeof ref.filing_url==='string' && /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/\d{10}-\d{2}-\d{6}-index\.html$/.test(ref.filing_url) ? ref.filing_url : null;
  const predictionCounterevidence = p => Array.isArray(p.counterevidence)
    ? p.counterevidence.filter(note => typeof note === 'string' && note.trim()) : [];
  function predictionStory(p, raw, prefix='prediction-', title=p.title) {
    const sources = p.source?.url ? [{label:p.source.attribution||'근거 출처 열기',url:p.source.url}] : [];
    const times = [{label:'등록 시각',value:time(p.issued_at)},{label:'결과 기한',value:time(p.expires_at)},
      {label:'WIE 자료 확인 시각',value:time(p.source?.observed_at)},
      {label:'자료 관측일',value:p.source?.data_date||'미확인'}];
    const sections = [{title:'무엇을 예상하나요?',body:`등록 확률 ${prefix === 'chart-' ? chartProbability(p.probability) : percent(p.probability)} · 현재 결과 ${outcomeLabel(raw.outcome)}`},
      {title:'왜 이 예측을 살피나요?',body:p.rationale},{title:'어떤 방법으로 판단하나요?',body:p.method}];
    const counterevidence = predictionCounterevidence(p);
    if (counterevidence.length) sections.push({title:'반대 근거',body:counterevidence.join(' ')});
    const outcomeRefs = outcomeSources(p,raw);
    if (raw.outcome) {
      times.push({label:'결과 기록 시각',value:time(raw.resolved_at)});
      if (!outcomeRefs.length) sections.push({title:'판정 근거',body:'공개 판정 자료 없음'});
    }
    for (const [index, ref] of outcomeRefs.entries()) {
      const evidenceLabel = outcomeRefs.length === 1 ? '판정 자료 확보 시각' : `판정 자료 ${index + 1} 확보 시각`;
      times.push({label:evidenceLabel,value:time(ref.observed_at)});
      sources.push({label:ref.attribution ? '판정 근거 · '+ref.attribution : '판정 근거 열기',url:ref.url});
      const filing = filingUrl(ref);
      if(filing)sources.push({label:'SEC 판정 공시 열기',url:filing});
    }
    return {id:prefix+p.id,star_label:title?.endsWith(p.id) ? title : title+' · '+p.id,title,kind:'예측 기록 '+raw.id+' · '+outcomeLabel(raw.outcome),
      summary:p.statement || '기존 원장에 등록된 예측의 공개 요약입니다. 원문은 이 화면에 공개하지 않습니다.',
      times,sections,sources,node_labels:[raw.id]};
  }
  const api = {valid,freshness,stories,time,label,safeSourceUrl,PRIMARY};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  window.WIEPublic = api;
  let current = usableSnapshot(window.WIE_INITIAL) ? window.WIE_INITIAL : null;
  let connection = 'embedded', busy = false, version = '';
  let handledHash = null;
  const el = (tag,text,cls) => {const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const byId = id => document.getElementById(id);
  function replace(id,children) {const n=byId(id);if(n)n.replaceChildren(...children);}
  function note(text) {return el('p',text,'note');}
  function detail(id,title) {
    const d=el('details');d.id=id;d.append(el('summary',title));return d;
  }
  function facts(entries) {
    const dl=el('dl',undefined,'detail-facts');
    for(const [key,value] of entries){const row=el('div');row.append(el('dt',key),el('dd',value));dl.append(row);}return dl;
  }
  function safeSourceUrl(value) {
    if (typeof value !== 'string' || !/^https:\/\//i.test(value)) return null;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : null;
    } catch { return null; }
  }
  function sourceLink(p, text='근거 출처 열기') {
    const url = safeSourceUrl(p?.url);
    if(!url)return note('공개 출처 링크를 확인할 수 없습니다.');
    const a=el('a',text.endsWith('↗')?text:text+' ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';
    const citation=el('div',undefined,'source-citation');citation.append(a);
    if(p.attribution)citation.append(note(p.attribution));return citation;
  }
  function sourceInfo(source) {
    if(!source)return note('출처 세부 정보는 아직 공개되지 않았습니다.');
    const div=el('section',undefined,'source-info');
    const provider={yahoo:'Yahoo Finance',kraken:'Kraken'}[source.provider]||source.provider||'미확인';
    const kind={official_public:'해당 제공자의 공개 API',market_data_provider:'시장자료 제공자',legacy_authority:'기존 예측의 지정 출처'}[source.kind]||'미확인';
    const adjustment={provider_quote_ohlc_split_adjusted_no_adjclose_mixing:'제공자의 OHLC 사용 · 별도 수정종가 열과 혼합하지 않음',spot_unadjusted_no_dividends:'현물 시세 그대로 사용',provider_adjustment_unknown:'가격 조정 방식 미확인'}[source.adjustment]||source.adjustment||'미확인';
    const daily = isYahooDailySource(source);
    div.append(facts([['자료 제공자',provider],['출처 구분',kind],['제공자 종목',source.provider_symbol||'미확인'],['표시 통화',source.currency||'미확인'],['WIE 자료 확인',time(source.observed_at)],[daily ? YAHOO_DAILY_CUTOFF_LABEL : '마지막 자료 시각',time(source.data_as_of)],['가격 조정',adjustment]]));
    if (daily && source.data_as_of) div.append(note(YAHOO_DAILY_CUTOFF_NOTE));
    if(source.identity_note)div.append(note('종목 구분: '+source.identity_note));
    if(source.source_identity){const identity=typeof source.source_identity==='string'?source.source_identity:source.source_identity.sha256;div.append(el('code','출처 구분 식별자 '+identity,'digest'));}
    return div;
  }
  function renderTimes() {
    if(!current)return;
    for(const [id,value] of [['observed',current.observed_at],['generated',current.generated_at]]){
      const n=byId(id);if(n){n.textContent=time(value);if(value)n.dateTime=value;}}
    const state=freshness(current,Date.now(),connection), n=byId('freshness');
    if(n){n.textContent=state.text;n.dataset.state=state.state;}
    window.dispatchEvent(new CustomEvent('wie:freshness',{detail:state}));
  }
  function renderLearning(learning) {
    if (!learning) {
      replace('learning-content', [note('학습 기록을 검증하지 못했습니다.')]);
      return;
    }
    const evaluation = learning.evaluation || {};
    const rows = [
      ['학습에 반영한 확정 결과', num(learning.training_count) + '건'],
      ['비교용 보조 예측', num(learning.shadow_forecast_count) + '건'],
      ['미래 결과와 비교한 표본', num(evaluation.paired_count) + '건'],
      ['비교 결과', label(evaluation.status)],
      ['학습 시각', time(learning.as_of)]
    ];
    const fitStatus = {
      INSUFFICIENT_DATA: '보정에 필요한 조건별 사례 부족',
      FITTED: '일부 비교 조건에서 보정 가능'
    };
    if (Object.hasOwn(fitStatus, learning.fit_status)) {
      rows.splice(2, 0, ['확률 보정 상태', fitStatus[learning.fit_status]]);
    }
    const validScore = value => Number.isFinite(value) && value >= 0 && value <= 1;
    const showsScores = Number.isSafeInteger(evaluation.paired_count) && evaluation.paired_count > 0
      && validScore(evaluation.model_brier) && validScore(evaluation.raw_brier);
    if (showsScores) {
      const scores = [
        ['학습 모델 브라이어 점수', evaluation.model_brier],
        ['기존 예측 브라이어 점수', evaluation.raw_brier],
        ['50% 고정 기준', evaluation.constant_brier],
        ['과거 빈도 기준', evaluation.frequency_brier]
      ];
      for (const [name, score] of scores) {
        if (validScore(score)) rows.push([name, score.toFixed(6)]);
      }
    }
    const children = [facts(rows)];
    if (showsScores) children.push(note('브라이어 점수는 같은 표본에서 확률 오차를 비교하며 낮을수록 좋습니다.'));
    children.push(note('사전에 기록한 보조 예측을 결과가 확정된 뒤 비교합니다.'));
    replace('learning-content', children);
  }
  function render() {
    if(!current)return;
    renderTimes();
    const page=byId('content');if(!page?.dataset.livePage)return;
    const signature=current.generated_at+':'+current.observed_at;
    if(version===signature)return;version=signature;
    const priorTarget = handledHash===location.hash ? hashDetail(handledHash) : null;
    const keepHashVisible = priorTarget?.open && summaryVisible(priorTarget);
    const open=new Set([...document.querySelectorAll('details[open]')].map(d=>d.id));
    byId('run-summary').textContent=current.run?label(current.run.status):'실행 기록 확인 실패';
    byId('run-explanation').textContent=current.integrity.status==='BLOCK'?'영수증 또는 원장 검증을 통과하지 못했습니다. 실행 근거에서 상태를 확인하세요.':
      current.run.status==='WAITING_FOR_FRESH_SOURCE'?'자동 순환은 실행됐고, 새 정식 예측은 충분히 최신인 자료를 기다립니다.':'실행 기록과 실제 예측 결과는 아래에서 따로 확인하세요.';
    if(current.integrity.status==='VERIFIED'){
      const issued=current.run?.issued_predictions;
      byId('run-explanation').textContent+=Number.isSafeInteger(issued)&&issued>=0
        ?' 최근 종료 회차 등록 예측 '+num(issued)+'건.':' 최근 종료 회차 예측 등록 건수 미확인.';
    }
    if(current.operation)byId('run-explanation').textContent+=' 독립 운영: '+label(current.operation.status)+'.';
    replace('facts', [['등록된 예측',current.counts.predictions],['결과 기록',current.counts.resolved],['조건대로 결과 확인',current.counts.closed_loops],['검증한 일기',current.counts.diaries]].map(([name,count])=>{const div=el('div');div.append(el('dt',name),el('dd',num(count)+'건'));return div;}));
    renderLearning(current.learning);
    replace('diary-list',current.diary.length?[...current.diary].reverse().map(d=>{const n=detail('diary-'+d.day,d.day+' 일기 · 새 결과 '+num(d.resolved)+'건');n.append(facts([['일기 생성',time(d.generated_at)],['이날 관측한 자료',num(d.mentions_observed)+'건'],['판단 후보',num(d.candidates)+'건'],['새 예측',num(d.new_predictions)+'건'],['결과 기록',num(d.resolved)+'건'],['조건대로 결과 확인',num(d.closed_loops)+'건'],['자료 오류',num(d.source_errors)+'건']]),
      note('수집 자료와 판단 후보는 확정된 사건이 아닙니다. 새 확정 결과가 0건이면 그날의 결과 학습도 주장하지 않습니다.'),el('code','일기 증거 SHA-256 '+d.sha256,'digest'));return n;}):[note('공개할 수 있는 검증된 일기가 없습니다.')]);
    renderPredictions();renderCharts();renderMarket();
    const machine=[facts([['영수증·원장 대조',label(current.integrity.status)],['최근 실행 상태',label(current.run?.status)],['실행 시작',time(current.run?.started_at)],['실행 종료',time(current.run?.finished_at)]])];
    const portwatch=current.run?.phases?.new_prediction;
    if(portwatch?.status==='STALE_OR_INCOMPLETE_HISTORY'&&current.integrity.status==='VERIFIED'){
      const reasons={
        SOURCE_TOO_OLD:'보류 · 원천 자료가 최신성 기준을 넘음',
        HISTORY_MISSING:'보류 · 필요한 날짜의 자료가 빠짐',
        SOURCE_TOO_OLD_AND_HISTORY_MISSING:'보류 · 원천 자료가 오래됐고 필요한 날짜도 빠짐'
      };
      const reason=portwatch.history_reason;
      machine.push(facts([['호르무즈 통항 예측',
        typeof reason==='string'&&Object.hasOwn(reasons,reason)?reasons[reason]:'보류 · 자료 기준 미충족']]));
    }
    const inspection=current.run?.phases?.fr_inspection;
    if(inspection?.status==='CAPTURED'||inspection?.status==='SOURCE_UNAVAILABLE'){
      const observed=Date.parse(inspection.observed_at);
      const inRun=Date.parse(current.run.started_at)<=observed&&observed<=Date.parse(current.run.finished_at);
      const providerUnavailable=inRun&&inspection.availability_reason==='PROVIDER_REPORTED_UNAVAILABLE';
      const status=inspection.status==='CAPTURED'?'목록 확인 완료':providerUnavailable?'공급자가 목록 제공 중단을 알림':'목록 확인 실패';
      const details=[['연방관보 공개열람',status]];
      if(inRun){
        details.push(['공개열람 목록 확인 시각',time(inspection.observed_at)]);
      }
      machine.push(facts(details));
    }
    const oracleDocuments=current.run?.phases?.oracle_documents;
    const documentPhase=oracleDocuments?.status;
    const documentStates={
      WAITING_SOURCE:'원자료 대기', NO_NEW_ID:'새 수집 대상 없음', NEW_IDS_DEFERRED:'새 문서 수집 보류',
      CAPTURED:'새 문서 수집 기록', SOURCE_GAPS:'문서 수집에 공백 있음', SOURCE_BLOCK:'수집 검증 중단'
    };
    if(typeof documentPhase==='string'&&Object.hasOwn(documentStates,documentPhase)){
      machine.push(facts([['공식 문서 수집',documentStates[documentPhase]]]));
    }
    const documentCoverageStates={
      SOURCE_SCOPED_UNSEALED:'관측 범위 확인', WINDOW_OPEN:'관측 기간 진행 중',
      LATER_ONLY_DOCUMENTS:'기준 시각 이후 문서만 확인', COVERAGE_GAP:'관측 범위에 공백 있음',
      PENDING_FUTURE_CAPTURE:'다음 원본 확인 대기'
    };
    if(Array.isArray(oracleDocuments?.days)){
      for(const day of oracleDocuments.days){
        if(typeof day?.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day.day)||
            !Object.hasOwn(documentCoverageStates,day.source_status)||
            ![day.missing_slots,day.pending_slots].every(count=>Number.isSafeInteger(count)&&count>=0))continue;
        const details = [
          ['연방관보 '+day.day,documentCoverageStates[day.source_status]],
          ['확인 회차 누락',num(day.missing_slots)+'회'],
          ['확인 대기',num(day.pending_slots)+'회']
        ];
        const { planned_count: planned, live_document_limit: limit } = day;
        if (documentPhase === 'SOURCE_BLOCK' && day.reason_code === 'SOURCE_DAY_DOCUMENT_LIMIT' &&
            Number.isSafeInteger(planned) && Number.isSafeInteger(limit) && 1 <= limit && limit < planned) {
          details.push(['일일 문서 수집 상한 초과',num(planned)+'건 대상 · 상한 '+num(limit)+'건']);
        }
        const { reused_documents: reused, projected_cases: projected, awaiting_custody: awaiting } = day.verified_batch_counts || {};
        if (['NO_NEW_ID','SOURCE_GAPS'].includes(documentPhase) && Number.isSafeInteger(reused) && reused > 0 && projected === reused &&
            Number.isSafeInteger(awaiting) && awaiting >= 0 && Number.isSafeInteger(reused + awaiting) &&
            (documentPhase === 'SOURCE_GAPS' || awaiting === 0)) {
          details.push(['보관 원본 재사용',num(reused)+'건'],['사례 반영',num(projected)+'건']);
          if (awaiting) details.push(['원본 확보 대기',num(awaiting)+'건']);
        }
        machine.push(facts(details));
      }
    }
    if(current.operation){
      const operation=current.operation;
      machine.push(facts([['WIE 독립 운영',label(operation.status)],['운영 상태 확인',time(operation.updated_at)]]));
      const source=operation.collector_source;
      if(source?.source_id==='gdelt:mentions'){
        const clocks=[['GDELT 자료 시각',time(source.data_observed_at)],['GDELT 점검 시각',time(source.checked_at)]];
        if(source.last_confirmed_cycle_finished_at)clocks.push(['GDELT 수집 완료 확인',time(source.last_confirmed_cycle_finished_at)]);
        const collector=operation.jobs?.collector;
        const remaining=source.missing_archive_count;
        const savedAt=Date.parse(source.data_observed_at);
        const providerAt=Date.parse(source.provider_tail_at);
        const checkedAt=Date.parse(source.checked_at);
        const partial=collector?.status==='SOURCE_GAPS' && collector.exit_code===7;
        const confirmed=collector?.status==='SUCCESS' && collector.exit_code===0;
        const coverageAt=Date.parse(partial ? source.last_partial_cycle_finished_at : source.last_confirmed_cycle_finished_at);
        if(operation.stale===false && (confirmed || partial) &&
            source.checkpoint_status==='STALE_CHECKPOINT' && source.source_error===false &&
            Number.isSafeInteger(remaining) && remaining>=0 && (confirmed || remaining>0) &&
            providerAt-savedAt===remaining*900000 &&
            providerAt<=coverageAt && coverageAt<=checkedAt){
          if(partial)clocks.push(['GDELT 부분 수집 종료',time(source.last_partial_cycle_finished_at)]);
          clocks.push(['GDELT 제공자 최신 시각',time(source.provider_tail_at)],
            [remaining===0 ? 'GDELT 수집 완료 시 남은 자료' : 'GDELT 남은 자료',num(remaining)+'개 (15분 단위)']);
        }
        machine.push(facts(clocks));
        if(source.checkpoint_status==='STALE_CHECKPOINT')machine.push(note('GDELT 체크포인트 갱신이 지연됐습니다.'));
        if(source.source_error===true)machine.push(note('GDELT 원천 자료를 최근 요청에서 읽지 못했습니다.'));
      }else{
        machine.push(note('최근 수집기 점검과 대조할 수 있는 GDELT 자료 시각이 없습니다.'));
      }
      if(operation.stale)machine.push(note('독립 운영 기록이 30분 이상 갱신되지 않았습니다.'));
      const names={collector:'수집기 점검',anchor:'원본 근거 보존',gate:'Surprise Gate',autonomy:'일기·학습·예측'};
      for(const [name,job] of Object.entries(operation.jobs||{})){
        if(!names[name])continue;
        machine.push(facts([['운영 작업',names[name]],['실행 상태',label(job.status)],['시작',time(job.started_at)],
          ['종료',time(job.finished_at)],['종료 코드',job.exit_code===null?'미확인':String(job.exit_code)],['다음 예정',time(job.next_due_at)]]));
      }
    }
    if(current.run?.error_code)machine.push(note('실행 중단: '+current.run.error_code+' · 내부 오류 원문은 공개하지 않습니다.'));
    for(const code of current.integrity.reasons || [])machine.push(note('확인 실패: '+code));
    if(current.run?.receipt_sha256)machine.push(el('code','실행 영수증 SHA-256 '+current.run.receipt_sha256,'digest'));
    if(current.integrity.ledger_sha256)machine.push(el('code','예측 원장 SHA-256 '+current.integrity.ledger_sha256,'digest'));
    replace('machine-content',machine);
    byId('snapshot-link').href=PRIMARY;
    for(const id of open){const n=byId(id);if(n?.tagName==='DETAILS')n.open=true;}
    if(keepHashVisible){
      const target=hashDetail(handledHash);
      if(target?.open&&!summaryVisible(target))target.scrollIntoView({block:'start'});
    }
    openHash();
  }
  function renderPredictions() {
    const cards=new Map([...current.topics,...(current.canonical_chart||[])].map(p=>[p.id,p]));
    const filter=byId('prediction-filter')?.value||'all';
    const coverage = byId('prediction-coverage');
    if (coverage) {
      const visible = current.predictions.filter(p => p.outcome).length;
      coverage.textContent = `목록 ${num(current.predictions.length)}건 중 개별 결과 공개 ${num(visible)}건`;
    }
    const predictions=current.predictions.filter(p=>filter==='all'||(filter==='pending'?!p.outcome:!!p.outcome));
    const nodes=predictions.length?[...predictions].reverse().map(raw=>{
      const p=cards.get(raw.id)||raw, n=detail('prediction-'+p.id,p.title+' · '+p.id+' · '+outcomeLabel(raw.outcome));
      if(p.statement)n.append(el('p',p.statement));
      n.append(facts([['등록 확률',percent(p.probability)],['등록 시각',time(p.issued_at)],['결과 기한',time(p.expires_at)],['결과',outcomeLabel(raw.outcome)],['결과 기록 시각',time(raw.resolved_at)],['WIE 자료 확인',time(p.source?.observed_at)],['자료 관측일',p.source?.data_date||'미확인'],['자료 발표일',p.source?.publication_date||'미확인']]),el('h3','이 예측을 살피는 이유'),el('p',p.rationale),el('h3','판단 방법'),el('p',p.method));
      n.append(p.source?.url || !raw.source_directory_url
        ? sourceLink(p.source,'예측 등록 출처 열기')
        : sourceLink({url:raw.source_directory_url},'공식 기관 자료 찾기'));
      if(p.probability_mode==='CANONICAL_ADVISORY')n.append(facts([['학습 전 비교 확률',percent(p.raw_probability)],['해당 종류의 학습 결과',num(p.family_training_count)+'건'],['판정 자료 대기 마감',time(p.resolution_deadline)]]),note('등록 확률은 정식 원장에 봉인된 값입니다. 아래 차트의 모의 확률과 구분합니다.'),sourceInfo(p.source));
      const counterevidence = predictionCounterevidence(p);
      if (counterevidence.length) {
        const list = el('ul');
        list.append(...counterevidence.map(note => el('li', note)));
        n.append(el('h3', '반대 근거'), list);
      }
      if(p.source?.sha256)n.append(el('code','예측 등록 자료 SHA-256 '+p.source.sha256,'digest'));
      const outcomeRefs = outcomeSources(p,raw);
      if(outcomeRefs.length){
        n.append(el('h3','결과 판정 근거'),facts([['판정 자료 확보 시각',time(outcomeRefs[0].observed_at)]]));
        for(const ref of outcomeRefs){
          n.append(sourceLink(ref,'수집한 판정 자료 열기'));
          const filing = filingUrl(ref);
          if(filing)n.append(facts([['공시 대상 분기 말일',ref.data_date],['공시일',ref.publication_date]]),
            sourceLink({url:filing},'SEC 판정 공시 열기'));
          if(ref.sha256)n.append(el('code','판정 자료 SHA-256 '+ref.sha256,'digest'));
        }
      }
      return n;
    }):[note('이 조건에 해당하는 검증된 예측이 없습니다.')];
    if(current.sections?.topics==='BLOCK'||current.sections?.canonical_chart==='BLOCK')nodes.unshift(note('새 예측의 상세 근거 검증이 중단돼 기존 원장의 요약을 표시합니다.'));
    replace('prediction-list',nodes);
  }
  function plot(history,symbol) {
    if(history.length<2)return note('이 출처는 가격 이력의 공개가 설정되지 않았거나 충분한 자료가 없습니다.');
    const values=history.map(x=>x.close).filter(Number.isFinite);if(values.length!==history.length)return note('차트 자료를 표시할 수 없습니다.');
    const lo=Math.min(...history.map(x=>x.low??x.close)),hi=Math.max(...history.map(x=>x.high??x.close)),span=hi-lo||1,ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 720 260');svg.setAttribute('role','img');svg.setAttribute('aria-label',symbol+' 가격 이력');svg.classList.add('price-chart');
    const y=v=>215-(v-lo)/span*180,x=i=>70+i/(values.length-1)*620;
    for(let i=0;i<4;i++){const value=lo+span*i/3,text=document.createElementNS(ns,'text');text.textContent=num(Math.round(value*100)/100);text.setAttribute('x','4');text.setAttribute('y',String(y(value)+4));text.setAttribute('fill','#b0becb');text.setAttribute('font-size','11');svg.append(text);}
    const candleWidth=Math.max(1,Math.min(8,540/history.length));
    history.forEach((c,i)=>{const up=c.close>=(c.open??c.close),color=up?'#b8efcf':'#e9a0a0';
      const wick=document.createElementNS(ns,'line');wick.setAttribute('x1',x(i));wick.setAttribute('x2',x(i));wick.setAttribute('y1',y(c.high??c.close));wick.setAttribute('y2',y(c.low??c.close));wick.setAttribute('stroke',color);svg.append(wick);
      const body=document.createElementNS(ns,'rect');body.setAttribute('x',x(i)-candleWidth/2);body.setAttribute('y',Math.min(y(c.open??c.close),y(c.close)));body.setAttribute('width',candleWidth);body.setAttribute('height',Math.max(1,Math.abs(y(c.open??c.close)-y(c.close))));body.setAttribute('fill',color);svg.append(body);});
    for(const [i,anchor] of [[0,'start'],[history.length-1,'end']]){const text=document.createElementNS(ns,'text');text.textContent=history[i].time.slice(0,10);text.setAttribute('x',x(i));text.setAttribute('y','245');text.setAttribute('text-anchor',anchor);text.setAttribute('fill','#b0becb');text.setAttribute('font-size','12');svg.append(text);}return svg;
  }
  function chartSourceLabel(status) {
    return status === 'COVERAGE_GAPS' ? '자료 범위에 공백 있음' : label(status);
  }
  function matchingChartCapture(row, assetStatuses) {
    const source = row.source;
    if (!source?.url || !source.observed_at || !/^[a-f0-9]{64}$/.test(source.sha256)) return null;
    const captures = (assetStatuses || []).filter(asset => asset.symbol === row.symbol &&
      asset.source?.sha256 === source.sha256 && asset.source.observed_at === source.observed_at &&
      asset.source.url === source.url && asset.source.kind === source.kind);
    return captures.length === 1 ? captures[0] : null;
  }
  function appendChartSource(card, row, assetStatuses) {
    const source = row.source;
    if (!source) return;
    card.append(sourceInfo(source), sourceLink(source));
    const capture = matchingChartCapture(row, assetStatuses);
    if (!capture) return;
    card.append(facts([['원천 자료 상태', chartSourceLabel(capture.status)]]),
      el('code', '원본 캡처 SHA-256 ' + source.sha256, 'digest'));
  }
  function renderCharts() {
    const chart=current.chart, children=[];
    const summary = ['차트 상태: '+label(chart.status)];
    if (chart.observed_at) summary.push('관측 '+time(chart.observed_at));
    const gaps = new Set(), issuanceHolds = new Set();
    const unlinkedStatuses = [];
    for (const asset of chart.asset_statuses || []) {
      if (asset.status === 'COVERAGE_GAPS' && asset.symbol) gaps.add(asset.symbol);
      const source = asset.source;
      if (!source) {
        const status = chartSourceLabel(asset.status);
        unlinkedStatuses.push([asset.symbol, asset.observed_at ? status + ' · 자료 확인 ' + time(asset.observed_at) : status]);
        continue;
      }
      const prior = asset.data_as_of_regression;
      const retreated = prior?.previous_data_as_of && prior?.previous_observed_at;
      const revision = asset.closed_input_revision;
      const revised = revision?.data_as_of && revision.previous_observed_at;
      const hold = asset.forecast_issuance_hold;
      const held = hold?.reason === 'SOURCE_CUTOFF_REGRESSION' && hold.last_verified_data_as_of;
      let title = asset.symbol + ' · ' + chartSourceLabel(asset.status);
      if (retreated) title += ' · 확정봉 시각 후퇴';
      if (revised) title += ' · 같은 기준시각의 확정봉 입력 변경';
      if (held) {
        title += ' · 신규 예측 등록 보류';
        if (asset.symbol) issuanceHolds.add(asset.symbol);
      }
      const status = detail('chart-source-' + asset.symbol, title);
      const daily = isYahooDailySource(source);
      const clocks = [['WIE 자료 확인', time(source.observed_at)]];
      if (source.data_as_of) clocks.push([daily ? YAHOO_DAILY_CUTOFF_LABEL : '마지막 닫힌 봉', time(source.data_as_of)]);
      if (retreated) clocks.push([daily ? '직전 수집의 일봉 판독 기준 시각' : '직전 수집의 마지막 닫힌 봉', time(prior.previous_data_as_of)],
        ['직전 수집 시각', time(prior.previous_observed_at)]);
      if (revised) clocks.push(['비교한 이전 관측', time(revision.previous_observed_at)]);
      if (held) clocks.push([daily ? '이전에 확인한 최신 일봉 판독 기준 시각' : '이전에 확인한 최신 확정봉', time(hold.last_verified_data_as_of)]);
      status.append(facts(clocks));
      if (daily && source.data_as_of) status.append(note(YAHOO_DAILY_CUTOFF_NOTE));
      status.append(sourceLink(source, '자료 제공자 출처 열기'),
        el('code', '원본 캡처 SHA-256 ' + source.sha256, 'digest'));
      children.push(status);
    }
    if (gaps.size) summary.push('자료 공백 '+num(gaps.size)+'개 자산');
    if (issuanceHolds.size) summary.push('신규 예측 등록 보류 '+num(issuanceHolds.size)+'개 자산');
    children.unshift(note(summary.join(' · ')));
    if (unlinkedStatuses.length) children.push(facts(unlinkedStatuses));
    const coverage = chart.forecast_coverage;
    if (coverage) children.push(facts([
      ['목록에 표시된 예측', num(coverage.listed_count)+'건'],
      ['공개된 예측 확률', num(coverage.probability_visible_count)+'건'],
      ['공개된 결과 기록', num(coverage.outcome_visible_count)+'건'],
      ['확률과 성패가 함께 공개된 예측', num(coverage.comparison_visible_count)+'건'],
    ]));
    for(const h of chart.hypotheses||[]){
      const d=detail('hypothesis-'+h.id,h.symbol+' · '+conditionText(h.target)+' 가설');
      const t=h.timing;
      d.append(el('p','운영자가 제시한 목표 가격 가설입니다. 실제 도달 확률은 산출하지 않았습니다.'),
        facts([['검토 조건',conditionText(h.target)],['기준 가격',num(t.reference_price)],['목표까지 필요한 변화',percent(t.required_move_fraction)],['모형 결과',label(t.status)],['과거 수익률 표본',num(t.sample_count)+'개'],['합성 경로',num(t.path_count)+'개'],['모형 계산 시각',time(t.as_of)]]));
      if(t.estimated_arrival){const a=t.estimated_arrival;d.append(note('180일 안에 목표에 도달한 합성 경로만 조건으로 삼은 시점입니다. 전체 경로의 도달 시점이 아닙니다.'),facts([['조건부 중간 도달 시점',num(a.median_calendar_days)+'일'],['조건부 10–90% 구간',num(a.p10_calendar_days)+'–'+num(a.p90_calendar_days)+'일']]));}
      else d.append(note('신뢰할 수 있는 도달 시점을 제시할 만큼 도달 경로가 확보되지 않았습니다. 합성 경로에서 도달이 없더라도 실제 가능성이 0이라는 뜻은 아닙니다.'));
      const table=el('table',undefined,'data-table'),head=el('thead'),headrow=el('tr');for(const s of ['모형 범위','목표 도달 경로','합성 경로 내 도달 비율','미도달 비율'])headrow.append(el('th',s));head.append(headrow);table.append(head);const body=el('tbody');
      for(const row of t.horizons){const tr=el('tr');tr.append(el('th',num(row.calendar_days)+'일'),el('td',num(row.hit_count)+' / '+num(t.path_count)),el('td',percent(row.hit_fraction)),el('td',percent(row.no_hit_fraction)));body.append(tr);}table.append(body);d.append(table);
      for(const c of h.counterevidence||[])d.append(note(c));
      for(const c of h.invalidation_points||[])d.append(note('가설을 다시 살필 조건: '+conditionText(c)));
      for(const limit of t.limitations||[])d.append(note(limit));d.append(sourceLink(h.source));children.push(d);
    }
    for(const row of chart.analyses || []){
      const restricted = row.status === 'RIGHTS_RESTRICTED';
      const d=detail('chart-'+row.symbol+'-'+row.timeframe,
        row.symbol+' · '+row.timeframe+' · '+(restricted ? label(row.status) : num(row.price)));
      const trackingIndex = chartTrackingIndex(row);
      if (trackingIndex) {
        d.append(el('h3',trackingIndex.title),note(trackingIndex.body),
          ...trackingIndex.sources.map(source=>sourceLink(source,source.label)));
      }
      if (restricted) {
        d.append(note(CHART_RIGHTS_NOTE),facts([['계산 시각',time(row.as_of)],['입력 봉 마감 시각',time(row.data_as_of)]]));
        appendChartSource(d, row, chart.asset_statuses);
        children.push(d);
        continue;
      }
      const zones=items=>items.map(z=>num(z.price??z)+(z.confluence_count?' ('+z.confluence_count+'개 근거)':'')).join(', ')||'없음';
      d.append(facts([['계산 시각',time(row.as_of)],['입력 봉 마감 시각',time(row.data_as_of)],['가격 축',row.scale==='log'?'로그 축':row.scale==='linear'?'선형 축':row.scale||'미확인'],['계산된 지지 가격',zones(row.support||[])],['계산된 저항 가격',zones(row.resistance||[])]]),plot(row.history||[],row.symbol));
      if(row.fibonacci?.levels)d.append(el('h3','고정된 기준점의 되돌림 가격'),facts(Object.entries(row.fibonacci.levels).map(([ratio,value])=>[ratio,num(value)])));
      for(const c of row.channels||[])d.append(el('h3',num(c.lookback)+'개 봉의 평행 채널'),facts([['하단',num(c.lower)],['중심',num(c.mid)],['상단',num(c.upper)],['7일 뒤 기하학적 연장',num(c.projected.lower)+'–'+num(c.projected.upper)]]),note('과거 가격 범위에 맞춘 선을 연장한 값입니다. 미래 가격의 신뢰구간이 아닙니다.'));
      if(row.pivots?.length){const p=detail('pivots-'+row.symbol+'-'+row.timeframe,'확인된 고저점 '+row.pivots.length+'개');p.append(facts(row.pivots.map(v=>[(v.kind==='high'?'고점':'저점')+' · '+time(v.time),num(v.price)+' · 확정 '+time(v.confirmed_at)])));d.append(p);}
      for (const scenario of row.scenarios || []) {
        const items = [
          ['성립 조건', conditionText(scenario.condition)],
          ['무효화 조건', conditionText(scenario.invalidation)],
          ['관찰할 목표 가격', num(scenario.target)],
        ];
        const distance = scenario.target_distance_price_units;
        const basisPoints = scenario.target_distance_bps;
        if (scenario.target_distance_reference === 'CONDITION_THRESHOLD_NOT_EXECUTABLE_ENTRY'
            && scenario.evidence_status === 'UNCALIBRATED_GEOMETRY'
            && scenario.transaction_cost_status === 'NOT_APPLIED'
            && scenario.expected_profit === null && scenario.action_authority === 'NONE'
            && Number.isFinite(distance) && distance >= 0
            && (basisPoints === null || (Number.isFinite(basisPoints) && basisPoints >= 0))) {
          const relativeDistance = basisPoints === null ? '' : ` (${num(basisPoints)}bp)`;
          items.push(['조건선부터 목표까지', num(distance) + relativeDistance],
            ['거래 비용', '미반영'], ['예상 수익', '미산출']);
        }
        d.append(el('h3', scenario.name), facts(items));
      }
      if(row.historical_comparison){const c=row.historical_comparison;d.append(el('h3','과거 사건 전 구간과 비교'),facts([['비교 사건 시점',time(c.event_at)],['대조 구간',num(c.control_count)+'개'],['현재와 사건 전 구간의 거리',num(c.event_similarity_distance)],['대조 구간 중 더 가까웠던 비율',percent(c.event_distance_percentile)],['대조 구간 뒤 상승 비율',percent(c.control_forward_positive_fraction)]]),note(c.event_note),note('작은 수익률 패턴 거리는 원인이 같다는 증거가 아닙니다. 이 비교로 예측 확률을 학습하지 않습니다.'));}
      appendChartSource(d, row, chart.asset_statuses);
      children.push(d);
    }
    renderChartForecasts(chart);
    if(!chart.analyses?.length&&!chart.forecasts?.length)children.push(note('공개 가능한 검증된 차트 결과가 아직 없습니다.'));
    replace('chart-list',children);
  }
  function chartSourceKey(source) {
    if (!source?.provider || !source.provider_symbol) return null;
    return JSON.stringify([source.provider, source.provider_symbol, source.exchange || '', source.currency || '']);
  }

  function chartInstrumentNames(chart) {
    const names = new Map();
    for (const row of [...(chart.analyses || []), ...(chart.asset_statuses || [])]) {
      const key = chartSourceKey(row.source);
      if (!key || !row.symbol) continue;
      // An ambiguous public identity can still be searched by its provider ticker.
      if (!names.has(key)) names.set(key, row.symbol);
      else if (names.get(key) !== row.symbol) names.set(key, null);
    }
    return names;
  }

  function chartForecastTitle(forecast, names) {
    const title = [names.get(chartSourceKey(forecast.source)), forecast.source?.provider_symbol, forecast.title || forecast.id];
    return [...new Set(title.filter(Boolean))].join(' · ');
  }

  function chartProbability(value) {
    return Number.isFinite(value) ? percent(value) : '공개 확률 없음';
  }

  function filterChartForecasts() {
    const query = byId('chart-forecast-query').value.trim().toLowerCase();
    const cards = byId('chart-forecast-results').children;
    let visible = 0;
    for (const card of cards) {
      card.hidden = !card.dataset.search.includes(query);
      if (!card.hidden) visible++;
    }
    byId('chart-forecast-count').textContent = query
      ? '검색 결과 '+num(visible)+'건 / 전체 '+num(cards.length)+'건'
      : '전체 '+num(cards.length)+'건';
  }

  function renderChartForecasts(chart) {
    const list = byId('chart-list');
    if (!list) return;
    const forecasts = chart.forecasts || [];
    let section = byId('chart-forecast-lookup');
    if (!forecasts.length) {
      if (section) {
        section.hidden = true;
        byId('chart-forecast-results').replaceChildren();
        byId('chart-forecast-count').textContent = '';
      }
      return;
    }
    if (!section) {
      section = el('section');
      section.id = 'chart-forecast-lookup';
      const label = el('label','차트 예측 검색');
      label.htmlFor = 'chart-forecast-query';
      const input = el('input');
      input.type = 'search';
      input.id = label.htmlFor;
      input.placeholder = '종목명, 종목 코드 또는 예측 ID';
      input.setAttribute('aria-controls','chart-forecast-results');
      input.addEventListener('input',filterChartForecasts);
      const count = note('');
      count.id = 'chart-forecast-count';
      count.setAttribute('role','status');
      const results = el('div');
      results.id = 'chart-forecast-results';
      const search = el('p');
      search.append(label,' ',input);
      section.append(search,count,results);
      list.after(section);
    }
    const names = chartInstrumentNames(chart);
    const cards = forecasts.map(p => {
      const title = chartForecastTitle(p,names);
      const card = detail('prediction-'+p.id,title+' · '+outcomeLabel(p.outcome));
      card.dataset.search = (title+' '+p.id).toLowerCase();
      const entries = [['예측 ID',p.id],['모의 확률',chartProbability(p.probability)],
        ['발행 시각',time(p.issued_at)],['기한',time(p.expires_at)],['결과',outcomeLabel(p.outcome)]];
      if (p.outcome && p.resolved_at) entries.push(['결과 기록 시각',time(p.resolved_at)]);
      card.append(el('p',p.statement),facts(entries));
      if (p.rationale) card.append(el('p',p.rationale));
      if (p.method) card.append(el('p',p.method));
      card.append(sourceInfo(p.source),sourceLink(p.source));
      return card;
    });
    byId('chart-forecast-results').replaceChildren(...cards);
    section.hidden = false;
    filterChartForecasts();
  }

  function renderMarket() {
    const context=current.market_context;
    if(!context?.series?.length){replace('market-context',[note('검증된 경제 지표가 아직 공개되지 않았습니다.')]);return;}
    const children=[note('경제 지표 확인 '+time(context.observed_at))];
    for(const row of context.series){
      const restricted=row.status==='RIGHTS_RESTRICTED';
      const units=typeof row.units==='string'&&row.units.trim() ? ' '+row.units.trim() : '';
      const summary=restricted ? '지표값 공개 제한'
        : Number.isFinite(row.value) ? num(row.value)+units : '지표값 미확인';
      const card=detail('macro-'+row.id,row.label+' · '+summary);
      if(!restricted){
        card.append(facts([['지표 관측일',row.data_date||'미확인'],['자료 상태',label(row.status)],
          ['30일 기준 변화',num(row.change_30d)],['30일 기준 비교 관측일',row.change_30d_base_date||'미확인'],
          ['전년 대비 변화율',Number.isFinite(row.change_yoy_percent)?num(row.change_yoy_percent)+'%':'미확인'],
          ['전년 대비 비교 관측일',row.change_yoy_base_date||'미확인']]));
      }
      card.append(sourceLink(row.source||{url:row.source_url}));
      if(row.raw_sha256)card.append(el('code','출처 보관본 SHA-256 '+row.raw_sha256,'digest'));
      children.push(card);
    }
    replace('market-context',children);
  }
  function hashDetail(hash) {
    let id;try{id=decodeURIComponent(hash.slice(1));}catch{return null;}
    const target=byId(id);
    return target?.tagName==='DETAILS' ? target : null;
  }
  function summaryVisible(target) {
    const bounds=target.querySelector('summary')?.getBoundingClientRect();
    return bounds?.bottom>0&&bounds.top<window.innerHeight;
  }
  function openHash() {
    const hash=location.hash;
    if(!hash){handledHash=null;return;}
    if(hash===handledHash)return;
    const target=hashDetail(hash);
    if(!target)return;
    if (target.hidden && target.parentElement?.id === 'chart-forecast-results') {
      byId('chart-forecast-query').value = '';
      filterChartForecasts();
    }
    handledHash=hash;
    target.open=true;
    target.scrollIntoView({block:'start'});
  }
  async function fetchSnapshot(url) {
    const response=await fetch(url+'?refresh='+Math.floor(Date.now()/60000),{cache: 'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error('transport');const data=await response.json();if(!usableSnapshot(data))throw new Error('snapshot');return data;
  }
  function accept(data,source) {
    if(current&&Date.parse(data.generated_at)<Date.parse(current.generated_at))return false;
    current=data;connection=source;render();window.dispatchEvent(new CustomEvent('wie:live',{detail:data}));return true;
  }
  async function refresh() {
    if(busy)return;busy=true;const button=byId('refresh-live');if(button){button.disabled=true;button.textContent='확인 중…';}
    try {const data=await fetchSnapshot(PRIMARY);if(!accept(data,'primary')){connection='older_cdn';renderTimes();}}
    catch {connection='failed';try{accept(await fetchSnapshot('/wie/live.json'),'fallback');}catch{}renderTimes();}
    finally {busy=false;if(button){button.disabled=false;button.textContent='지금 다시 확인';}}
  }
  function boot() {
    byId('refresh-live')?.addEventListener('click',refresh);
    byId('prediction-filter')?.addEventListener('change',renderPredictions);
    window.addEventListener('hashchange',openHash);
    if(current){render();window.dispatchEvent(new CustomEvent('wie:live',{detail:current}));}
    refresh();setInterval(refresh,60000);setInterval(renderTimes,30000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
}());
