# Dishes that need their own art

A wrong picture is worse than a missing one (owner rule, via main 2026-12-04). A dish whose real family has no art of
its own goes on this list instead of borrowing a picture class it does not belong to.

## Still waiting (none as of 2026-12-04 22:50)

The list is empty. Last two entries moved to class art: eg-554 فتة شاورما -> `fatteh`, eg-565 بطاطس بالصلصة في الفرن ->
`potatotomato` (see `ART_CLASS_BY_ID` in `src/ui/mock/images.ts`).

## Dishes with no picture of their own (checked against the index, 2026-12-04)

Seven dish ids resolve to art that is honest but not of that dish. Five show the neutral placeholder on purpose
(non-vegetable stuffings); two borrow the generic plate because `dishType: side` has no class of its own. They are
waiting on their own art, and they are not on the table above because the table is for dishes that would otherwise
borrow a WRONG class:

| id | name | dishType |
| --- | --- | --- |
| eg-024 | ممبار | stuffed |
| eg-039 | فراخ محشية | stuffed |
| eg-040 | بط محشي | stuffed |
| eg-041 | حمام محشي | stuffed |
| eg-096 | فلافل محشية | fried |
| gl-022 | بطاطس بالفرن بالزعتر | side |
| gl-045 | بطاطس بالجبنة الموتزاريلا | side |

How to re-check: run `stoveCardImage()` over `public/library/index.json`; a placeholder result or a `dish-type-generic-*`
result means no picture of that dish.
