# The three invented readings, played offline with their saved answers (2026-12-28)

## "אה כן אז זה יהיה ככה בגינה אולי שבעים איש נגיד אוכל שכל אחד לוקח"
- the model's saved answer: {"kind":"family","food":"buffet","setting":"outdoor"}, 70 guests; it invented kind=family
- read sent once: yes
- what the model read into their words: מזנון
- the invented kind: dropped from the model's reading
- the other fields kept: food=buffet: yes, setting=outdoor: yes
- what the chat asks next: מתי האירוע, בערך?
- at the summary (first ready answer at each question): {"kind":"other","guests":70,"season":"","time":"morning","setting":"outdoor","food":"buffet","seating":"full"}
- the chat:
    קיסר: היי!
    קיסר: ספרו לי על האירוע שלכם
    > אתם: אה כן אז זה יהיה ככה בגינה אולי שבעים איש נגיד אוכל שכל אחד לוקח
    קיסר: מתי האירוע, בערך?
    > אתם: עוד לא יודעים
    קיסר: אין בעיה, את התאריך תבחרו ברשימה.
    קיסר: מתי ביום?
    > אתם: בוקר
    קיסר: זה מה שהבנתי. משהו לשנות או להוסיף?

## "אירוע חברה על הדשא באביב, בערך 120 עובדים"
- the model's saved answer: {"kind":"company","time":"evening","season":"mid","setting":"outdoor"}, 120 guests; it invented time=evening
- read sent once: yes
- what the model read into their words: (nothing)
- the invented time: dropped from the model's reading
- the other fields kept: kind=company: yes, season=mid: yes, setting=outdoor: yes
- what the chat asks next: מתי ביום?
- at the summary (first ready answer at each question): {"kind":"company","guests":100,"season":"mid","time":"morning","setting":"outdoor","food":"buffet","seating":"full"}
- the chat:
    קיסר: היי!
    קיסר: ספרו לי על האירוע שלכם
    > אתם: אירוע חברה על הדשא באביב, בערך 120 עובדים
    קיסר: אירוע חברה, מעולה.
    קיסר: 120 אורחים: הרשימה כאן עד 100, ונציג ישלים איתכם את השאר.
    קיסר: מתי ביום?
    > אתם: בוקר
    קיסר: איך מגישים את האוכל?
    > אתם: מזנון
    קיסר: זה מה שהבנתי. משהו לשנות או להוסיף?

## "We're doing a bat mitzvah in a hall, with a served dinner"
- the model's saved answer: {"kind":"mitzvah","setting":"indoor","food":"served","seating":"full"}; it invented seating=full
- read sent once: yes
- what the model read into their words: (nothing)
- the invented seating: dropped from the model's reading; the event still has seating=full, from the chat's own rule on their answers, not from the model
- the other fields kept: kind=mitzvah: yes, setting=indoor: yes, food=served: yes
- what the chat asks next: מתי האירוע, בערך?
- at the summary (first ready answer at each question): {"kind":"mitzvah","guests":40,"season":"","time":"evening","setting":"indoor","food":"served","seating":"full"}
- the chat:
    Caesar: Hi!
    Caesar: Tell me about your event
    > You: We're doing a bat mitzvah in a hall, with a served dinner
    Caesar: Congratulations!
    Caesar: When is the event, roughly?
    > You: Don't know yet
    Caesar: No problem, you'll pick the date on your list.
    Caesar: Here's what I understood. Anything to change or add?

3 of 3: the invented fact is dropped.
