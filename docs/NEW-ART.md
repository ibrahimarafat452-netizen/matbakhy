# Dishes that need their own art

A wrong picture is worse than a missing one (owner rule, via main 2026-12-04). A dish whose real family has no art of
its own goes on this list instead of borrowing a picture class it does not belong to.

## Still waiting (none as of 2026-12-04 22:50)

Nothing. The last seven dishes got their own drawn class (art agent sheet 6, wired in 2026-12-04):

| id | name | class |
| --- | --- | --- |
| eg-024 | ممبار | mombar |
| eg-039 | فراخ محشية | stuffedchicken |
| eg-040 | بط محشي | stuffedduck |
| eg-041 | حمام محشي | stuffedpigeon |
| eg-096 | فلافل محشية | stuffedfalafel |
| gl-022 | بطاطس بالفرن بالزعتر | potatothyme |
| gl-045 | بطاطس بالجبنة الموتزاريلا | potatomozzarella |

The map lives in `ART_CLASS_BY_ID` in `src/ui/mock/images.ts`; `ART_CLASSES` is typed from it, so a new class cannot be
mapped without a folder of 3 variants. A test in `tests/unit/dish-art-classes.test.ts` keeps every library dish off the
neutral plate and off the generic one.

How to re-check: run `stoveCardImage()` over `public/library/index.json`. A placeholder result or a
`dish-type-generic-*` result means a dish has no picture of its own again.
