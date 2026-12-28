// UX 28.12: on the team's page a date with its time ("26.12.2026, 04:55") sat in a right-to-left line and the comma jumped
// ("04:55 ,26.12.2026"). The list's date and the spec's "התקבל" date are read left to right inside the Hebrew line.
const fs = require('fs'), path = require('path'), assert = require('assert');
const admin = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
assert.ok(/<small><bdi dir="ltr">\$\{esc\(new Date\(o\.created_at\)\.toLocaleString\('he-IL'/.test(admin), 'the list: the date and time read left to right');
assert.ok(admin.includes('<small>התקבל <bdi dir="ltr">${when(o.created_at)}</bdi></small>'), 'the open spec: "התקבל" then the date and time, left to right');
console.log('ux-rep-dates: 2 checks passed');
