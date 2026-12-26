// The back-office page in the test copy (admin-next) asks the test server (api-next) whether each spec reached the rep,
// shows every line's colour as the rep's mail does, and keeps the line breaks of the customer's note (spec team's
// end-to-end run on 72d0ce6, 13.12).
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const m = html.match(/const APP_API=API\.replace\(([^;]*?)\);/);
assert.ok(m, 'APP_API is in admin.html');
const appApi = (api, query) => vm.runInNewContext('API.replace(' + m[1] + ')', { API: api, URLSearchParams, location: { search: query }, TEST_COPY: /admin-next$/.test(api) });
const F = 'https://x.supabase.co/functions/v1';
assert.equal(appApi(F + '/admin', ''), F + '/api', 'the live page asks the live server');
assert.equal(appApi(F + '/admin-next', '?api=api-next'), F + '/api-next', 'the test copy asks the test server');
assert.equal(appApi(F + '/admin-next', ''), F + '/api-next', 'without ?api= the test copy still asks the test server');
assert.equal(appApi(F + '/admin', '?api=api-next'), F + '/api-next', 'the live page can be pointed at the test server, as before');
assert.equal(appApi(F + '/admin', '?api=evil'), F + '/api', 'only api or api-next can be named');
const col = html.match(/COL=\{([^}]*)\}/);
assert.ok(col && /white:'לבן'/.test(col[1]), 'a white cloth reads "לבן" on the card, as in the rep\'s mail');
const deliver = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'api', 'deliver.ts'), 'utf8');
for (const k of (deliver.match(/COLOR_NAMES[^{]*\{([^}]*)\}/) || [, ''])[1].match(/\w+(?=:)/g) || [])
  assert.ok(new RegExp('\\b' + k + ':').test(col[1]), 'the card names every colour the mail names: ' + k);
assert.ok(/\.ord \.nt\{[^}]*white-space:pre-wrap/.test(html), 'the note on the card keeps its line breaks');
console.log('ok admin test copy (delivery server, colours, note lines)');
