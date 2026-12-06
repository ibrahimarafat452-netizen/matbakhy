# Library gaps (open, recorded 2026-12-06)

The 640-fridge sweep with all three chips on (صحي + سريع + اقتصادي) found 18 ingredient sets where the screen comes back
empty. Seventeen of them are not a bug: the only dish the library holds for those ingredients fails at least one chip, so
showing anything would mean breaking a filter. Each needs one new dish that is healthy, quick and under the 30 EGP ceiling
at the same time. Nothing here is being fixed by changing a rule - this is a content list.

| fridge (dish) | meal | ingredients | the dish it holds | chips it fails | dishes needed |
|---|---|---|---|---|---|
| ar-037 حرشة | breakfast | semolina + butter + milk | ar-037 | healthy, quick | 1 |
| eg-042 طاجن عكاوي | lunch | oxtail | eg-042 | healthy, quick, economy | 1 |
| eg-072 كشك مصري | dinner | flour + milk | eg-072 (hm-061/hm-062 are snacks, not healthy) | healthy, quick | 1 |
| eg-074 بليلة | breakfast | wheat + milk | eg-074 | healthy, quick | 1 |
| eg-078 كنافة | snack | kunafa + ghee + nuts | eg-078 | healthy, quick, economy | 1 |
| eg-086 مهلبية قمر الدين | snack | qamar el din + cornstarch | eg-086 | healthy, quick | 1 |
| eg-088 جلاش بالمكسرات | snack | phyllo + nuts + ghee | eg-088 | healthy, quick, economy | 1 |
| eg-089 بقلاوة | snack | phyllo + nuts + butter | eg-089 | healthy, quick, economy | 1 |
| eg-541 حمام مشوي | lunch | pigeon | eg-541 | healthy, quick | 1 |
| eg-546 ريش ضاني مشوية | lunch | lamb ribs | eg-546 | healthy, quick, economy | 1 |
| eg-547 فخذة ضاني بالفرن | lunch | lamb leg | eg-547 | healthy, quick, economy | 1 |
| eg-559 سبيط مقلي | lunch | squid + flour | eg-559 | healthy, quick, economy | 1 |
| eg-573 مخلل خيار | pickles | cucumber | eg-573 | healthy | 1 |
| eg-575 ليمون مخلل | pickles | lemon | eg-575 | healthy, economy | 1 |
| eg-577 فطيرة بالجبنة والزيتون | breakfast | puff pastry + mozzarella + olives | eg-577 | healthy, quick | 1 |
| wd-068 هوت دوج | lunch | bread + sujuk | wd-068 | healthy, quick, economy | 1 |
| wd-078 سوشي كاليفورنيا | lunch | sushi rice + nori + crab sticks | wd-078 | healthy, quick, economy | 1 |

The eighteenth was hm-033 سلطة خضرا بالليمون: it already carries all three chips and has a full recipe, but its index entry
said `kind: "side"` and `serveable()` refuses side dishes, so it could never appear. Main 2026-12-06 (Ibrahim): a lettuce and
cucumber salad is a dish people ask for, so it is `kind: "main"` now and it serves.
