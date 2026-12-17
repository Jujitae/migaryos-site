'use strict';
(() => {
// Keep /wie/ search, login return and workspace addresses on their original origin and path.
const workspace=document.getElementById('world-view');
const route=new URLSearchParams(location.search);
const inWorld=workspace && (['focus','entity','q','login'].some(k=>route.has(k)) ||
 ['home','saved','notes','settings'].includes(route.get('view')) || /^#(?:focus=|workspace$|notes$)/.test(location.hash));
if(inWorld){
 const section=workspace.content.querySelector('[data-world-page]');
 const attrs=Array.from(section.attributes);
 const content=document.importNode(section,true);
 document.getElementById('landing-style').remove();
 document.title='세계 탐색 · WIE';
 document.querySelector('link[rel=canonical]').href='https://migaryos.com/wie/?view=home';
 document.body.replaceChildren(...Array.from(content.childNodes));
 for(const attr of attrs)document.body.setAttribute(attr.name,attr.value);
 for(const tag of workspace.content.querySelectorAll('link[rel=stylesheet],style')){
   document.head.append(document.importNode(tag,true));
 }
 for(const stub of workspace.content.querySelectorAll('[data-module]')){
   const script=document.createElement('script');
   script.async=false;
   script.src=stub.dataset.module;
   document.head.append(script);
 }
 return;
}
if(location.pathname==='/' && location.hash==='#invara'){
 location.replace('/company/#invara');return;
}

const gate = document.getElementById('opening') || document.getElementById('notice'), prompt = document.getElementById('message');
const shell = document.getElementById('surface').content;
let running, request, issued = '', latestObservation = '', deadline = 0, timer, generation = 0, current = '';
const iso = x => {
  if (typeof x !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(x)) throw Error('clock');
  const dt = new Date(x);
  if (!Number.isFinite(+dt) || dt.toISOString().slice(0,19) !== x.slice(0,19)) throw Error('clock');
  return x.slice(0,19) + '.' + x.slice(19,-1).slice(1).padEnd(6,'0');
};
class EarlierPublication extends Error {}
function verify(v) {
  const good = value => { if (!value) throw Error('invalid'); };
  good(v && v.status === 'VERIFIED' && v.schema === 'wie.observatory/1' && typeof v.source_gaps === 'boolean');
  const stamp=iso(v.issued), observed=iso(v.observed), end=iso(v.valid_until);
  good(observed<=stamp && stamp<end && Date.parse(v.issued)<=Date.now()
    && Date.parse(v.valid_until)>Date.now() && Date.parse(v.valid_until)-Date.parse(v.observed)<=7200000);
  const hex=x=>typeof x==='string' && /^[0-9a-f]{64}$/.test(x);
  good(hex(v.snapshot) && Array.isArray(v.items) && v.items.length<=5000);
  const ids = new Set();
  for (const x of v.items) {
    good(/^P-\d{6}$/.test(x.id) && typeof x.id==='string' && !ids.has(x.id));
    ids.add(x.id);
    good(['policy','business'].includes(x.category) && [null,'occurred','did_not_occur'].includes(x.outcome));
    good(Number.isFinite(x.probability) && x.probability>=0 && x.probability<=1);
    good(iso(x.issued_at)<=observed && iso(x.issued_at)<iso(x.expires_at));
    good([x.title,x.statement,x.rationale,x.method].every(t=>typeof t==='string' && t.trim() && t.length<=1600));
    good(Array.isArray(x.results) && !!x.outcome===!!x.results.length && x.results.length<=32);
    for (const r of [x.evidence,...x.results]) {
      const url = new URL(r.url);
      const host=x.category==='business'?'data.sec.gov':'www.federalregister.gov';
      good(typeof r.url==='string' && r.url.startsWith('https://'+host+'/') && url.origin==='https://'+host
          && !url.username && !url.password && hex(r.digest) && iso(r.observed)<=observed);
      good(Array.isArray(r.credits) && r.credits.every(t=>typeof t==='string'));
    }
  }
  if(stamp<issued || observed<latestObservation)throw new EarlierPublication('invalid clock order');
  return stamp;
}

// Reuse a reading session only when the entire verified view is identical.
// Map entries (including scores and follow-ups) disappear in plain JSON.stringify.
// Their insertion order may depend on asynchronous evidence checks.
function readingKey({issued,snapshot,...view}){
  return JSON.stringify(view,(_,x)=>x instanceof Map ?
    [...x].sort(([a],[b])=>a<b?-1:a>b?1:0) : x);
}
let refreshPublication;
function reset(reason) {
  clearTimeout(timer);
  running?.abort(); running=null; refreshPublication=null; current='';deadline=0;
  for(const modal of document.querySelectorAll('dialog[open]')) modal.close();
  document.body.replaceChildren(gate);
  document.body.className='';gate.hidden=false;prompt.textContent=reason;
  const again=gate.querySelector('#again');
  if(again)again.hidden=reason==='공개 기록을 확인하고 있습니다.';
}
function stop(reason) {
  ++generation;request?.abort();reset(reason);
}
// WIE's own public feed. No private API, account or stored history.
// Each approval binds BOTH complete rows after the canonical display-rights check.
// A withdrawal removes the entry. A revision must pass review before reappearing.
const publication='https://raw.githubusercontent.com/Jujitae/migaryos-site/refs/heads/wie-live-data/wie/live.json';
const approvedRows=new Set(["00fc7ebaa3be16e219ba2af9482550400d813313791d7079af0d6243562a0671","0216499fbacb72fb9166618e5a08069c8c20bf4fc7d51cd966126f7fc9eacf18","0331972feddfca8561958c4ee2331e2aa87a020895826d5badb6d0f96976068b","03ab63b5e835ab7e28e9dd697b10e2bfa703ba4cbad0f8561312e7bfba6eec29","04f6547738e8b7ef680d9b3ee9b1d823bc816e97e90f8a1472f0f7f7a82d4b83","055c60d4492fa76dc56266108d03a1001edca3c218663912b658168961517a37","0753274c130ea7bebf8f66b069097badfd871f6c15d84cebec6c7550153ef81d","08c9d0d633800371277d9485d4f14a17326907c12bcf39cb3788c61939d1bfaa","096415dc2bedcb6890582ac07a922d619206276b8ddb37ed5e9f4451be895376","0ed040a8d9ca32a9f8f9702e01bdf2a97c6c870227781962b3a383461b26c316","0f9fcd439bf6040e60074eae6bbb0769d89b1a2bbb87552631f978c236876546","10bf78c9cd3dce2c0887acd13bccf6ae2913da011e521bc57720c8d90e9ab3c4","1151ecbd7a92fc0268e8ea674a53736b5a6297f43bb63d900db65b9fa888e024","11a7f9def73880aeba48d931f4cfe4bfbcd5dac74c35dddf1b3eba3fe46ac3bf","136b975798bed306890aa7810716abef4aedd45c04d40d781dc01ee2c8f94a56","1626cfd6d4fc2dffac5d8d17dc6be8bde6561240494bf9f2cd0a81498dcda75f","1677fa7ccef06ec9da803baa0f0ece0a80f50c49dda6d1cbc9961435aaae0668","18543eb5d92a15e473ee3242cc2c45f470242daa33e8093220a584106b5440e1","1a667832f04f24b58df67ca53312ed420415641cdfaf320b90e062454e82bbd5","1df440efeafe80c1ec6cbbc24e5f0eb0d0d3e559629959f8cb161bacb9091b11","1e6c1c65ef27a6c5f5c90580fd83c22e68bec476ec1ec0b51dbed217fd98bdda","1f7603d822edbe3938747f31c23643a81d2a12b68156617aa6de476df0f00e86","202429508df5aed06ae952337b90855296014dc881845f057c69b21d739d8456","241354066757fac769335975431479019d7803c35e29f540cc50b15af4b1b851","253c0919eb7722543e55bda83dca787b448c7c2a93971c2f6f20e68a86eda140","2603e0baab7e0d9fed1f2876b95f0e0d05568401f8656e7d597d0617c3a85afe","2691b02c63bc1918c35622bc87ee4e225f4cad91289538ffae62df6f5cd6d988","26d3e5fe347a9d7d77f884e09240bb2333605da55228ea67c433d53babfa8f07","2915929acb03ccc387c345ab9a54851631d6e5ab9b0e33fa11e057e428b4e48d","3464ff4adac86299237a3386116f18ecf00139e098192a82a1eb7ca133aebd50","35f504456d5ce480a03c6e26f82201b2ff9224429356f32c9472c69f10f04c07","361ccaa32cc6eac8993578b84c728558dd2e139b520210f686ce9316a22090f6","36bd9bcf30c869471ff42dd1f1031f0617ce158a3caf76628d1085a41c1522b7","3aafbf160df80630b594357b427ae6da07c9c8b1cb8321754ad5a8d2c1376ae6","3b74cadc96f09bcb27d766e17dd3cd01274985055ba4866447ef55c5a2819be6","3dc32b85f117800ccf9f85fe31d7c64c19b53605b8f17a958312ac76e363a7fb","41d08c72da9edaebe8810f1b85a46107ac942829993d74e8a9acf89bb441a32e","4321ee0b1160ed5c991f9c25e7d1974a3c7d735569df3d88cc1b8d71813159a2","44f33db94319289f15041fa066b52e77484baa7c5247c6207c1c77ed618e3f2d","463b14bfd1ac383e3ad6e9d325da194c2e3cad76207d66e169af1c4cfd9e7520","46e2c06e8830271927a7ba4084ccc4a9da8efa37000215f2a45cc02488fe8cb9","501ca1eabee10c4c3ae448d52191b9675b1e4d8394409435c8b9ad6e0736c52d","523fa2c475a7b734c45848ad834998a2e39e13e12ee630b289bc615f8b52d530","529770dccdcc5f6e14243bd3a9088a86ae398fb2b74c2028882d9a8e4a4ab957","536bb924f302d0807dba4ffad7c53200e0bfc799ccc5b937c9e91161ffc9b78c","5506f2cbd3836b3a7e784dcf85de206d03dff57242ee328a99609e9d0eeeb689","5c0576cc3fef521de4900b3ee77e3cfa1becdf84cf556a9107c04c8e23f0b016","5e8a02fdc215f1a9d0ae490d2baea176fc947da607e947cd87bdda19f0bf2e47","5ea04dc7d64c0006fa32d2e08ee73375423f19aff2a3e33c77abb5e86d54c8cf","6184ed1cd67cd6bc26c1ccf5e1e589067ea62f6e6460e9b4817d5289888ddb2b","6268a50318859b639ed0451647df4020ce4bf40cf2476305130c2f8b3695869c","63a42dff1fe4318b201ff3f111cea288582ef0820b1ea5c3b1b356bbb24d8d11","6609bcb69f9cb059c5df3392262def50ea74c8d61677076d16928650a0c5d884","66c318831cb70bc2d234ab8e7ac6c8cc9288a7e7c9e0fb44288f5cb576d1c514","673c56f16854d5dae7c1fd190def88b1fa7f3003f0ad8a12d142f2a45cefe066","689b9cef1851417e1e724974f58ea9fe1941706474c2bcd31e33e153ac66b13d","69d9a7980588cc166e5f7ca1664155c25648b67da090854f018deaa1fae3ab41","6e794af3e7f85773d0ef9959f36fd24b90e9850497fcee0c646602db2f4c5148","6fa1d17dce4d372ec347c2b9c1596ef19d46d4dbd8df7a4e5879aca0b38e8f20","7227b29ebcb59c9a59eacee217dde58fd1f4898b66dd8f4c997a823575cad9c0","7243ae6ca7cdef77b5e97148326c113faebfbc1a8ade9724b0e1f955b4c3af13","7248a36e58c9620ebec12ad344feee0ebab5d1098323b3a341ecb6dee9cf76cd","784f8aed4032068c990c38ad287355ace1f2a93ebe5a44780ddd205a185e9541","79911a849486e6328a28f7db49d34bc0575ac99ea88419cc9d7a423f9bd78d48","7bcbdf3a00ec37e2ff0436eeb14f2eb61ba573cbaafb137307d377fd45a4a5dc","7cceba51b5184cff72d520e415fd858d100f1841a2318714dc5d3a64bbaf77c9","7ce626ec82f7626e5d23e5973cf6c279c7f5fe48091dddbdb33e722291209b17","7ec9e25de69ed2ed5bc3ed966e826cedf5d8d7511a7a76782ef15cd4d05818e8","7f5b1d5d7ced530d00fcee2a209b797c6dede7f7eb364b169acc96dbc2dd47a3","882efd08f4a9095f8ff06f85f84177e9564d496a5eb1cb2cdb4fd72eae2b33eb","8832dc9342df73f0091ed9f9440239c6cf9ae4e51a40a1a384571f7b53c84a9a","89802afc3d4e8905f87bdad687e211a29693f3968c85f4527f0fb91591cfb0d0","8a39d5869b25a888d9743ba44f37c6dfa22e7f425a69f388a873ea0c7c667ae9","8a80c8e488511090ad8c84126094c87901449976f012225cc68bb8e8ed138d2f","8bbb9a4341253b75180352eedc5b5096b0412d5bbaaf371902dbbfa6d3b1bf32","8d7493370f13cafd98a2b4fbd3ff694beab9b4cb6e1c1dcbde04beb09a7894b0","90e3637b8bc56d09e0260c5b911521ac6000582ccc803bcc96fec1f4867a5846","965c818afe01900efabc72fe28a9cc74f762115667dadbde981de76c9a445f05","974d37d6804e210e52dc8d4130a2550b9c2b90c1ad9f622db207b76657bc57ff","98c2de88f3f2891ad032ea7477cfed6419f4f3e579dc45b5dac72899b1df3321","9cf66da6b94bbd791bd7a7b81fabcde5a14297199a18fc26a31c7cb8cbda0939","a0b8a2846719e0e745a68f08b56d097625c72f63f1564ddf9c60f45ed9eb2b58","a3fb9d363c99bca4b6db6886959e9c0aabfe2f1e110ed3dbab3d4997b0031902","a80716be93983947ff3e41086cc8bb18075344b7a48e0fd7bc5281415618041f","a9721138a34934686127616073db8f1ed2b7e8fff541d60b6f4f6e06b81157a9","a9cf1a30086bd4d08dabfe591a8a3e684a9014e1c6df50b9c79b2973aad70223","ab5b50316b3d41a60c5c43caef21e1b86b85574c2b7b83afae61c91f5bc91a82","abbdc5c6e0c6b9a4b30340037dd893205a30ea32866930f621e3d6f89421022a","acae32bcf3f12b7cf3f8a77dbc66b15d8b6baac48710a81c6dc0a2b26b473b09","adcc4c5e71008920f745467fdc0732a660940241608d3a99d67fd8a8cd00c494","af65c13be4b6ed2b938d1333010c2313a0000a0ad85a21e4da50598a561d9a5d","b3066063e0499ca8de396d55f4aab7ba539e6f85c992341de6f33bfa0c9c882e","b42ed86c01aa7fdce65fb86de0d22bb76909a53436239ef9c038c6462b7874c3","b5544cfdc05f46fd02db45c20411170ef06d4c61ca491ffb02196e2ff5f6ff92","b8ef9f4c14e011e8566155dbce20f7711a0ddedb5f332ceece9d584f3a041606","bda1a860ac655b68a21abccefe2ef18559cecc1a6e4935a4c855505f956f9fa4","beba9d628909257d5fdf37bf7b84c42932e1001660e06b4c2cabc02e4f958837","c02c0adb7a357ea8d70d260ea159608403feb348d4db503e551d380c62737a90","ca0201afee9957b97fdb9ed40156ace1efb191f7f94b434bfacf999b4e979569","cd528179cc54991c0c16fe229cd7282d75899dc1895df31b6fcd1c9ec150b035","ce8d3ad8aaac6cb67f00be558e83c13883a585e27cd6387750e9f7e94ab60828","ceb4add62d6cdb3ad5f91102f20cad26e6e428b758d556adcc77838d08a51e48","cf423e07d10eace22d97b33ec1845381e83816ba3db1bad332f40382b58a3358","d01c229182cc5cb9de3736f3f159384b3bdde14019a90b90d2ed545cf9fab60b","d3bcbd028d0203b8627bb798878e1425627e6bf655f86f5cc01d7553fb6b93a8","dc022309da14c13140b2bdacd9957fd5daf54cf7126ef672d455db8c4c932ff3","dcc4e8843f2dec287fbb547c35185c4953f5547e0591542b4bfda47077be183d","dd77c7e3b7aeb9bbfc2d21b0d99bd52877e39a25a70c2ee829d0ee77608d77f3","ddee07e6cf53f4f0995189b9e625c61518e1d564c8598851eb0b06c3aa8d63c9","de6bbd6e57d17354eb4ea7352d672cb37cbecf8690663da4d2ffa3166cc88394","de887394cb2c5cfaa9746e3bde8bea7a407fd322bec465abf4eb8756b224b278","e25c4bfcde85c53d19acaed67196e33137eb1e81817c732da81c07c8fb62d6c3","e5f26059f86b7d9968ca97d3b24a01125456b3dff9a81b0d832ec9486e6a371d","ea8c05e4836c06e54d7bb679ae9aa7eb8969a0e6df825ed417de710a2e90af0d","eb45c72c359e37a45138256f9fe20850a8ff75db6a13e5652f2ce1d1d8e7160f","eb76232240d02a67b004b0e0d028f88c4c986e99b1295e82b419a66b66ddf341","f384918735e1e2ea42a677b0ed6786fe86cc32d4ed0de2f6c265668455ba9ae2","f3c21c63842610156324428401fa1c3ef2d1452e08e388130ec33635d347fb8b","f5792e59e245ac2504483d55d78f5b3bec98cb4ba820af795570a100a3caf241","f9e570509460549ab8990041470de0ff1697d08e4cb1203067114931679d69e3","fad6ed55a66f9aac934b061afc223dfa44a903f7c35777b18a3c1025a900f861","fc2f6d0b2f323908189e4c0cfc70963cdbd32689f23a5ded702a4f420e8e17df","ff9cee42b333845933a98f2d2627324d9c71ae4af70b223c07abcf6f04d0cd3e"]);
async function sha256(text){
 const data=new TextEncoder().encode(text);
 const result=await crypto.subtle.digest('SHA-256',data);
 return Array.from(new Uint8Array(result),n=>n.toString(16).padStart(2,'0')).join('');
}
  function connectEvidence(review, byBody) {
    const summary = review.evidence;
    summary.bodies = byBody.size;
    for (const [digest, questions] of byBody) {
      let hasMiss = false;
      for (const id of questions) {
        if (review.scored.get(id).side === 'opposite') hasMiss = true;
        if (questions.size < 2) continue;
        if (!review.shared.has(id)) review.shared.set(id, []);
        review.shared.get(id).push({digest, questions});
      }
      if (hasMiss) summary.missBodies++;
      if (questions.size > 1) summary.reused++;
    }
    summary.questions = review.shared.size;
    for (const id of review.shared.keys()) {
      if (review.scored.get(id).side === 'opposite') summary.linkedMisses++;
    }
  }

// Only the approved topic and ledger pairs from readPublic may enter.
// Score once per question, and count shared result documents separately.
function scoreArchive(items,parents,observed){
 const scored=new Map(),byBody=new Map(),ids=new Set();
 const result={scored,shared:new Map(),visible:0,opposite:0,tied:0,mean:null,
   evidence:{bodies:0,reused:0,questions:0,missBodies:0,linkedMisses:0}};
 function exclusion(item){
  const row=parents.get(item.id);
  if(!row || row.sealed!==true || row.closed_loop!==true ||
     row.outcome!==item.outcome || !['occurred','did_not_occur'].includes(row.outcome) ||
     row.probability!==item.probability || !Number.isFinite(row.probability) ||
     row.probability<0 || row.probability>1 || !item.results.length)return true;
  const start=iso(item.issued_at),end=iso(row.resolved_at);
  if(iso(row.issued_at)!==start || iso(row.expires_at)!==iso(item.expires_at) ||
     start>=iso(item.expires_at) || start>=end || end>observed || iso(item.evidence.observed)>start ||
     !item.results.every(r=>iso(r.observed)>start && iso(r.observed)<=end))return true;
  for(const ref of item.results){
   if(!byBody.has(ref.digest))byBody.set(ref.digest,new Set());
   byBody.get(ref.digest).add(item.id);
  }
  return false;
 }
 for(const x of items){
  if(ids.has(x.id))throw Error('duplicate question');
  ids.add(x.id);
 }
     let loss = 0;
    for (const row of items) {
      if (!row.outcome) continue;
      result.visible++;
      const reason = exclusion(row);
      if (reason) {
        continue;
      }
      const {id, probability:p} = row;
      const happened = row.outcome === 'occurred';
      const side = p === 0.5 ? 'tie' : (p > 0.5) === happened ? 'same' : 'opposite';
      const error = (p - Number(happened)) ** 2;
      scored.set(id, {side, error});
      if (side === 'opposite') result.opposite++;
      if (side === 'tie') result.tied++;
      loss += error;
    }
    if (scored.size) result.mean = loss / scored.size;
    connectEvidence(result, byBody);
    return result;
}
  function instantNanos(value) {
    if (typeof value !== 'string') return null;
    const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
    if (!match) return null;
    const [, local, fraction = '', zone] = match;
    const calendar = Date.parse(local + 'Z');
    if (!Number.isFinite(calendar) || local.startsWith('0000-') ||
        new Date(calendar).toISOString().slice(0, 19) !== local) return null;
    const millis = Date.parse(local + zone);
    return Number.isFinite(millis) ? BigInt(millis) * 1000000n + BigInt(fraction.padEnd(9, '0')) : null;
  }
  function decisionReferences(card, raw) {
    // Only the older shape without this field may inherit the ledger references.
    return Object.hasOwn(card,'outcome_source_refs') ? card.outcome_source_refs : raw.outcome_source_refs;
  }
  function hasRegisteredHistory(p, raw) {
    const notes = Array.isArray(p.counterevidence)
      ? p.counterevidence.filter(note => typeof note === 'string' && note.trim()) : [];

    if (p === raw || p.source?.kind !== 'official_public' ||
        typeof p.topic_id !== 'string' || !/^[a-f0-9]{64}$/.test(p.topic_id) ||
        notes.length < 2 || notes.length !== p.counterevidence.length ||
        typeof p.rationale !== 'string' || typeof p.statement !== 'string') return false;
    const [count, caution] = notes;

    if (p.category === 'policy' &&
        caution === 'Publication frequency does not establish policy adoption, legal effect or market impact.') {
      const stat = /^(0|[1-9]\d?) of 12 historical weeks did not reach ([1-9]\d{0,8}) matching publications\.$/.exec(count);
      const history = /^최근 12주 중 (0|[1-9]\d?)주는 기준을 충족했고, (0|[1-9]\d?)주는 미달했습니다\. /.exec(p.rationale);
      const threshold = / 문서가 ([1-9]\d{0,2}(?:,\d{3})*)건 이상 나올까\?$/.exec(p.statement);
      if (!stat || !history || !threshold || threshold[1].replaceAll(',','') !== stat[2] ||
          history[2] !== stat[1] || Number(history[1])+Number(stat[1]) !== 12) return false;
      // The adjacent Korean rationale already includes both counts.
      const hits = Number(history[1]);
      // forecast_sources requires at least three hits. Its integer threshold
      // is strictly above the median, so at most six of twelve can qualify.
      return hits>=3 && hits<=6;
    }
    return false;
  }
  function scoreUnits(score) {
    return Number(score.toFixed(6).replace('.', ''));
  }

  function policyWindow(card, row, comparison) {
    if (!comparison?.body || comparison.category !== 'policy' || typeof card.statement !== 'string') return null;
    const match = /^(\d{4}-\d{2}-\d{2})부터 (\d{4}-\d{2}-\d{2})까지 (.+?)의 공개 문서 중 제목에 영문 단어 "([a-z]{4,30})"가 들어간 문서가 ([1-9]\d{0,2}(?:,\d{3})*)건 이상 나올까\?$/.exec(card.statement);
    if (!match || match[3].trim() !== match[3]) return null;
    const [,first,last,agency,term,count] = match;
    const start = instantNanos(first+'T00:00:00Z'), end = instantNanos(last+'T00:00:00Z');
    const day = 86400n * 1000000000n;
    // Replay the UTC calendar in multi_predictions._anchor. Two matching
    // public timestamps alone cannot establish a valid observation window.
    const issued = instantNanos(row.issued_at), resolved = instantNanos(row.resolved_at);
    const deadline = instantNanos(row.expires_at);
    const index = ref => ref.kind === 'official_public' &&
      new URL(ref.url).origin === 'https://www.federalregister.gov';
    if (start === null || end === null || end - start !== 6n * day ||
        issued < start - 7n * day || issued >= start - 6n * day ||
        deadline !== end + 8n * day || resolved > deadline || !index(card.source)) return null;
    for (const ref of decisionReferences(card,row)) {
      const at = instantNanos(ref.observed_at);
      if (!index(ref) || at < end + day || at / day !== resolved / day) return null;
    }
    return {start,end,first,last,agency,term,count};
  }

  function comparePolicyQuestions(data, review) {
    if (data.sections?.topics !== 'VERIFIED' || !review.frequency.policy) return;
    // Keep unpublished outcomes, conflicts and disqualified rows in the order.
    // Sorting only scored rows would silently jump over an intervening question.
    const groups = new Map(), byCard = new Map();
    for (const [row,card] of review.details) byCard.set(card,row);
    for (const card of data.topics) {
      if (typeof card?.topic_id !== 'string' || !/^[a-f0-9]{64}$/.test(card.topic_id)) continue;
      if (!groups.has(card.topic_id)) groups.set(card.topic_id,[]);
      const row = byCard.get(card);
      const comparison = row && review.frequency.rows.get(row.id);
      groups.get(card.topic_id).push({issued:instantNanos(card.issued_at),row,comparison,
        window:policyWindow(card,row,comparison)});
    }
    for (const group of groups.values()) {
      const ordered = group.every(q => q.issued !== null) &&
        new Set(group.map(q => q.issued)).size === group.length;
      if (ordered) group.sort((a,b) => a.issued < b.issued ? -1 : a.issued > b.issued ? 1 : 0);
      for (const [i,q] of group.entries()) {
        if (q.comparison?.category !== 'policy') continue;
        const afterMiss = q.comparison.side === 'opposite';
        const result = {status:'unknown'};
        if (afterMiss) review.followUps.set(q.row.id,result);
        const a = q.window, next = group[i+1];
        if (!ordered || !a) continue;
        if (!next) {
          result.status = 'absent';
          continue;
        }
        const b = next.window;
        if (!b || a.agency !== b.agency || a.term !== b.term || a.end >= b.start ||
            instantNanos(q.row.resolved_at) >= next.issued || q.comparison.body === next.comparison.body) continue;
        if (a.count !== b.count) {
          Object.assign(result,{status:'changed',from:a.count,to:b.count});
          continue;
        }
        // Hold the earlier probability fixed and score BOTH on the later outcome.
        // The earlier forecast's own score answers a different question.
        const {side,probability,registered} = next.comparison;
        const held = (q.row.probability - Number(next.row.outcome === 'occurred')) ** 2;
        review.priorPolicy.set(next.row.id,{
          id:q.row.id, prior:q.row.probability, probability, afterMiss, held, registered,
          order:Math.sign(scoreUnits(registered) - scoreUnits(held))
        });
        if (!afterMiss) continue;
        const status = side === 'tie' ? 'tie' : side === 'same' ? 'matched' :
          (q.row.probability > 0.5) === (probability > 0.5) ? 'repeat' : 'reversed';
        Object.assign(result,{status,id:next.row.id,first:b.first,last:b.last,
          issued_at:next.row.issued_at,probability,outcome:next.row.outcome});
      }
    }
  }


// Check the approved registration order before joining observations. A
// retracted or filtered middle question must not connect its neighbours.
const policyRosters = new Set(["01f4eefd138f644388b4a3558a1f289bd3c1edf0330042529821b4568e6bba10","046929c478bcf5608301a93e0c9cb7cebeca7d5cd40d7cac2a871fd8c539f0f5","0c6111c81d31611217c6f054ee8433819c19a8a835fead2e51c504d964c04f08","1ceedf3156d27720cfc2bd4f2d9ea09eab511526ca6ecdf30cf4006628f55f52","5b422d59c5fb602528b9b12973cd7378e7e884367b5dabb6c8d6e39ae482570c","5b6d258cecba356daea37a0e0feb629e121f5df039beff8827b35cb778b461d9","5cc33e9989290430319671a41cdd4312db55526028e4ddcd1441cf7d29c24be2","650cbe87beba0d5d1d4a5cd17639839244dbb54f2dba8b9c4a740b21e3f1667b","67c450165299c27ae1cc0d449ebe75805f3acb6f274d939a851b6e887b45ecfa","7d485707c23104656880538445e5aef77688271e7d3816735caca45a06f0c9f2","81264aaed7de2881cf2df318598aa2976115f0dcd776c192513a2159e65002c8","8fe5ca3ce7c50382a63b9c73820be7b6c5f331e0eebb683f8feaad773a18ae32","92b0dd4784f6a3a8de28fb815c0fd9234e13ba0a717a02b938912968248ecb94","a35e478ffbe4e6d500bfd41ddd724edfee52c5ee4377200b241d3e9b92f82303","b0f1c022aa09ab40a0743dac0fe15e9423665b8f2067f6c50a8444281ca2998a","b33046ad175951e01719022f21af3edd9b881c4db2699ca16fd07efb6770ee46","c670e43b911a4bad8527ddda2e6c72a36350665abbf110cfa1c11aac3b057b9f","da2b66f8a1d469701fe6f72f18ed6f553e5bd12510728c3b96a77d4c53d325f1","dd0cc7c0756e83b72997baa70574dbebcc0dae4fc1157cc7b19ae61a01a756af","f4abc05ac998c43b4f9464deef06c69a25d184e3dda1fcda45863a7d3b8316c9","fd79798402c275c48ddf55fd00cacd96e79843abb26ae1aac4e9368591b9e6f8"]);
  function priorChecks(review, pairs, scope) {
    if (!pairs.length) return null;
    const {rows} = review.frequency;
    const byBody = new Map(), omissions = new Map();
    let held = 0, registered = 0, lower = 0, higher = 0, shared = 0;
    for (const [index,[id,q]] of pairs.entries()) {
      held += q.held;
      registered += q.registered;
      if (q.order < 0) lower++;
      if (q.order > 0) higher++;
      // comparePolicyQuestions requires one distinct digest at each endpoint.
      for (const body of [rows.get(q.id).body,rows.get(id).body]) {
        if (!byBody.has(body)) byBody.set(body,[]);
        byBody.get(body).push(index);
      }
    }
    for (const [body,indices] of byBody) {
      if (indices.length > 1) shared++;
      // Ordered numeric positions avoid collisions between public identifiers.
      const key = indices.join(',');
      if (!omissions.has(key)) omissions.set(key,{indices,documents:[]});
      omissions.get(key).documents.push(body);
    }
    const n = pairs.length;
    const order = (a,b) => Math.sign(scoreUnits(b)-scoreUnits(a));
    const full = order(held/n,registered/n);
    const checks = {lower:0,equal:0,higher:0,empty:0}, flips = [];
    for (const {indices,documents} of omissions.values()) {
      const left = n-indices.length;
      if (!left) {checks.empty++; continue;}
      let droppedHeld = 0, droppedRegistered = 0;
      for (const i of indices) {
        droppedHeld += pairs[i][1].held;
        droppedRegistered += pairs[i][1].registered;
      }
      const a = (held-droppedHeld)/left, b = (registered-droppedRegistered)/left;
      const side = order(a,b);
      checks[side < 0 ? 'lower' : side > 0 ? 'higher' : 'equal']++;
      if (side * full >= 0) continue;
      const ids = indices.map(i => pairs[i][0]);
      const result = {ids,documents,n:left,held:a,registered:b};
      flips.push(result);
      const {affected} = review.priorSensitivity;
      for (const i of indices) {
        const [id,q] = pairs[i];
        if (!affected.has(id)) affected.set(id,[]);
        const role = documents.length > 1 ? 'either' : documents[0] === rows.get(q.id).body ? 'prior' : 'current';
        affected.get(id).push({scope,role,result});
      }
    }
    return {n,held:held/n,registered:registered/n,lower,higher,equal:n-lower-higher,
      documents:byBody.size,shared,checks,flips};
  }

async function policyFollowUps(f, parents, items, review) {
 const accepted = new Map(items.map(x=>[x.id,x]));
 const groups = new Map(), follow = new Map();
 for (const card of f.topics) {
   const x=accepted.get(card.id);
   if (x?.category==='policy' && review.scored.get(x.id)?.side==='opposite')
     follow.set(x.id,{status:'unknown'});
   if (card.category!=='policy' || !/^[a-f0-9]{64}$/.test(card.topic_id)) continue;
   if(!groups.has(card.topic_id))groups.set(card.topic_id,[]);
   groups.get(card.topic_id).push(card);
 }
 const details=new Map(), rows=new Map(), topics=[];
 await Promise.all([...groups].map(async ([topic,group])=>{
   if(group.some(c=>accepted.get(c.id)?.category!=='policy'))return;
   group.sort((a,b)=>iso(a.issued_at)<iso(b.issued_at)?-1:iso(a.issued_at)>iso(b.issued_at)?1:0);
   if(!policyRosters.has(await sha256(JSON.stringify([topic,group.map(c=>c.id)]))))return;
   for(const card of group){
     topics.push(card);
     const row=parents.get(card.id), score=review.scored.get(card.id);
     if(!score || !row)continue;
     const refs=decisionReferences(card,row);
     if([f,card,row,card.source,...refs].some(r=>r.synthetic || r.synthetic_transport))continue;
     if(!hasRegisteredHistory(card,row))continue;
     details.set(row,card);
     const bodies=new Set(refs.map(x=>x.sha256));
     rows.set(row.id,{category:'policy',side:score.side,probability:row.probability,
       registered:score.error,body:bodies.size===1?refs[0].sha256:null});
   }
 }));
 const pairs=new Map();
 comparePolicyQuestions({topics,sections:f.sections},{details,frequency:{rows,policy:true},followUps:follow,priorPolicy:pairs});
 const compared=[...pairs].filter(([,q])=>q.afterMiss).sort(([a],[b])=>a<b?-1:a>b?1:0);
 const context={frequency:{rows},priorSensitivity:{affected:new Map()}};
 const sensitivity=priorChecks(context,compared,'afterMiss');
 return {follow,pairs,sensitivity};
}
async function readPublic(raw){
 const f=JSON.parse(raw);
 const valid=x=>{if(!x)throw Error('unverified feed')};
 const hash=f.integrity?.snapshot_sha256;
 valid(f.sections?.topics==='VERIFIED' && f.schema==='wie.public-live/1' && f.integrity.status==='VERIFIED' &&
   /^[a-f0-9]{64}$/.test(f.integrity.ledger_sha256) && /^[a-f0-9]{64}$/.test(hash) &&
   Array.isArray(f.integrity.reasons) && !f.integrity.reasons.length &&
   f.publication.delivery==='public_branch_cdn' && f.freshness.state==='FRESH');
 // The publisher orders keys. Strip only formatting outside strings, retaining
 // original decimal/exponent spellings when checking the snapshot digest.
 const compact=raw.replace(/"(?:[^"\\]|\\.)*"|[ \r\n\t]+/g,s=>s[0]==='"'?s:'');
 const token=',"snapshot_sha256":"'+hash+'"';
 valid(compact.split(token).length===2 && (await sha256(compact.replace(token,'')))===hash);
 const seconds=f.freshness.stale_after_seconds;
 valid(Number.isInteger(seconds) && seconds>0 && seconds<=7200);
 const observed=iso(f.observed_at), issued=iso(f.generated_at);
 valid(observed<=issued && Date.parse(f.generated_at)<=Date.now());
 const until=new Date(Date.parse(f.observed_at)+1000*seconds).toISOString().slice(0,-1)+observed.slice(-3)+'Z';
 valid(Date.parse(until)>Date.now());
 for(const rows of [f.predictions,f.topics,f.canonical_chart]){
   valid(Array.isArray(rows) && rows.length<=5000 && new Set(rows.map(x=>x.id)).size===rows.length);
 }
 const parents=new Map(f.predictions.map(x=>[x.id,x]));
 const chart=new Set(f.canonical_chart.map(x=>x.id));
 const entries=await Promise.all(f.topics.map(async t=>{
   const p=parents.get(t.id);
   if(!p || chart.has(t.id) || !approvedRows.has(await sha256(JSON.stringify([t,p]))))return null;
   valid(p.sealed===true && iso(t.issued_at)<=observed && iso(t.source.observed_at)<=iso(t.issued_at));
   if(t.outcome)valid(iso(p.resolved_at)<=observed && t.outcome_source_refs.every(r=>iso(r.observed_at)<=iso(p.resolved_at)));
   const ref=r=>({url:r.url,observed:r.observed_at,pub:r.publication_date??null,digest:r.sha256,
     credits:t.category==='business'?['Source: U.S. Securities and Exchange Commission (SEC EDGAR)']:[]});
   const {id,title,statement,category,method,rationale,probability,issued_at,expires_at,outcome}=t;
   return {id,title,statement,category,method,rationale,probability,issued_at,expires_at,outcome,
     evidence:ref(t.source),results:outcome?t.outcome_source_refs.map(ref):[]};
 }));
 const items=entries.filter(Boolean);
 const review=scoreArchive(items,parents,observed);
 Object.assign(review,await policyFollowUps(f,parents,items,review));
 return {schema:'wie.observatory/1',status:'VERIFIED',observed:f.observed_at,issued:f.generated_at,
   snapshot:hash,valid_until:until,source_gaps:f.operation.status==='SOURCE_GAPS' || f.run?.status==='COMPLETE_WITH_SOURCE_GAPS',items,review};
}

async function refresh(){
  const serial=++generation;
  request?.abort();
  const ctrl=request=new AbortController();
  const slow=setTimeout(()=>ctrl.abort(),12000);
  try {
    const res=await fetch(publication+'?refresh='+Math.floor(Date.now()/60000),{signal:ctrl.signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
    if(!res.ok || !/^(?:application\/json|text\/plain)(?:;|$)/i.test(res.headers.get('content-type')||''))throw Error('response');
    if(Number(res.headers.get('content-length'))>4194304)throw Error('size');
    const data=await res.text();
    if(data.length>4194304)throw Error('size');
    const value=await readPublic(data);
    if(serial!==generation || document.hidden)return;
    if(ctrl.signal.aborted)throw Error('timeout');
    const stamp=verify(value);
    issued=stamp;latestObservation=iso(value.observed);
    if(!value.items.length){reset('현재 공개할 수 있는 예측이 없습니다.');return;}
    const body=readingKey(value);
    if(current===body && running){
      refreshPublication(value);
      return;
    }
    reset('공개 기록을 확인하고 있습니다.');
    current=body;
    deadline=Date.parse(value.valid_until);
    timer=setTimeout(()=>stop('표시 기한이 지났습니다. 최신 기록을 다시 확인해 주세요.'),Math.max(0,deadline-Date.now()));
    running=new AbortController();
    const openingMenu=gate.querySelector('details');
    const expanded=openingMenu?.open;
    if(openingMenu)openingMenu.open=false;
    document.body.replaceChildren(shell.cloneNode(true));
    document.body.classList.add('entered');
    refreshPublication=mount(value,running.signal);
    if(expanded && !document.querySelector('dialog[open]'))document.getElementById('menu').click();
  }catch(error){
    if(serial===generation)reset(error instanceof EarlierPublication ?
      '직전에 확인한 기록보다 이른 자료가 도착해 표시를 멈췄습니다. 잠시 후 다시 확인해 주세요.' :
      '공개 기록을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  }finally{clearTimeout(slow);}
}
document.getElementById('again').onclick=refresh;
gate.addEventListener('click',e=>{
  if(e.target.closest('a[href="#story"],a[href="#catalog"]') && !running && !gate.querySelector('#again')?.hidden)refresh();
});
window.addEventListener('pagehide',()=>stop('공개 기록을 다시 확인합니다.'));
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)stop('공개 기록을 다시 확인합니다.');
  else refresh();
});
for(const action of ['click','keydown','pointerdown','focusin'])document.addEventListener(action,e=>{
  if(deadline && Date.now()>=deadline){e.preventDefault();e.stopImmediatePropagation();stop('표시 기한이 지났습니다. 최신 기록을 다시 확인해 주세요.');}
},true);
setInterval(()=>{if(!document.hidden)refresh();},60000);
if(!document.hidden)refresh();

function mount(archive,signal) {
  const listen=(node,key,fn,options={})=>node.addEventListener(key,fn,
    typeof options==='boolean'?{capture:options,signal}:{...options,signal});
  const requestAnimationFrame=fn=>window.requestAnimationFrame(t=>{if(!signal.aborted)fn(t)});
  const setTimeout=(fn,ms)=>window.setTimeout(()=>{if(!signal.aborted)fn()},ms);
/* Procedural field. Coordinates are in radii. Each thread winds over a perturbed sphere.
   Its last dimension controls luminosity; it is decorative, never a statistical chart. */
function lens(x,y,t,mode,tilt){
 const {PI,sin,cos,pow,sqrt}=Math, tau=2*PI;
 const a=tau*x+t*.09, k=2*y-1, b=k*1.46;
 const f=sin(3*a+t*.35+5*b), g=cos(6*b-2*a+t*.21);
 const r=1+.08*f+.055*g+.032*sin(8*a-5*b+t*.38);
 const u=a+.46*sin(3*b+t*.2)+.12*g, v=b+.08*f*cos(b);
 const slope=tilt+mode*.87+.05*sin(t*.25), spin=.14+.30*mode;
 let X=r*cos(v)*cos(u),Y=r*sin(v),Z=r*cos(v)*sin(u);
 const h=Y*cos(slope)-Z*sin(slope), z=Z*cos(slope)+Y*sin(slope);
 return [X*cos(spin)-h*sin(spin), X*sin(spin)+h*cos(spin),z,
 .17+.50*pow(.5+.5*cos(7*a+5*b-t*.46),4)+.19*pow(.5+.5*f,4),y>.49&&y<.51?1:0];
}

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const stage=$('.stage'), plate=$('#plate'), header=$('#head'), hero=$('.hero'),story=$('#story'), feature=$('#focus'), catalog=$('#catalog'), canvas=$('#light'),ctx=canvas.getContext('2d');
let width,height,narrow,X,Y,R,raf=0,last=-Infinity,px=0,py=0,yaw=0,pitch=0,slide=0,angle=0,dirty=true,stopped=false;
const media=matchMedia('(prefers-reduced-motion: reduce)'), calm=()=>media.matches||stopped;
const mix=(a,b,k)=>a+(b-a)*k, clamp=x=>Math.min(1,Math.max(0,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x)),twopi=Math.PI*2;
const storyY=()=>story.offsetTop;
function schedule(force=true){
 dirty=dirty||force;
 if(!raf&&!document.hidden)raf=requestAnimationFrame(render);
}
function measure(){
 width=stage.clientWidth;height=stage.clientHeight;narrow=innerWidth<=820;
 const scale=Math.max(plate.clientWidth/1672,plate.clientHeight/941),[x,y]=getComputedStyle(plate).objectPosition.split(' ').map(v=>parseFloat(v)/100);
 X=(plate.clientWidth-1672*scale)*x+1186*scale;Y=plate.offsetTop+(plate.clientHeight-941*scale)*y+357*scale;R=269*scale;
 for(let [k,v] of Object.entries({ox:X,oy:Y,r:R}))stage.style.setProperty('--'+k,v+'px');
 const ratio=Math.min(devicePixelRatio||1,1.75,2350/width);
 canvas.width=width*ratio;canvas.height=height*ratio;ctx?.setTransform(ratio,0,0,ratio,0,0);
 alignTabs();schedule();
}
function point(x,y,r,color,alpha){
 ctx.fillStyle=color;ctx.globalAlpha=clamp(alpha);ctx.fillRect(x-r*.5,y-r*.5,r,r);
}
function halo(x,y,r,alpha,red=false){
 const a=ctx.createRadialGradient(x,y,0,x,y,r);
 a.addColorStop(0,red?'#ff5f2f':'#fff');a.addColorStop(.18,red?'#ff5324a8':'#ffffff88');a.addColorStop(1,red?'#ff390000':'#ffffff00');
 ctx.fillStyle=a;ctx.globalAlpha=alpha;ctx.fillRect(x-r,y-r,2*r,2*r);
}
function antenna(t,p){
 const fade=1-smooth(p/.38), radius=R*1.13;
 ctx.save();ctx.translate(X,Y);ctx.rotate(-.18+.055*pitch);
 for(let i=0;i<144;i++){
   const a=i*twopi/144+.036*t,r=radius+.05*R*Math.sin(a*2+t*.14)*yaw;
   const size=i%12===0?8:2;
   ctx.beginPath();ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);ctx.lineTo(Math.cos(a)*(r+size),Math.sin(a)*(r+size));
   ctx.lineWidth=.9;ctx.strokeStyle='#151a20';ctx.globalAlpha=fade*(size===2?.35:.7);ctx.stroke();
 }
 for(let k=0;k<3;k++){
   const a=t*.14+k*twopi/3+1.5, f=radius+.05*R*Math.sin(a*2+t*.14)*yaw;
   ctx.fillStyle=k?'#20252c':'#ff4912';ctx.globalAlpha=fade;
   ctx.beginPath();ctx.arc(f*Math.cos(a),f*Math.sin(a),k?2:4,0,twopi);ctx.fill();
 }
 ctx.restore();
 const q=.65*Math.sin(.54*t+.45*yaw);
 halo(X+q*R,Y+R*(.115-.094*q),R*.20,fade*.57,true);
 halo(X+q*R,Y+R*(.115-.094*q),R*.062,fade);
 for(let i=1;i<(narrow?67:138);i++){
  const a=i*2.39996+t*(.025+(i%5)*.004),z=Math.cos(a),r=R*(1.14+.82*(i%41)/41);
  const x=X+Math.sin(a)*r+yaw*16*z,y=Y+Math.cos(a)*r+pitch*18*z;
  if(x<width*.46&&!narrow)continue;
  point(x,y,i%21?1.4:3,i%21?'#fff':'#ff4d20',fade*(.45+.33*z));
 }
}
function passage(k,t){
 // A perspective camera crosses concentric apertures, with near-plane clipping.
 const phase=clamp((k-.045)/.875),alpha=Math.sin(Math.PI*phase);
 const ox=mix(X,width*.5,phase)+yaw*26,oy=mix(Y,height*.5,phase)+pitch*21;
 // Spiral of copper-lit particles around the viewing axis.
 for(let a=0;a<7;a++){
  const lane=a*.87+t*.083;
  for(let i=0;i<510;i++){
   const u=i/510, z=.3+((u*4+4-phase*3.8)%4);
   const phi=lane+6*u+.14*Math.sin(z*2+t*.31), d=R*(.62+.32*Math.cos(phi*3+z)) / z;
   const x=ox+Math.sin(phi)*d, y=oy+Math.cos(phi)*d;
   point(x,y,1.1+1.15/z,a===0?'#ff5925':'#dee8fa',alpha*.90/(1+z*.31));
  }
 }
 halo(ox,oy,R*.44,.42*alpha,true);
 for(let j=0;j<27;j++){
   const z=.14+((27+j-25*phase)%27)*.148,r=R*1.05/z;
   const cx=ox+Math.sin(z*1.6+t*.23)*z*R*.21,cy=oy+Math.cos(z+t*.29)*R*.13*z;
   ctx.globalAlpha=alpha*.45/(1+z*.8);ctx.strokeStyle=j%7?'#e8ecf0':'#ff4d1a';ctx.lineWidth=j%7?.9:2;
   ctx.beginPath();ctx.arc(cx,cy,r,0,twopi);ctx.stroke();
   for(let n=0;n<59;n++){const f=twopi*n/59+.32*z+t*.052;
    point(cx+Math.sin(f)*r,cy+Math.cos(f)*r,1.3/(z+.23),n%13?'#fdfefe':'#ff5826',.75*alpha);
   }
 }
}
let rows=90,columns=179,overruns=0;
function sculpture(t,progress){
 const f=smooth((progress-.55)/.44),endR=narrow?Math.min(width*.415,height*.175):Math.min(width*.202,height*.324);
 const cx=mix(width*.48,width*(narrow?.5:.72),f),cy=mix(height*.5,height*(narrow?.67:.52),f);
 const radius=endR*(1+3.3*(1-f));
 const m=narrow?Math.min(rows,64):rows,n=narrow?Math.min(129,columns):columns;
 for(let j=0;j<=m;j++)for(let i=0;i<n;i++){
  const [x,y,z,l,hot]=lens(i/n,j/m,t+yaw*1.9,angle,.31+pitch*.19);
  const s=radius/(1-z/4.8),h=x*s,v=y*s;
  const edge=(h*h+v*v)/(radius*radius),fade=clamp(.10+edge*1.95)*clamp(f*1.8);
  const size=Math.max(.85,Math.min(2.3, .9+.56*z+radius/520));
  point(cx+h,cy+v,size,hot?'#ff5925':'#e1ecf5',fade*(hot?.96:l*(1.04+.58*z)));
 }
 halo(cx+Math.cos(t*.34)*radius*.65,cy+Math.sin(t*.41)*radius*.67,radius*.68,.064*f,true);
}
function render(now){
 raf=0;
 const y=scrollY, end=storyY(),active=y<catalog.offsetTop&& !document.querySelector('dialog[open]');
 if(!dirty&&(!active||calm()))return;
 if(!dirty&&now-last<(narrow?40:32)){schedule(false);return}
 const p=clamp(y/end),k=calm()?(p<.5?0:1):p,t=calm()?0:now*.001;
 const first=1-smooth((k-.04)/.23),second=smooth((k-.70)/.26);
 if(dirty){
   const paper=y>=catalog.offsetTop-90,inside=p>.31&&!paper;
   header.classList.toggle('dark',inside&&!paper);header.classList.toggle('paper',paper);
   for(const a of $$('#head nav a[href^="#"]'))a.toggleAttribute('aria-current',a.hash==='#story'?inside:paper);
   hero.inert=k>=.205;feature.inert=k<.81;
   $('.enter').hidden=k<.205||k>=.81;
   hero.style.opacity=first;feature.style.opacity=second;
   $('.iris').style.setProperty('--radius',smooth((k-.045)/.51)*Math.hypot(width,height)+'px');
   $('.snow').style.visibility=k>.6?'hidden':'visible';
   $('.heroCopy').style.translate=(-(1-first)*22)+'px 0px';
   $('.deck').style.translate='0 '+((1-second)*34)+'px';
   $('#quick').hidden=!paper||y+innerHeight>document.documentElement.scrollHeight-62;
   if(paper&&$('#quick').classList.contains('on')&&$('#quick').hidden)quick(false);
   dirty=false;
 }
 if(!active)return;
 ctx?.clearRect(0,0,width,height);
 yaw=calm()?0:mix(yaw,px,.094);pitch=calm()?0:mix(pitch,py,.094);angle=mix(angle,slide/3,calm()?1:.07);
 if(ctx){
  if(k<.4)antenna(t,k);
  if(k>.045&&k<.92)passage(k,t);
  if(k>.55){
    const stamp=performance.now();
    sculpture(t,k);
    if(!calm()&&performance.now()-stamp>22&&++overruns>3&&rows>44){
      rows=Math.max(44,rows-12);columns=Math.max(89,columns-24);overruns=0;
    }
  }
  ctx.globalAlpha=1;
 }
 last=now;if(!calm())schedule(false);
}
function updateMotion(){
 const off=calm();document.body.classList.toggle('still',off);
 $('#motion').setAttribute('aria-pressed',String(!off));
 $('#motion').title=media.matches?'기기의 움직임 줄이기 설정 적용 중':off?'움직임 켜기':'움직임 끄기';
 $('#motion').disabled=media.matches;
 if(off)document.getAnimations?.().forEach(a=>{if(a.effect?.getComputedTiming().endTime!==Infinity&&!a.effect?.target?.closest?.('#motion'))a.finish?.()});
 schedule();
}
$('#motion').onclick=()=>{stopped=!stopped;updateMotion()};
if(media.addEventListener)listen(media,'change',updateMotion);
listen(window,'pointermove',e=>{px=2*e.clientX/width-1;py=2*e.clientY/height-1},{passive:true});
listen(window,'scroll',()=>schedule(),{passive:true});
listen(window,'resize',measure);
function go(target){
 const pos=target==='#home'?0:target==='#story'?storyY():catalog.offsetTop;
 window.scrollTo({top:pos,behavior:calm()?'instant':'smooth'});
 schedule();
}

const data=archive.items, get=id=>data.find(x=>x.id===id);
const h=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const pct=x=>Number((100*x.probability).toFixed(1)).toString();
const date=s=>new Date(Date.parse(s)+32400000).toISOString().slice(0,10).replaceAll('-','.');
const fmt=s=>date(s)+' '+new Date(Date.parse(s)+32400000).toISOString().slice(11,19)+(s.match(/\.\d+(?=Z)/)?.[0]||'')+' KST';
const result=x=>({occurred:'조건 충족',did_not_occur:'조건 미충족'})[x.outcome]||'결과 미공개';
const icon=n=>'<svg aria-hidden="true"><use href="#'+n+'"/></svg>';
const saved=new Set(), detail=$('#detail'),menu=$('#navmenu'),query=$('#q'),toast=$('#toast');
let kind='all',sort='latest',limit=8,timer,loaded=false;
const resolved=data.filter(x=>x.outcome).length, business=data.filter(x=>x.category==='business').length;
const kst=fmt(archive.observed);
$('.stamp strong').textContent=kst.slice(0,16)+' KST';
$('.indexlink b').textContent=data.length;
$('.introline span:last-child').textContent=date(archive.observed);
$('.scope').textContent='공개 질문 '+data.length+'건  ·  결과 공개 '+resolved+'건  ·  결과 미공개 '+(data.length-resolved)+'건';
$('.sources button:first-child').hidden=!business;
$('.sources button:nth-child(2)').hidden=business===data.length;
function updatePublication({issued,snapshot}){
 archive.issued=issued;
 archive.snapshot=snapshot;
 $('footer .micro').textContent='MIGARYOS  /  '+date(issued).slice(0,4);
 const created=$('#content [data-issued]'), digest=$('#content [data-snapshot]');
 if(created)created.textContent=fmt(issued);
 if(digest)digest.textContent='SHA-256 '+snapshot;
}
updatePublication(archive);
const pick = ['P-000037','P-000076','P-000075','P-000015'].map(get).filter(Boolean);
for(const x of data){if(pick.length>=4)break;if(!pick.includes(x))pick.push(x);}
function amountKo(integer){
 const blocks = [];
 for(const [unit,n] of [['억',100000000],['만',10000],['',1]]){
   const v=Math.floor(integer/n);
   if(v)blocks.push(v.toLocaleString('ko-KR')+unit);
   integer%=n;
 }
 return blocks.join(' ');
}
const label=x=>x.title.split(' · ')[0].replace(/(, Inc\.| PBC| CORP)$/,'');
const specials=pick.map(x=>{
 const m=x.statement.match(/ 매출이 ([1-9][0-9,]*)달러 이상일까\?/);
 const revenue=m && Number(m[1].replaceAll(',',''));
 const desc=x.category==='business' && Number.isSafeInteger(revenue) && revenue>0 && revenue.toLocaleString('en-US')===m[1]
  ?'분기 매출이<br>'+amountKo(revenue)+'달러 이상일까?':h(x.statement);
 return [x.id,h(label(x)),desc];
});
const pair=pick.slice(0,2);
const same=pair.length===2 && pair[0].probability===pair[1].probability;
const opposite=same && pair.every(x=>x.outcome) && pair[0].outcome!==pair[1].outcome;
$('#cases').hidden=pair.length<2;
$('#cases h2').innerHTML=opposite?'같은 '+pct(pair[0])+'%,<br>두 개의 결과.':'두 예측을<br>비교해 보세요.';
$('#cases .micro').textContent=opposite?'TWO OUTCOMES':'COMPARISON';
$('#cases h2 + p').textContent=opposite?'등록 확률이 같아도 결과는 다를 수 있습니다. 두 기록의 근거와 판정을 확인해 보세요.':'두 기록을 열어 등록 당시의 조건과 공개된 결과를 대조할 수 있습니다.';
$('#next').disabled=$('#prev').disabled=pick.length<2;
function animate(node,frames,options){
 if(calm()||!node?.animate)return;
 return node.animate(frames,{duration:440,fill:'backwards',easing:'cubic-bezier(.23,.78,.14,1)',...options});
}
function reveal(el){animate(el,[{opacity:0,transform:'translateY(16px)',filter:'blur(6px)'},{opacity:1,transform:'none',filter:'blur(0px)'}]);}
function example(n,replay=true){
 slide=(n+specials.length)%specials.length;
 const [id,title,desc]=specials[slide],x=get(id);
 $('#count').textContent=String(slide+1).padStart(2,'0')+' / '+String(pick.length).padStart(2,'0');
 $('#example').innerHTML='<h2 class="shine">'+title+'</h2><p class="what">'+desc+'</p><p class="when">'+date(x.issued_at)+' 등록 &nbsp; · &nbsp; '+(x.category==='policy'?'미국 연방관보':'미국 SEC 공시')+'</p>';
 $('#probability').innerHTML=Array.from(pct(x),c=>'<span>'+c+'</span>').join('')+'<small>%</small>';
 $('#keep').dataset.like=id;$('#keep').setAttribute('aria-pressed',saved.has(id));
 $$('#steps button').forEach((btn,i)=>btn.setAttribute('aria-pressed',i===slide));
 if(replay){
  reveal($('#example'));
  $$('#probability span').forEach((el,i)=>animate(el,[{transform:'translateY(25px) scale(.65)',opacity:0},{transform:'translateY(-4px) scale(1.045)',opacity:1},{transform:'none'}],{delay:i*45}));
 }
 schedule();
}
$('#steps').innerHTML=specials.map(([id,title],i)=>'<button aria-label="'+title+' 예측" data-slide="'+i+'"><i></i></button>').join('');
$('#prev').onclick=()=>example(slide-1);$('#next').onclick=()=>example(slide+1);
$('#read').onclick=()=>openRecord(specials[slide][0]);$('#example').setAttribute('aria-live','polite');
function notify(s,error=false){
 toast.querySelector('span').textContent=s;
 toast.classList.toggle('error',error);toast.classList.add('on');
 clearTimeout(timer);timer=setTimeout(()=>toast.classList.remove('on'),3000);
}
$('#toast button').onclick=()=>toast.classList.remove('on');
function confetti(target){
 if(calm())return;
 const b=target.getBoundingClientRect();
 for(let i=0;i<18;i++){
  const a=i*2.4,r=30+i%6*9, el=document.createElement('i');el.className='shard';
  el.style.cssText='top:'+(b.y+b.height/2)+'px;left:'+(b.x+b.width/2)+'px;width:4px;height:7px;background:'+['#ff461f','#edb98c','#95a9bd'][i%3];
  document.body.append(el);
  const flight=animate(el,[{transform:'scale(.1)'},{transform:'translate('+r*Math.cos(a)+'px,'+(r*Math.sin(a)-28)+'px) rotate(160deg)',opacity:1,offset:.6},{transform:'translate('+r*Math.cos(a)*1.13+'px,'+(r*Math.sin(a)+14)+'px) rotate(260deg)',opacity:0}],{duration:570+12*i,easing:'ease-out'});
  if(flight)flight.finished.then(()=>el.remove(),()=>el.remove());else el.remove();
 }
}
function like(b){
 const id=b.dataset.like,add=!saved.has(id);
 if(add){saved.add(id);confetti(b)}else saved.delete(id);
 $$('[data-like]').filter(el=>el.dataset.like===id).forEach(el=>el.setAttribute('aria-pressed',add));
 if(kind==='saved'){renderList();if(!b.isConnected)$('#controls [data-kind=saved]').focus({preventScroll:true})}
 notify(add?'관심 기록에 추가했어요. 이 화면에서만 유지돼요.':'관심 기록에서 뺐어요.');
}
function openDialog(d){
 if(menu.open&&d!==menu)menu.close();
 if(!d.open)d.showModal();
 d.scrollTop=0;schedule();
}
function refBlock(x,ref,title){
 const src=ref.credits.length?ref.credits.map(h).join(' · '):(x.category==='business'?'Source: U.S. Securities and Exchange Commission (SEC EDGAR)':'미국 연방관보');
 return '<div class="evidence"><h3>'+title+'</h3><p>'+src+(ref.pub?' &nbsp;·&nbsp; '+h(ref.pub)+' 공개':'')+'</p><span class="meta">수신 '+fmt(ref.observed)+'</span><a href="'+h(ref.url)+'" target="_blank" rel="noopener noreferrer">공식 자료 열기 ↗</a><details><summary class="small">보관 당시 원문 지문</summary><code>SHA-256 &nbsp;'+h(ref.digest)+'</code></details></div>';
}
function followLabel(q){
 switch(q.status){
 case 'matched':return '다음에는 방향이 맞았습니다';
 case 'repeat':return '같은 방향으로 또 빗나갔습니다';
 case 'reversed':return '방향을 바꿨지만 다시 빗나갔습니다';
 case 'tie':return '다음에는 양쪽을 50%로 봤습니다';
 case 'changed':return '다음 질문의 기준이 '+q.from+'건에서 '+q.to+'건으로 바뀌었습니다';
 case 'absent':return '이 주제로 이후에 공개된 질문이 없습니다';
 default:return '다음 질문과 같은 조건인지 확인할 수 없습니다';
 }
}
function sensitivityPanel(){
 const {sensitivity:s,pairs}=archive.review;
 if(!s)return '';
 const rank=x=>Math.sign(scoreUnits(x.registered)-scoreUnits(x.held));
 const describe=x=>rank(x)<0?'새 확률의 오차가 작았습니다.':
   rank(x)>0?'직전 확률을 유지한 쪽의 오차가 작았습니다.':'표시한 자리까지 오차가 같았습니다.';
 const row=(label,a,b)=>'<tr><th scope="row">'+label+'</th><td>'+a.toFixed(6)+'</td><td>'+b.toFixed(6)+'</td></tr>';
 const count=s.checks.lower+s.checks.higher+s.checks.equal;
 const sign=rank(s);
 const changes=s.flips.length;
 const title=!count?'비교할 질문이 더 필요합니다':changes?'판정 자료 하나를 빼면 결론이 바뀝니다':
   !sign?'두 방식의 평균 오차가 같았습니다':'어느 쪽의 오차가 더 작았나요?';
 const baseline='<tr><th scope="col">비교 대상</th><th scope="col">직전 확률</th><th scope="col">새 확률</th></tr>';
 const refs=new Set();
 const rows=s.flips.map((caseSet,i)=>{
   for(const id of caseSet.ids)refs.add(pairs.get(id).id);
   return row((changes>1?(i+1)+'번 · ':'')+caseSet.ids.length+'쌍 제외',caseSet.held,caseSet.registered);
 }).join('');
 const links=[...refs].map(id=>{
   const q=archive.review.follow.get(id);
   return '<button class="chainLink" data-impact="'+id+'"><span>제외한 질문과 판정 보기 →</span>'+
     '<small>'+h(get(id).title)+'<br>'+id+' → '+q.id+'</small></button>';
 }).join('');
 const sets=changes>1?s.flips.map((group,i)=>'<p class="scoreNote">'+(i+1)+'번에서 뺀 쌍 · '+
   group.ids.map(id=>pairs.get(id).id+' → '+id).join(', ')+'</p>').join(''):'';
 const finding=changes?(changes===1?'원문 하나와 연결된 '+s.flips[0].ids.length+'쌍을 빼면 남은 '+s.flips[0].n+'쌍에서는 '+
   (sign<0?'직전 확률을 유지한 쪽의':'새 확률을 쓴 쪽의')+' 평균 오차가 더 작았습니다.':'두 방식의 순위가 바뀐 경우가 '+changes+'번 있었습니다.'):
   count?(sign?'두 방식의 순위가 뒤집힌 경우는 없었습니다.':'전체 평균이 같아 순위 역전은 따로 세지 않았습니다.'):'어느 자료를 빼도 비교할 쌍이 남지 않습니다.';
 const note='판정 원문 '+s.documents+'개를 하나씩 빼고, 그 원문을 쓴 질문 쌍도 함께 뺐습니다. '+
    '빠지는 쌍이 같으면 한 번만 셌습니다. '+(count?'비교 가능한 '+count+'가지 중 새 확률의 오차가 작은 경우는 '+s.checks.lower+
    '가지, 큰 경우는 '+s.checks.higher+'가지, 동률은 '+s.checks.equal+'가지입니다.':'')+
    (s.checks.empty?' 남은 쌍이 없어 계산하지 못한 경우는 '+s.checks.empty+'가지입니다.':'');
 return '<section class="sensitivity"><h3>'+title+'</h3><p>빗나간 뒤의 '+s.n+'쌍에서 다음 결과에 직전 확률과 새 확률을 각각 대입했습니다. '+
    describe(s)+'</p><table><caption>평균 제곱오차 · 작을수록 좋습니다</caption><thead>'+baseline+'</thead><tbody>'+
    row('전체 '+s.n+'쌍',s.held,s.registered)+rows+'</tbody></table><p>'+finding+'</p>'+sets+links+
    '<details><summary>판정 자료를 빼고 비교한 방법</summary><p class="scoreNote">'+note+
    ' 같은 원문의 기준은 공개된 SHA-256 지문입니다. 이 비교 횟수를 독립된 시험 횟수로 볼 수 없습니다.</p></details></section>';
}

function followSummary(){
 const {follow}=archive.review;
 if(!follow.size)return '';
 const all=[...follow].sort(([a],[b])=>get(a).issued_at.localeCompare(get(b).issued_at));
 const count=status=>all.filter(([,q])=>q.status===status).length;
 const n=all.filter(([,q])=>q.id).length;
 const lines=[['matched','다음에는 방향이 맞음'],['tie','다음에는 양쪽 모두 50%'],
  ['repeat','같은 방향으로 또 빗나감'],['reversed','반대로 예상했지만 빗나감']];
 const missing=[['changed','건수 기준 변경'],['absent','후속 질문 없음'],['unknown','비교 보류']]
   .filter(([k])=>count(k)).map(([k,label])=>label+' '+count(k)+'건');
 return '<section class="followSummary"><h3>빗나간 뒤에는 어떻게 예측했나요?</h3>'+
  '<p>미국 연방관보 공고 예측에서 빗나간 '+follow.size+'건 중 '+n+'건은 같은 기관과 단어, 같은 건수 기준으로 다음 예측을 비교할 수 있었습니다.</p>'+
  '<dl class="followCounts">'+lines.filter(([k])=>count(k)).map(([k,label])=>'<div><dt>'+label+'</dt><dd>'+count(k)+'건</dd></div>').join('')+'</dl>'+
  (missing.length?'<p class="scoreNote">비교에서 제외한 경우 · '+missing.join(' · ')+'</p>':'')+
  all.filter(([,q])=>q.status==='repeat').map(([id,q])=>'<button data-repeat="'+id+'" class="chainLink"><span>두 번 빗나간 질문 보기 →</span><small>'+h(get(id).title)+'<br>'+id+' → '+q.id+'</small></button>').join('')+
  sensitivityPanel()+
  '<p class="scoreNote">같은 주제의 바로 다음 질문이 앞선 판정 뒤에 등록된 경우만 비교했습니다. 같은 주제가 여러 번 포함될 수 있어 학습 효과를 판단하기에는 이릅니다.</p></section>';
}
function followDetail(x,back,repeat){
 const {follow,pairs}=archive.review;
 const q=follow.get(x.id), prev=pairs.get(x.id);
 const attrs=' data-origin="'+back+'"'+(repeat==='impact'?' data-impact-start':repeat?' data-chain-start':'');
 let html='';
 if(prev?.afterMiss && follow.get(prev.id)?.id===x.id){
   const earlier=get(prev.id);
   html+='<button class="chainLink" data-prior="'+prev.id+'"'+attrs+'>← 직전 예측 보기 · '+prev.id+
    '<small>조건 충족 확률 '+pct(earlier)+'% · '+result(earlier)+'</small></button>';
 }
 if(q){
   html+='<h3>'+followLabel(q)+'</h3>';
   if(q.id){
     const next=get(q.id), pair=pairs.get(q.id);
     html+='<p>'+h(next.statement)+'</p><button class="chainLink" data-follow="'+q.id+'"'+attrs+
       '><span>다음 예측과 판정 근거 보기 →</span><small>'+q.id+' · 조건 충족 확률 '+pct(next)+'% · '+result(next)+'</small></button>'+
       '<p class="scoreNote">'+(x.probability===next.probability?
         '처음과 같은 '+pct(x)+'%로 예측했습니다. '+(q.status==='repeat'?(next.outcome==='occurred'?'두 번 모두 실제 공고 수는 기준을 충족했습니다. ':'두 번 모두 실제 공고 수는 기준에 미치지 못했습니다. '):'')+
         '두 번째 예측의 제곱오차는 '+pair.registered.toFixed(6)+'입니다.':
         '다음 결과를 기준으로 제곱오차를 비교했습니다. 직전 확률('+pct(x)+'%)을 유지하면 '+pair.held.toFixed(6)+
         ', 새로 등록한 확률('+pct(next)+'%)을 쓰면 '+pair.registered.toFixed(6)+'입니다. 값이 작을수록 오차가 작습니다.')+'</p>';
   }else html+='<p class="scoreNote">같은 조건의 후속 비교에서 제외했습니다.</p>';
 }
 return html?'<section class="followDetail" aria-label="같은 주제의 예측">'+html+'</section>':'';
}
function showScores(back,repeat=false){
 const {scored,visible,opposite,tied,mean,evidence}=archive.review;
 const n=scored.size;
 const misses=data.filter(x=>scored.get(x.id)?.side==='opposite')
   .sort((a,b)=>scored.get(b.id).error-scored.get(a.id).error || a.id.localeCompare(b.id));
 $('#identifier').textContent='WIE  /  '+date(archive.observed);
 const scope='기업·정책 질문 '+data.length+'건 중 결과를 공개한 '+visible+'건을 확인했습니다. '+
   (visible>n?'그중 등록과 판정 근거를 대조할 수 없는 '+(visible-n)+'건은 채점에서 제외했습니다. ':'')+
   '결과 미공개 '+(data.length-visible)+'건은 채점하지 않았습니다.';
 const scores=n?
   '<div class="audit scorePair"><div><span>WIE · '+n+'건</span><strong>'+mean.toFixed(6)+'</strong></div>'+
   '<div><span>모두 50%로 예측</span><strong>0.250000</strong></div></div>'+
   '<p>브라이어 점수는 등록한 확률과 실제 결과의 차이를 제곱해 평균한 값입니다. 0에 가까울수록 오차가 작습니다.</p>'+
   '<h3>어느 쪽을 더 높게 봤나요?</h3><p>확률을 더 높게 준 쪽으로 결과가 나온 질문은 '+(n-opposite-tied)+'건, 반대쪽으로 나온 질문은 '+opposite+'건입니다. 양쪽에 50%씩 준 '+tied+'건도 점수에 포함했습니다.</p>'+
   '<p class="scoreNote">질문마다 한 번씩 계산합니다. '+(evidence.questions?evidence.questions+'개 질문이 다른 질문과 판정 자료를 공유합니다. ':'')+'서로 독립된 시험으로 볼 수 없으며 전체 예측 성능을 뜻하지 않습니다.</p>':
   '<h3>아직 점수를 낼 수 없습니다.</h3>';
 $('#content').innerHTML='<h2 id="title" tabindex="-1">예측 성적</h2><p>'+h(scope)+'</p>'+scores+
   '<p class="scoreNote">'+fmt(archive.observed)+' 기준입니다. 검색이나 관심 기록 선택은 성적에 영향을 주지 않습니다. 시장 차트는 제외합니다.'+
   (archive.source_gaps?' 이 회차의 자료 수집에 공백이 있습니다.':'')+'</p>'+
   followSummary()+
   (opposite?'<h3>예상과 달랐던 질문 '+opposite+'건</h3><p>오차가 큰 순서입니다. 질문을 열면 등록할 때의 근거와 실제 판정에 쓴 자료를 볼 수 있습니다.</p>'+
   '<div class="scoreList">'+misses.map(x=>'<button class="missRow" data-miss="'+x.id+'"><strong>'+h(x.statement)+'</strong><small>조건 충족 확률 '+pct(x)+'% · '+result(x)+'</small><span class="meta">'+x.id+' · 제곱오차 '+scored.get(x.id).error.toFixed(6)+'</span>'+(archive.review.follow.has(x.id)?'<span class="missFollow">'+h(followLabel(archive.review.follow.get(x.id)))+'</span>':'')+'</button>').join('')+'</div>':'');
 openDialog(detail);
 const target=back && $('#content [data-'+(repeat==='impact'?'impact':repeat?'repeat':'miss')+'="'+back+'"]');
 if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'center'});}
 else $('#title').focus({preventScroll:true});
}
function scoreNote(x){
 const m=archive.review.scored.get(x.id);
 if(!m)return x.outcome?'<p class="scoreNote">등록과 판정 근거를 대조할 수 없어 채점에서 제외했습니다.</p>':'';
 const line={opposite:'확률을 더 낮게 준 쪽으로 결과가 나왔습니다.',tie:'양쪽에 같은 확률을 줬습니다.',same:'확률을 더 높게 준 쪽으로 결과가 나왔습니다.'}[m.side];
 return '<p>'+line+' 이 질문의 제곱오차는 '+m.error.toFixed(6)+'입니다.</p>'+
   (archive.review.shared.has(x.id)?'<p class="scoreNote">이 질문의 판정 자료를 다른 질문에도 사용했습니다.</p>':'');
}
function openRecord(id,fromScore=false,origin=id,repeat=false){
 const x=get(id); if(!x)return;
 $('#identifier').textContent=x.id+'  /  '+(x.category==='business'?'기업 공시':'정책 문서');
 const c=$('#content');
 c.innerHTML=(fromScore?'<button data-resume="'+origin+'"'+(repeat==='impact'?' data-impact-start':repeat?' data-chain-start':'')+' class="scoreBack">← 예측 성적으로 돌아가기</button>':'')+'<h2 id="title" tabindex="-1">'+h(x.title.split(' · ')[0])+'</h2><p>'+h(x.statement)+'</p>'+
 '<div class="audit"><div><span>등록 확률</span><strong>'+pct(x)+'%</strong></div><div><span>공개 판정</span><strong>'+result(x)+'</strong></div></div>'+
 scoreNote(x)+
 '<span class="meta">등록 &nbsp;'+fmt(x.issued_at)+'<br>기한 &nbsp;'+fmt(x.expires_at)+'</span>'+
 '<h3>이 확률을 제시한 근거</h3><p>'+h(x.rationale)+'</p><h3>판정 방법</h3><p>'+h(x.method)+'</p>'+
 '<h3>해석할 때 주의할 점</h3><p>'+(x.category==='business'?'분기별 계절성과 공시 정정으로 비교 결과가 달라질 수 있습니다.':'문서 제목의 단어 수와 실제 정책의 방향은 다를 수 있습니다.')+' 등록 확률은 이 질문에 대한 추정치입니다.</p>'+
 followDetail(x,fromScore?origin:'',repeat)+
 refBlock(x,x.evidence,'등록 당시 자료')+
 (x.outcome?x.results.map(ref=>refBlock(x,ref,'판정에 쓴 자료')).join(''):'<h3>결과 미공개</h3><p>이 공개본에는 판정 근거가 없습니다. 결과와 사유를 추정하지 않습니다.</p>')+
 '<p>외부 링크의 자료는 이후 정정됐을 수 있습니다.</p><a href="https://migaryos.com/wie/status/#prediction-'+id+'" target="_blank" rel="noopener noreferrer">WIE 원장 보기 ↗</a>';
 openDialog(detail);
 if(fromScore)$('#title').focus({preventScroll:true});
}
function info(){
 $('#identifier').textContent='ARCHIVE / 01';
 $('#content').innerHTML='<h2 id="title">자료 안내</h2><p>공개 피드의 기업·정책 예측 중 표시 권리를 확인한 기록을 보여줍니다. 새 기록과 정정된 기록은 재검증을 마친 뒤 반영됩니다.</p>'+
 '<div class="stampList"><span><b>관측 시각</b>'+fmt(archive.observed)+'</span><span><b>게시본 생성 시각</b><span data-issued>'+fmt(archive.issued)+'</span></span></div>'+
 '<p>관측 시각은 예측과 판정을 확인한 때입니다. 같은 자료를 다시 게시해도 관측 시각은 그대로입니다.</p>'+
 '<h3>무엇을 대조했나요?</h3><p>기업 공시 '+business+'건과 정책 문서 '+(data.length-business)+'건입니다. 결과가 공개된 질문은 '+resolved+'건이고 나머지 '+(data.length-resolved)+'건은 결과 미공개입니다.</p>'+
 '<h3>숫자를 읽는 법</h3><p>등록 확률은 예측 당시 조건이 충족될 것으로 본 확률입니다. 적중률과는 다릅니다. 여러 질문이 같은 근거를 쓸 수 있어 결과 공개 건수를 독립 채점 표본으로 세지 않습니다.</p>'+
 (archive.source_gaps?'<h3>자료 상태</h3><p>이 판본의 수집 기록에 공백이 있습니다. 시장 차트 예측은 이 목록에 포함하지 않습니다.</p>':'')+
 '<h3>이 화면의 범위</h3><p>입자는 장식입니다. 새 관측이나 정정을 반영하거나 이 화면을 떠나면 관심 기록이 사라집니다.</p><div class="evidence"><h3>공개본 지문</h3><code data-snapshot>SHA-256 '+h(archive.snapshot)+'</code></div>';
 openDialog(detail);
}
function alignTabs(){
 const active=$('.tabs [aria-pressed=true]'),line=$('.tabs i');
 if(!active)return;
 line.style.width=active.offsetWidth+'px';line.style.transform='translateX('+active.offsetLeft+'px)';
}
function filtered(){
 const q=query.value.trim().toLowerCase();
 const a=data.filter(x=>(kind==='all'||kind===x.category||(kind==='saved'&&saved.has(x.id)))&&(!$('#only').checked||x.outcome)&&(!q||[x.id,x.title,x.statement].join(' ').toLowerCase().includes(q)));
 return a.sort((a,b)=>(sort==='high'?b.probability-a.probability:sort==='low'?a.probability-b.probability:0)||iso(b.issued_at).localeCompare(iso(a.issued_at)));
}
function row(x){
 const [title,desc]=x.title.split(' · ');
 return '<div class="row"><button class="pick" data-open="'+x.id+'"><small>'+x.id+'<time>'+date(x.issued_at)+'</time></small><p>'+h(title)+'<span>'+h(desc||x.statement)+'</span></p><b class="pct"><small>등록 확률</small>'+pct(x)+'%</b><span class="result '+(x.outcome?(x.outcome==='occurred'?'':'negative'):'pending')+'">'+result(x)+'</span></button>'+
 '<button class="heart" data-like="'+x.id+'" aria-pressed="'+saved.has(x.id)+'" aria-label="'+x.id+' 관심 기록">'+icon('love')+'</button></div>';
}
function renderList(keep=false){
 loaded=true;
 $$('.tabs button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.kind===kind));alignTabs();
 const items=filtered();$('#amount').textContent=items.length;$('#announce').textContent='기록 '+items.length+'건';
 $('#clear').hidden=!query.value;
 const start=keep?limit:0;limit=keep?limit+8:8;
 const body=items.slice(start,limit).map(row).join('');
 if(start)$('#list').insertAdjacentHTML('beforeend',body);
 else $('#list').innerHTML=body||'<div class="blank">'+(kind==='saved'&&!saved.size?'하트를 눌러 관심 기록을 모아보세요.':'일치하는 기록이 없습니다.')+'<br><button id="reset">전체 기록 보기</button></div>';
 $('#more').hidden=items.length<=limit;
 if(start)$$('.pick')[start]?.focus({preventScroll:true});
 if(!query.value)$$('.row').slice(start,start+8).forEach((el,i)=>animate(el,[{opacity:.25,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:310,delay:i*25}));
}
function initList(){
 $('#list').innerHTML='<div class="skel"></div>'.repeat(4);
 const load=()=>{if(!loaded){renderList();$('#list').classList.add('arrive')}};
 if(!('IntersectionObserver' in window)){load();return}
 const watch=new IntersectionObserver(items=>{if(items.some(x=>x.isIntersecting)){watch.disconnect();requestAnimationFrame(load)}},{rootMargin:'0px',threshold:0.18});
 signal.addEventListener('abort',()=>watch.disconnect(),{once:true});watch.observe($('#controls'));
}
query.oninput=()=>renderList();
$('#search').onsubmit=e=>{
 e.preventDefault();
 if(!query.value.trim()||!filtered().length){
  const s=$('#search');s.classList.remove('shake');void s.offsetWidth;s.classList.add('shake');
  notify(query.value.trim()?'검색어와 필터를 확인해 주세요.':'검색어를 입력해 주세요.',true);query.focus();
 }else $('.pick')?.focus();
};
$('#clear').onclick=()=>{
 const v=query.getBoundingClientRect();
 if(!calm()&&query.value){
  const copy=document.createElement('span');
  copy.textContent=query.value;copy.className='dust';
  copy.style.cssText='font-size:16px;line-height:'+v.height+'px;top:'+v.top+'px;left:'+v.left+'px;max-width:'+v.width+'px;white-space:nowrap;overflow:hidden;background:none';
  document.body.append(copy);
  const disappear=animate(copy,[{opacity:.95,filter:'blur(0px)'},{opacity:0,filter:'blur(4px)',transform:'translateY(-6px)'}],{duration:310});
  if(disappear)disappear.finished.then(()=>copy.remove(),()=>copy.remove());else copy.remove();
 }
 if(!calm())for(let i=0;i<Math.min(100,query.value.length*7);i++){
  const part=document.createElement('i');part.className='dust';part.style.cssText='height:2px;width:2px;background:#30383e;top:'+(v.top+v.height*.3+Math.random()*11)+'px;left:'+(v.left+Math.random()*Math.min(v.width,query.value.length*11))+'px';
  document.body.append(part);
  let fly=animate(part,[{opacity:.95},{opacity:0,transform:'translate('+(12+Math.random()*28)+'px,'+(-Math.random()*31)+'px)'}],{duration:390+Math.random()*230});if(fly)fly.finished.then(()=>part.remove(),()=>part.remove());else part.remove();
 }
 query.value='';if(!document.body.classList.contains('touring'))query.focus({preventScroll:true});renderList();
};
$('#only').onchange=()=>renderList();$('#more').onclick=()=>renderList(true);
function dropdown(open){$('#options').hidden=!open;$('#sort').setAttribute('aria-expanded',open)}
$('#sort').onclick=()=>dropdown($('#options').hidden);
function quick(open){
 $('#quick').classList.toggle('on',open);
 $('#plus').setAttribute('aria-expanded',open);for(const el of $$('#quick button:not(#plus)'))el.tabIndex=open?0:-1;
}
$('#plus').onclick=()=>quick(!$('#quick').classList.contains('on'));
function reset(t='all'){
 query.value='';$('#only').checked=false;kind=t;renderList();
}
function likes(){if(menu.open)menu.close();quick(false);reset('saved');go('#catalog')}
$('#quicklikes').onclick=likes;$('#liked').onclick=likes;
$('#quicksearch').onclick=()=>{quick(false);go('#catalog');query.focus({preventScroll:true})};
$('#menu').onclick=()=>{$('#menu').setAttribute('aria-expanded',true);openDialog(menu)};
for(const d of [menu,detail]){
 listen(d,'close',()=>{$('#menu').setAttribute('aria-expanded',menu.open);schedule()});
 d.onclick=e=>{if(e.target===d&&e.clientX<d.getBoundingClientRect().left)d.close()};
 d.querySelector('.close').onclick=()=>d.close();
}
listen(document,'click',e=>{
 const t=e.target.closest('button,a');
 if(e.target.closest('#transport, #motionGrid'))return;
 if(!e.target.closest('#sorter'))dropdown(false);
 if(!e.target.closest('#quick'))quick(false);
 if(!t)return;
 const d=t.dataset;
 if(t.getAttribute('href')?.startsWith('#')&&t.hash!=='#content'&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
  e.preventDefault();if(menu.open)menu.close();go(t.hash);
  if(!e.detail){window.scrollTo({top:t.hash==='#home'?0:t.hash==='#story'?storyY():catalog.offsetTop,behavior:'instant'});const el=$(t.hash==='#story'?'#read':t.hash==='#home'?'#menu':'#q');if(el){if(t.hash==='#story')feature.inert=false;el.focus({preventScroll:true})}}
 }
 if(d.kind){kind=d.kind;renderList()}
 if(d.open)openRecord(d.open);
 if(d.score!==undefined)showScores();
 if(d.miss && archive.review.scored.get(d.miss)?.side==='opposite')openRecord(d.miss,true);
 if(d.resume && archive.review.scored.get(d.resume)?.side==='opposite')showScores(d.resume,d.impactStart!==undefined?'impact':d.chainStart!==undefined);
 if(d.impact && archive.review.sensitivity?.flips.some(set=>set.ids.some(id=>archive.review.pairs.get(id)?.id===d.impact)))openRecord(d.impact,true,d.impact,'impact');
 if(d.repeat && archive.review.follow.get(d.repeat)?.status==='repeat')openRecord(d.repeat,true,d.repeat,true);
 const linked=d.follow||d.prior;
 if(linked && get(linked) && (d.follow?archive.review.pairs.get(linked)?.afterMiss:archive.review.follow.get(linked)?.id)){
   const fromScore=archive.review.scored.get(d.origin)?.side==='opposite';
   openRecord(linked,fromScore,d.origin,d.impactStart!==undefined?'impact':d.chainStart!==undefined);
   if(!fromScore)$('#title').focus({preventScroll:true});
 }
 if(d.like)like(t);
 if(d.slide!==undefined)example(+d.slide);
 if(d.info!==undefined)info();
 if(t.id==='reset'){reset();query.focus({preventScroll:true})}
 if(d.sort){sort=d.sort;$('#sort span').textContent=t.textContent;dropdown(false);$('#sort').focus({preventScroll:true});renderList()}
});
listen(document,'keydown',e=>{
 if(menu.open||detail.open)return;
 if(e.key==='Escape'){if(!$('#options').hidden)$('#sort').focus();dropdown(false);quick(false);toast.classList.remove('on')}
 if(e.key==='/'&&e.target!==query&&!e.ctrlKey&&!e.metaKey){e.preventDefault();$('#quicksearch').click()}
 if(!feature.inert&&scrollY<catalog.offsetTop-100&&e.target!==query&&!e.altKey&&['ArrowRight','ArrowLeft'].includes(e.key))example(slide+(e.key==='ArrowRight'?1:-1));
});
$('#stack').innerHTML=specials.slice(0,2).map(([id,title])=>'<button class="card" data-open="'+id+'"><span class="micro">'+id+' ↗</span><strong>'+title+'</strong><span class="tail"><i>'+pct(get(id))+'%</i><b>'+result(get(id))+'</b></span></button>').join('');
for(const card of $$('.card')){
 card.onpointermove=e=>{
 if(calm()||narrow)return;let r=card.getBoundingClientRect();
 card.style.setProperty('--x',((e.clientY-r.y)/r.height-.5)*-16+'deg');card.style.setProperty('--y',((e.clientX-r.x)/r.width-.5)*16+'deg');
 };
 card.onpointerleave=()=>{card.style.removeProperty('--x');card.style.removeProperty('--y')};
}
initList();example(0,false);measure();updateMotion();
document.fonts?.ready.then(()=>{if(!signal.aborted)alignTabs()});
if(plate.complete)measure();else listen(plate,'load',measure);
let prevPhase=0;
listen(window,'scroll',()=>{
 const phase=scrollY/storyY()>.74;
 if(!prevPhase&&phase)example(slide);
 prevPhase=phase;
},{passive:true});

// Optional owner-only UI motion review. Normal browsing retains the original controls.
const names=['3D 틸트','숫자 팝인','탭 슬라이딩','컨페티 버스트','구이 플러스 메뉴','아이콘 스왑','성공 체크','아바타 그룹 호버','카드 스택 호버','에러 쉐이크','입력값 디졸브 삭제','스켈레톤 로더 리빌','텍스트 리빌','쉬머 텍스트','오가닉 쉬머','드롭다운 모핑','토스트 열기·닫기','좋아요 버튼','더 알아보기 호버','체크박스 체크'];
const bar=$('#transport'),two=n=>String(n).padStart(2,'0');
let demo=0,session=0,before=null,cleanup=[],timers=[];
function later(delay,fn){let local=session;timers.push(setTimeout(()=>{if(local===session)fn()},delay))}
function wipe(){
 session++;timers.forEach(clearTimeout);timers=[];
 cleanup.splice(0).forEach(f=>f());
 toast.classList.remove('on');quick(false);dropdown(false);
}
function leave(){
 wipe();bar.hidden=true;document.body.classList.remove('touring');
 if(before){
   kind=before.kind;query.value=before.value;$('#only').checked=before.checked;
   example(before.slide,false);renderList();before=null;
 }
}
function guide(){
 if(before)leave();
 $('#identifier').textContent='WIE   /   MOTION';
 const desc=media.matches?'기기의 동작 줄이기가 켜져 있어 전환을 생략합니다.':stopped?'움직임이 일시 정지됐어요. 첫 화면에서 파형 옆 재생 버튼을 눌러 주세요.':'효과를 고르면 해당 장면으로 이동합니다. 아래에서 이름을 누르면 다시 볼 수 있어요.';
 $('#content').innerHTML='<h2 id="title">전환 20종</h2><p>'+desc+'</p><div id="motionGrid">'+names.map((s,i)=>'<button data-show="'+(i+1)+'"'+(calm()?' disabled':'')+'><small>'+two(i+1)+'</small>'+s+'</button>').join('')+'</div>';
 $('#motionGrid').onclick=e=>{let t=e.target.closest('[data-show]');if(t&&!calm()){detail.close();play(+t.dataset.show)}};
 openDialog(detail);
}
function flag(el,c,ms){
 el.classList.add(c);const end=()=>el.classList.remove(c);cleanup.push(end);if(ms)later(ms,end);
}
function play(n){
 if(calm()){guide();return}
 wipe();
 if(!before)before={kind,value:query.value,checked:$('#only').checked,slide};
 demo=n;bar.hidden=false;document.body.classList.add('touring');
 $('#replayEffect b').textContent=two(n)+'  '+names[n-1];
 $('#replayEffect span').textContent='다시 보기';
 $('#nextEffect').textContent=n===20?'처음':'다음';
 const home=[6,13,19].includes(n),inStory=[2,4,14,15,18].includes(n),cards=[1,9].includes(n);
 if(!home&&!inStory){$('#only').checked=false;reset()}
 if(inStory)example(n===2?2:n===14?1:0,false);
 const y=home?0:inStory?storyY():cards?$('#stack').getBoundingClientRect().top+scrollY-(innerHeight-$('#stack').clientHeight)*.49:catalog.offsetTop;
 window.scrollTo({top:y,behavior:'instant'});schedule();
 later(350,()=>{
  const stack=$('#stack'),el=$('.card'),src=$('.sources'),search=$('#search'),heart=$('#keep');
  switch(n){
   case 1:animate(el,[{transform:'rotate(-3deg)'},{transform:'rotateY(-21deg) rotateX(15deg) translateZ(30px)'},{transform:'rotateY(21deg) rotateX(-12deg) translateZ(20px)'},{transform:'rotate(-3deg)'}],{duration:1650,easing:'ease-in-out'});break;
   case 2:case 14:example(slide);break;
   case 3:reset('business');later(600,()=>reset('policy'));later(1300,()=>reset());break;
   case 4:confetti(heart);break;
   case 5:quick(true);later(1650,()=>quick(false));break;
   case 6:flag($('#motion'),'swapDemo',1100);break;
   case 7:notify('전환을 확인했어요.');break;
   case 8:flag(src,'showSources',1800);flag(src.children[0],'showBubble',850);later(930,()=>flag(src.children[1],'showBubble',840));break;
   case 9:flag(stack,'playStack',1640);break;
   case 10:search.classList.remove('shake');void search.offsetWidth;flag(search,'shake',550);notify('검색어를 입력해 주세요.',true);break;
   case 11:query.value=label(data[0]).slice(0,20);renderList();later(760,()=>$('#clear').click());break;
   case 12:$('#list').innerHTML='<div class="skel"></div>'.repeat(4);cleanup.push(()=>renderList());later(1050,()=>renderList());break;
   case 13:$$('h1 i').forEach(el=>{el.style.animation='none';void el.offsetWidth;el.style.animation=''});break;
   case 15:angle=1;schedule();break;
   case 16:dropdown(true);later(1720,()=>dropdown(false));break;
   case 17:notify('예측 기록 '+data.length+'건을 불러왔어요.');later(1750,()=>toast.classList.remove('on'));break;
   case 18:{
    const prev=heart.getAttribute('aria-pressed'),restore=()=>heart.setAttribute('aria-pressed',prev);
    cleanup.push(restore);heart.setAttribute('aria-pressed','false');void heart.offsetWidth;heart.setAttribute('aria-pressed','true');later(1560,restore);break;
   }
   case 19:flag($('.hero .launch'),'press',1170);break;
   case 20:$('#only').checked=true;renderList();later(1450,()=>{$('#only').checked=false;renderList()});break;
  }
 });
}
$('#showMotion').hidden=new URLSearchParams(location.search).get('view')!=='transitions';$('#showMotion').onclick=guide;$('#toIndex').onclick=guide;$('#leaveEffect').onclick=leave;
$('#replayEffect').onclick=()=>play(demo);
$('#nextEffect').onclick=()=>play(demo%20+1);
listen(document,'pointerdown',e=>{if(before&&!e.target.closest('#transport'))leave()},true);
listen(document,'keydown',e=>{if(e.key==='Escape'&&before)leave()});
listen(window,'hashchange',()=>{if(location.hash==='#transitions')guide()});
if(location.hash==='#transitions'||new URLSearchParams(location.search).get('view')==='transitions')guide();
for(const el of $$('.card')){
 function tilt(e){
  if(calm()||e.pointerType!=='touch'||before)return;
  const r=el.getBoundingClientRect();
  el.style.setProperty('--x',((e.clientY-r.y)/r.height-.5)*-30+'deg');
  el.style.setProperty('--y',((e.clientX-r.x)/r.width-.5)*30+'deg');
  el.classList.add('touchTilt');
 }
 el.addEventListener('pointerdown',tilt);el.addEventListener('pointermove',tilt);
 for(const ev of ['pointerup','pointercancel','pointerleave'])el.addEventListener(ev,()=>el.classList.remove('touchTilt'));
}
for(const b of $$('.launch')){b.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&!calm()){b.classList.add('press');setTimeout(()=>b.classList.remove('press'),550)}})}

function openHash(){
 const route=location.hash.match(/^#prediction-(P-[0-9]{6})$/);
 if(route){
   if(get(route[1]))openRecord(route[1]);
   else {if(detail.open)detail.close();$('#content').textContent='';$('#identifier').textContent='';notify('이 판본에서 열 수 없는 기록입니다.',true);}
 }else if(['#story','#catalog'].includes(location.hash)){go(location.hash);}
}
listen(window,'hashchange',openHash);openHash();
return next=>{
 if(next.issued!==archive.issued || next.snapshot!==archive.snapshot)updatePublication(next);
};
}
})();
