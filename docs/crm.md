# חיבור ה-CRM של קיסר אירועים למפרטים מהאפליקציה

מסמך למתכנת של קיסר. כל מפרט שלקוח שולח באפליקציה נשמר אצלנו, נשלח במייל לנציג, ונשלח גם ל-CRM ברגע שתיתנו לנו כתובת לקבל אותו.

## מה צריך מכם
1. **כתובת https** שמקבלת בקשת `POST` עם גוף JSON (webhook), או לחלופין גישה ל-API של ה-CRM ליצירת ליד / הזדמנות.
2. **מפתח** (אופציונלי, מומלץ). נשלח בכותרת `Authorization: Bearer <המפתח>`.
3. אם יש שדות חובה אצלכם (מקור ליד, סוכן, סטטוס), איך לקרוא להם.

המפתח והכתובת נשמרים כסודות בשרת בלבד (`CRM_WEBHOOK_URL`, `CRM_WEBHOOK_KEY`), לא באתר ולא בקוד.

## מה נשלח
`POST` אחד לכל מפרט, מיד אחרי שנשמר. זמן המתנה לתשובה: 8 שניות.

```json
{
  "schema": "caesar-spec/1",
  "source": "caesar-events-app",
  "order_no": "K-3F9A21",
  "order_id": "3f9a21c4-....",
  "created_at": "2026-12-11T14:02:11Z",
  "status": "new",
  "customer": { "name": "דנה", "email": "customer@example.com", "phone": "0501234567" },
  "event": {
    "date": "2026-12-24",
    "address": "הרצל 1, חדרה",
    "area": "sharon",
    "area_name": "השרון וקיסריה",
    "guests": 30,
    "over_max": false,
    "type": "ברית / בריתה",
    "style": "יווני",
    "layout": "rows",
    "note": "שולחן אבירים ארוך במרכז",
    "details": { "season": "summer", "time": "evening", "setting": "outdoor", "food": "buffet", "seating": "mixed" }
  },
  "lines": [
    { "id": "tb-oak", "name": "שולחן עץ אלון ענק", "qty": 3, "unit": null, "group": "tables", "color": null, "reason": "30 אורחים ליד שולחנות, 10 לשולחן", "origin": "picked", "optional": false, "rule": "seats.tb-oak" },
    { "id": "plates", "name": "צלחות", "qty": 63, "unit": null, "group": "tableware", "color": null, "reason": "2 לכל סועד ועוד 5% רזרבה", "origin": "auto", "optional": true, "rule": "tableware.plate" }
  ],
  "removed": [{ "id": "umb", "name": "שמשייה", "reason": "הלקוח הוריד" }],
  "assumptions": ["כמות המאווררים לפי הנחה, עוד אין תשובה של קיסר"],
  "visualization": { "id": "..." }
}
```

- `layout`: `rows` (שולחנות רגילים), `long` (שולחן אחד ארוך) או `bar` (אירוע קליל עם שולחנות בר).
- `origin`: `picked` הלקוח בחר, `auto` המערכת הוסיפה לפי כללי הכמויות.
- `group`: `tables`, `seating`, `lounge`, `bar`, `buffet`, `comfort`, `service`, `textile` או `tableware`.
- `optional`: `true` הוא פריט מוצע שהנציג מאשר עם הלקוח (למשל כלי אוכל). `rule` אומר איזה כלל קבע את הכמות.
- `customer.name`: השם שהלקוח כתב בהרשמה. זה שדה לא חובה, ויכול להיות `null`.
- `details`: מה שהלקוח ענה בשיחה, וכל שדה יכול להיות `null`. `season`: `summer` קיץ, `mid` אביב או סתיו, `winter` חורף. `time`: `morning`, `day`, `evening`. `setting`: `outdoor` בחוץ, `indoor` בפנים, `both` גם וגם. `food`: `buffet` מזנון, `served` הגשה לשולחנות, `light` כיבוד קל, `none` בלי אוכל. `seating`: `full` כולם יושבים, `mixed` חלק יושבים וחלק עומדים, `standing` רובם עומדים.
- `over_max`: `true` כשיש יותר מ-100 אורחים. הכמויות אז הן הערכה, ונציג בונה את ההצעה יחד עם הלקוח.
- `removed`: מה שהכללים הציעו והלקוח הוריד. `assumptions`: הערות לנציג במקומות שבהם עוד אין כלל של קיסר.
- `id` של פריט הוא מזהה הקטלוג של האפליקציה. אם תשלחו לנו את מק"טים שלכם, נוסיף שדה `sku`.
- אין מחירים: הנציג כותב את הצעת המחיר.

## מה לענות
- `2xx` אומר שהמפרט התקבל. אם תחזירו `{"id": "..."}` (מספר הליד אצלכם), נשמור אותו ליד המפרט.
- כל תשובה אחרת נרשמת כ"לא הגיע", והמפרט נשאר שמור ואפשר לשלוח אותו שוב מעמוד הניהול.

## בדיקה
לפני שמחברים למערכת האמיתית, אפשר לתת כתובת בדיקה. נשלח אליה מפרט ניסיון ונראה יחד שהוא נקלט.
