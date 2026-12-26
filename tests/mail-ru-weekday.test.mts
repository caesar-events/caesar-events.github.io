// Run: node --experimental-strip-types tests/mail-ru-weekday.test.mts
// (26.12, the spec team's end-to-end pass) the Russian customer mail's subject puts the weekday after "на" in the accusative:
// "на пятницу", "на среду", "на субботу"; the others don't change. The date line in the mail itself keeps the plain form.
import assert from "node:assert/strict";
import { subjectIn, ruOn } from "../supabase/functions/api/mail-lang.ts";
assert.equal(ruOn("пятница, 26 марта 2027 г."), "пятницу, 26 марта 2027 г.");
assert.equal(ruOn("среда, 24 февраля 2027 г."), "среду, 24 февраля 2027 г.");
assert.equal(ruOn("суббота, 2 января 2027 г."), "субботу, 2 января 2027 г.");
assert.equal(ruOn("четверг, 21 января 2027 г."), "четверг, 21 января 2027 г.");
assert.equal(ruOn("воскресенье, 3 января 2027 г."), "воскресенье, 3 января 2027 г.");
assert.equal(subjectIn("K-1", "пятница, 26 марта 2027 г.", "ru"), "Мы получили ваш список оборудования на пятницу, 26 марта 2027 г. · заявка K-1");
assert.equal(subjectIn("K-1", "", "ru"), "Мы получили ваш список оборудования · заявка K-1");
assert.ok(subjectIn("K-1", "Friday, 26 March 2027", "en").includes("for Friday, 26 March 2027"));
console.log("mail ru weekday: 8 checks passed");
