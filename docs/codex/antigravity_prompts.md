# Antigravity に頼む 絵の残り

> N5・N4 の教材点検で見つかった単語カード15件は、[新しい制作指示書](./antigravity_n5_n4_word_pictures.md)を使います。以下は以前の制作分です。

`npx tsx scripts/list_missing_pictures.ts` の残りのうち、Codex で作らなかった分（2026-12-14 に Codex を止めた残り）。
ローカルの AI が `docs/codex/まとめて作る.md` の手順で仕上げる（目で確かめる → webp にする → データの絵の名前を書く）。

## Antigravity への頼み方（このまま貼る）

```text
GitHub の tomy1031/nexmax_it_quest の claude/friendly-darwin-6uwkf1 ブランチにある
docs/codex/antigravity_prompts.md の絵を、1件ずつ作ってください。
- 各件の「保存先」に PNG で保存する（大きさは 1024x1024。地球儀の看板だけは書いてある大きさ）。ほかのファイルは変えない。
- 絵柄は public/img/words/ にある絵（hokensho.webp・jishin.webp・gomi.webp・tsunami.webp）と そろえる。それを参照の絵として見せてから作る。
- 「プロンプト」の英語は、共通の絵柄の文を頭に付けて、言いかえずに そのまま使う。
- 読める文字・数字・ロゴを入れない（地球儀の看板だけは「入れる字」を一字も変えずに入れる）。
- できた絵は、新しいブランチ antigravity-pictures にコミットして push する（claude/friendly-darwin-6uwkf1 には push しない）。
- 作れなかった物があれば、最後に一覧で教える。
```

決まり: 「タイ」という国名・ゲームや作品の名前・実在の店名やロゴを書かない／描かない。失敗する役を、名前のある登場人物に似せない。

## words（61 件）

共通の絵柄（全部の件の頭に付ける）:

```text
Style: original warm picture-book illustration, hand-painted gouache and colored-pencil texture, soft rounded simple shapes, characters about 3.5 heads tall with small dot eyes and big expressive mouths and body language, gentle pastel palette with one strong accent color, light cream paper background with visible paper grain. Charming, witty, cozy life-sim mood, like an illustrated travel diary.
Purpose: a vocabulary picture card for Japanese learners (young adult IT students). The MEANING of the word must be understood from the picture alone, at a glance, even at small size.
Make it funny, exaggerated and memorable: ONE clear visual idea, huge props, over-the-top facial expressions, a comic twist. Simple scene, few elements, strong silhouette.
Main character: a young IT intern in a dark navy business suit, white shirt, red tie, short dark-brown hair, warm light skin.
Format: square 1024x1024, the subject fills the frame.
Never: readable text, letters, numbers, kanji, logos, signs with writing, realistic photo rendering, scary or gross imagery, extra fingers, copying characters from any existing game or anime.
```

### yaku

保存先: `antigravity_out/words/yaku.png`

```text
Word meaning to show: role - in practice, you act as another person
Scene: a meeting room turned into a little theater with a small red curtain. A senior coworker plays the client: she holds a paper mask of a smiling face on a stick in front of her own face, with a borrowed brown jacket over her suit and a paper crown. The intern practices a polite bow and offers a business card to the 'client'. A film clapperboard with no writing lies on the table, and a small star marks the acting.
```

### shiraberu

保存先: `antigravity_out/words/shiraberu.png`

```text
Word meaning to show: to look up - to find the answer by reading a book or searching the internet
Scene: the intern dives head-first into a GIANT open book, only his legs and one arm sticking out, the arm holding a huge magnifying glass. Beside the book an open laptop shows only a search bar with a magnifying-glass icon. On the left a big grey question mark floats; a dotted arrow passes through the book and comes out on the right as a brightly glowing light bulb. Pages flutter around.
```

### tanto

保存先: `antigravity_out/words/tanto.png`

```text
Word meaning to show: person in charge - the person whose job a certain task is
Scene: a table with three big task boxes, each with a different icon on the front: a server tower, a smartphone screen, an envelope. On top of each box stands a small flag with the face icon of a different coworker. The intern proudly hugs the server box; the flag on it shows his own face, and he wears a matching armband and points at himself with a thumb. Two coworkers stand behind their own boxes, nodding.
```

### kino

保存先: `antigravity_out/words/kino.png`

```text
Word meaning to show: feature - one thing that an app can do
Scene: a GIANT smartphone built like a pocket multi-tool knife: from its sides fold out many little tools, each one an app function: a camera, a map pin, a shopping cart, a bell, a chat bubble. The intern, with a wrench and a proud face, is just screwing on one more brand-new sparkling tool, a shining star-shaped part. A small coworker claps.
```

### point

保存先: `antigravity_out/words/point.png`

```text
Word meaning to show: points - what you collect every time you shop, and can use later like money
Scene: at a shop register the intern pays for a shopping bag. Out of the bag and the register, little golden star-coins with tiny wings pop up and fly in a line into his smartphone, where a glass jar drawn on the screen fills up with stars almost to the top. The cashier smiles. The intern looks at the jar with greedy sparkling eyes, tongue slightly out.
```

### raigetsu

保存先: `antigravity_out/words/raigetsu.png`

```text
Word meaning to show: next month - the month after this one
Scene: two GIANT calendar pages (empty grids, no numbers) stand side by side like walls. The intern stands on top of the left page, which is dim and half torn off, with a small map pin showing 'now'. He looks through binoculars over to the right page, which glows brightly in the accent color. A big bouncing arrow jumps from the left page to the right page.
```

### chikoku

保存先: `antigravity_out/words/chikoku.png`

```text
Word meaning to show: being late - arriving after the promised time
Scene: a meeting room door. Inside, coworkers already sit at the table and all look up at a big wall clock without numbers, whose hand has just passed a thick red mark. At the door an anonymous cartoon sloth in a suit arrives out of breath, tie flying over the shoulder, a piece of toast in the mouth, sweat drops everywhere, one hand raised in apology. Its bag is still half open with papers falling out.
```

### mamoru

保存先: `antigravity_out/words/mamoru.png`

```text
Word meaning to show: to keep - to do exactly what was decided, such as a time or a rule
Scene: the intern stands like a goalkeeper in front of a GIANT clock without numbers whose hand points exactly at a golden star mark. With arms spread wide and a determined face he blocks three flying temptations that try to pull him away: a game controller with wings, a fluffy pillow with wings and a glowing smartphone with wings. A big golden check mark shines above the clock.
```

### maniau

保存先: `antigravity_out/words/maniau.png`

```text
Word meaning to show: to be in time - to arrive before the time limit
Scene: the intern slides feet-first like a baseball player through the closing doors of a cute train, dust cloud behind him, tie and bag flying. On the platform a big clock without numbers shows the hand just BEFORE a red mark. A station attendant in a cap spreads both arms wide in a big 'safe!' gesture. The passengers inside clap with round relieved mouths.
```

### meisai

保存先: `antigravity_out/words/meisai.png`

```text
Word meaning to show: itemized statement (pay slip) - a paper that lists the money line by line
Scene: a very long paper slip rolls down from the intern's hands to the floor. At the top is one big money bag. Below it, row after row, each line shows only a small icon and a little stack of coins of a different height: a house, a hospital cross, a town hall, a train. The intern follows the rows with a big magnifying glass, one eye huge, mouth in an 'ooh'. No numbers or writing on the slip.
```

### tedori

保存先: `antigravity_out/words/tedori.png`

```text
Word meaning to show: take-home pay - the money you really get after deductions are taken out
Scene: a GIANT bag of coins moves along a conveyor belt from an office building toward the intern. On the way, two friendly hands reach in from above and each take a scoop of coins, one hand from a town hall, one from a hospital. The bag that finally lands in the intern's two open hands is clearly smaller, and it glows in the accent color. He hugs it happily anyway.
```

### kojo

保存先: `antigravity_out/words/kojo.png`

```text
Word meaning to show: deduction - money that is taken out of your pay before you get it
Scene: a GIANT pair of scissors cuts a big slice off a huge round stack of gold coins that stands on a pay envelope. The cut-off slice glows in the accent color and flies away on little wings toward two small buildings in the distance, a town hall and a hospital. The intern holds the rest of the stack and watches the flying slice with a round 'oh!' mouth, one hand reaching after it.
```

### zeikin

保存先: `antigravity_out/words/zeikin.png`

```text
Word meaning to show: tax - money everyone pays to the country and the city
Scene: a GIANT collection box shaped like a friendly town hall with a coin slot in its roof. The intern and other townspeople each drop a coin into the slot. From the bottom of the building, colorful ribbons flow out and turn into things everyone uses: a road with a bus, a school, a park with a slide, a fire engine, a bridge. The intern looks at the park and nods, understanding.
```

### zangyo

保存先: `antigravity_out/words/zangyo.png`

```text
Word meaning to show: overtime work - working after the regular work time has ended
Scene: a dark office at night with a big moon and stars in the window. Every desk is empty with the chairs pushed in, except one, where an anonymous office worker in rolled-up sleeves still types under a single desk lamp, next to a tall tower of empty coffee cups. On the wall a clock without numbers shows its hand far past a marked green zone. A small cleaning robot rolls by and looks up at the worker with concern.
```

### yachin

保存先: `antigravity_out/words/yachin.png`

```text
Word meaning to show: rent - the money you pay every month for the room you live in
Scene: in front of a small apartment room cut open like a dollhouse (a futon, a tiny desk, a rice cooker), the intern hands an envelope with coins peeking out to a smiling elderly landlady who holds a big ring of keys. Above them a calendar page with a circular arrow around it shows that this happens again and again every month. The little room glows warmly; a cat sleeps on the futon.
```

### shiokuri

保存先: `antigravity_out/words/shiokuri.png`

```text
Word meaning to show: sending money to family - you send part of your pay to your family far away
Scene: on the left the intern stands in a Japanese city and opens his wallet; gold coins with little wings and one envelope with a heart seal fly out in a long rainbow arc over the blue sea. On the right they land in the open hands of his smiling family, parents and a little sister, in front of a wooden house on stilts with palm trees. Hearts float along the arc. The intern waves across the sea.
```

### chokin

保存先: `antigravity_out/words/chokin.png`

```text
Word meaning to show: savings - money you do not spend but keep for later
Scene: the intern drops one more coin into a GIANT smiling piggy bank that is already so full its belly bulges, as big as he is. Next to the pig, coin stacks stand in a row like stairs growing higher and higher. Above the pig floats a dream bubble with a new laptop and an airplane. Behind him a tempting shopping bag with sparkles waves at him, but he looks away from it, strong-willed.
```

### soshikyu

保存先: `antigravity_out/words/soshikyu.png`

```text
Word meaning to show: gross pay - all of your pay, before anything is taken out
Scene: the intern presents, with both arms spread wide, a GIANT whole round cake made of gold coins on a table: complete and uncut. Dotted lines on the cake already mark where slices will be cut later, and two hands holding cake servers wait at the edges, one from a town hall and one from a hospital, but nothing has been taken yet. A glowing ring runs around the WHOLE cake.
```

### kenshu

保存先: `antigravity_out/words/kenshu.png`

```text
Word meaning to show: training - lessons at the company for new employees
Scene: a small classroom inside an office. A cheerful trainer stands at a whiteboard that shows only simple pictures: a padlock, an envelope and a check mark. At the desks sit new employees in suits, each wearing a green-and-yellow beginner leaf badge, notebooks open. In the front row the intern takes notes with an enormous pencil, sitting very straight, a small light bulb switching on above his head.
```

### jouhou

保存先: `antigravity_out/words/jouhou.png`

```text
Word meaning to show: information / data - news, facts and data
Scene: an open laptop from which a glowing cloud of many little icons rises like treasure: face cards, a telephone, a house with a map pin, a bar chart, a letter, a key. The intern gathers them carefully in both arms and puts them into a sturdy treasure chest. Every icon shines like a jewel. He looks careful and serious, like a museum guard carrying something precious.
```

### ayashii

保存先: `antigravity_out/words/ayashii.png`

```text
Word meaning to show: suspicious - you cannot tell whether it is real, and something feels wrong
Scene: an email envelope with arms and legs sneaks out of a laptop screen on tiptoe. It wears dark sunglasses, a fake moustache and a trench coat with the collar up, and it dangles a shiny gift box from a fishing rod as bait. The intern leans back in his chair with one eyebrow raised very high, eyes narrowed, holding a magnifying glass, a sweat drop on his cheek. A small warning triangle floats above the envelope.
```

### tenpu

保存先: `antigravity_out/words/tenpu.png`

```text
Word meaning to show: attachment - a file that is sent together with an email
Scene: an email envelope with little wings flies out of the intern's laptop. A GIANT silver paperclip clamps a big document (showing only a bar-chart picture) to the envelope; the document is bigger than the envelope and dangles below it like luggage, so the envelope flaps its wings hard, sweating. The intern waves it off like launching a paper airplane.
```

### ninsho

保存先: `antigravity_out/words/ninsho.png`

```text
Word meaning to show: authentication - checking that it is really you
Scene: a big vault-like door with a friendly robot guard and two round lock lamps. The intern shows his face inside a square scan frame, and the first lamp turns green with a check mark; he also holds up a smartphone with a glowing key icon, and the second lamp turns green. The door opens for him. Behind him an anonymous cartoon raccoon holding a paper mask of a face on a stick is gently stopped by the robot's flat hand and a cross mark.
```

### mochidasu

保存先: `antigravity_out/words/mochidasu.png`

```text
Word meaning to show: to take out - to carry something from inside to the outside
Scene: an office doorway with a thick dotted line on the floor at the threshold. An anonymous cartoon fox in a suit tiptoes OUT across the line, arms piled high with a laptop, a stack of folders and a small memory stick on a strap. A big arrow points from the inside of the office to the outside. The items have little worried faces and look back at the office. A small ceiling lamp blinks softly.
```

### shikyu

保存先: `antigravity_out/words/shikyu.png`

```text
Word meaning to show: urgent - it must be done very quickly, right now
Scene: an envelope with rocket boosters, flames shooting from its back and a spinning red siren light on top zooms through the office at top speed and screeches to a stop in front of the intern's face. His hair and tie are blown straight back, his coffee spills, papers fly. Red exclamation marks and speed lines everywhere; a clock with wings tries to keep up. He drops his other work, eyes wide.
```

### kintai

保存先: `antigravity_out/words/kintai.png`

```text
Word meaning to show: attendance record - the record of when you came to work, when you left and your days off
Scene: a GIANT wall chart with a row for each day and no writing. In each row a sun stamp on the left (arrived) and a moon stamp on the right (left) are joined by a colored bar; one row has a beach-umbrella stamp instead (a day off). The intern stands on a stool and presses the moon stamp onto today's row with a big rubber stamp, cheeks puffed. A small clock with a blank face ticks beside the chart.
```

### shukkin

保存先: `antigravity_out/words/shukkin.png`

```text
Word meaning to show: arriving at work - coming to the office to start work
Scene: a bright morning with a smiling rising sun. The intern strides INTO the glass entrance of an office building with a briefcase and a fresh energetic face, tapping his ID card on a reader that lights up with a small sunrise icon. A big arrow on the floor points into the building. Inside, two coworkers wave good morning. Birds sing on the entrance roof.
```

### taikin

保存先: `antigravity_out/words/taikin.png`

```text
Word meaning to show: leaving work - going out of the office when work is finished
Scene: an orange sunset sky with the first star. The intern walks OUT of the glass entrance of an office building, loosening his tie with one hand and waving back with the other, tapping his ID card on a reader that lights up with a small moon icon. A big arrow on the floor points out of the building. Behind him his desk lamp is switched off and a coworker waves goodbye. He looks light and relaxed.
```

### dakoku

保存先: `antigravity_out/words/dakoku.png`

```text
Word meaning to show: clocking in / out - recording the time when you arrive or leave
Scene: close-up of a chunky time-recorder machine on a wall, with a round clock face without numbers on top. The intern pushes a card into its slot with one finger; the machine stamps the card with a loud thump, shown by a star burst, and the card pops back out with a small clock-shaped stamp mark printed on it. The machine has a satisfied little face. The intern nods.
```

### kyukei

保存先: `antigravity_out/words/kyukei.png`

```text
Word meaning to show: break - a time to rest between work
Scene: an office break corner. The intern leans far back on a soft sofa, eyes closed, with a blissful smile, holding a steaming cup of green tea in one hand and a rice ball in the other. A big 'pause' symbol with two bars floats above his head. In the background his laptop on the desk is resting too, with closed sleepy eyes on its screen and a small pillow under it. A wall clock shows a short shaded slice.
```

### shorui

保存先: `antigravity_out/words/shorui.png`

```text
Word meaning to show: documents / papers - papers used for work
Scene: a wobbly tower of papers, folders and binders stands on a desk, taller than the intern. He carries one more tall stack in both arms, chin pressed on top to hold it, peeking around the side with worried eyes. A few sheets flutter away; they show only lines, a small chart and a round red stamp mark, no writing. Paper clips and a stapler lie scattered around.
```

### rokku

保存先: `antigravity_out/words/rokku.png`

```text
Word meaning to show: lock - closing something with a key so that other people cannot use it
Scene: a laptop on a desk with a GIANT golden padlock clamped across its screen and a chain around it. The intern walks away toward a coffee machine, spinning the key on his finger and whistling. Behind his back an anonymous nosy cartoon cat sneaks up and tries to peek at the screen, but bonks its nose on the big padlock, stars spinning around its head.
```

### kaban

保存先: `antigravity_out/words/kaban.png`

```text
Word meaning to show: bag - a container to put your things in and carry them
Scene: a GIANT business bag, as big as the intern, stands wide open on the floor. He packs it for work, dropping things in one after another along a dotted arc: a laptop, a folding umbrella, a lunch box, a water bottle, a notebook. One strap is already over his shoulder. A small bag-shaped sparkle outline makes the bag clearly the subject.
```

### sakuramochi

保存先: `antigravity_out/words/sakuramochi.png`

```text
Word meaning to show: sakura mochi - a pink rice cake wrapped in a cherry leaf, a spring sweet
Scene: a GIANT round pink rice cake with a soft pebbly rice-grain surface, wrapped around its middle with one dark green cherry leaf, sits on a small plate, nearly as big as the intern's head. Cherry blossom petals drift down from a branch above. The intern holds the plate with both hands and leans in for the first bite, cheeks pink, eyes closed in bliss. A cup of green tea steams beside it.
```

### irai

保存先: `antigravity_out/words/irai.png`

```text
Word meaning to show: request - someone asks you to do a task
Scene: a senior coworker holds out a big task card with both hands to the intern; the card shows only pictures: a small screen with one button and a wrench. The senior tilts the head with a friendly 'please' smile, and a small speech bubble shows two hands pressed together. The intern takes the card with both hands, standing straight with shining, eager eyes, and a small star pops between them.
```

### shimekiri

保存先: `antigravity_out/words/shimekiri.png`

```text
Word meaning to show: deadline - the day and time by which the work must be finished
Scene: a submission window in a wall with a metal shutter coming down, already almost closed. On top of the wall an alarm clock without numbers rings wildly, shaking. The intern dives forward flat on his stomach and slides his finished work, a sheet with a big check mark, through the last narrow gap under the shutter, just in time. A hand on the other side catches it. Sweat drops fly.
```

### botan

保存先: `antigravity_out/words/botan.png`

```text
Word meaning to show: button - a place on the screen that you press
Scene: a GIANT smartphone screen showing a simple app page made of plain boxes, no writing, with one big rounded button in the accent color in the middle, with only a small arrow icon on it. The intern holds a huge white mouse-pointer arrow like a spear and pokes the on-screen button with it; the button squishes in and sends out ripple rings and sparkles. He grins.
```

### fukuso

保存先: `antigravity_out/words/fukuso.png`

```text
Word meaning to show: clothes / dress code - what you wear to the office
Scene: the intern stands in front of a tall mirror like a paper dress-up doll. Around him float outfit pieces: a navy jacket, a white shirt, a tie, neat trousers and leather shoes on one side; a hoodie, shorts and sandals on the other side. He holds the jacket and the hoodie up to his chest in turn, thinking hard, one eyebrow up. In the mirror behind his reflection, a small office building appears, hinting which outfit fits.
```

### jacket

保存先: `antigravity_out/words/jacket.png`

```text
Word meaning to show: jacket - a neat piece of clothing you wear over your shirt
Scene: the intern in a white shirt and red tie swings a navy jacket around his shoulders like a superhero cape and slides one arm into the sleeve, a dramatic swoosh line following the jacket. The jacket glows with a sparkle outline so it is clearly the subject; an empty hanger still swings on a coat stand. Through a glass door behind him a client in a brown suit is arriving.
```

### shosho

保存先: `antigravity_out/words/shosho.png`

```text
Word meaning to show: a little (polite) - as in 'one moment, please'
Scene: the intern holds a desk-phone handset to his ear and, with a polite small bow and an apologetic smile, shows a tiny gap between his thumb and first finger. Inside that tiny gap floats a very small sand timer. On the other side of the picture the caller, a customer on a phone, waits calmly with a small patient smile. A short curved arrow shows he will be right back.
```

### horyu

保存先: `antigravity_out/words/horyu.png`

```text
Word meaning to show: hold - keeping the call connected while the other person waits a little
Scene: a desk phone in the center with one big button glowing in the accent color, showing a pause symbol, pressed down by the intern's finger; the handset rests on the desk. On the left the intern turns away from the phone to whisper to a senior coworker. On the right, connected by the long phone cord, the caller hears only cheerful music notes floating out of the handset and taps a foot to the rhythm.
```

### toritsugi

保存先: `antigravity_out/words/toritsugi.png`

```text
Word meaning to show: passing a call on - you answer the phone and connect it to the right person
Scene: a relay race in the office: on the left, a caller's voice arrives through a phone line as a small speech bubble with a face icon. In the middle the intern, in a runner's pose, has taken the call and stretches his arm far to pass the handset like a relay baton, its curly cord stretching long. On the right a senior coworker reaches back with an open hand to receive it. Motion lines and a small arrow go from left to right.
```

### hazusu

保存先: `antigravity_out/words/hazusu.png`

```text
Word meaning to show: to step away - to be away from your desk for a short time
Scene: an office desk with an empty chair that is still slowly spinning, a jacket hanging on its back and a cup of coffee still steaming on the desk. A dotted outline shows where the person was sitting a moment ago. Small footprints lead from the chair across the floor and out through a door. Next to the desk the intern, holding a phone handset, gestures at the empty chair with an open hand and an apologetic smile.
```

### yukyu

保存先: `antigravity_out/words/yukyu.png`

```text
Word meaning to show: paid leave - a day off on which you still get paid
Scene: the intern lies in a beach chair under a parasol, sunglasses on, tie loosened, a fruit drink in his hand and bare feet in the sand, completely relaxed. Far behind him across the water stands his small office building, and from it a line of gold coins with little wings still flies over and drops into a piggy bank next to his chair. The piggy bank wears sunglasses too.
```

### shinsei

保存先: `antigravity_out/words/shinsei.png`

```text
Word meaning to show: application - you write what you want to do and hand it in to ask for permission
Scene: the intern stands in front of his manager's desk and, with a deep polite bow and both arms stretched out, presents a form sheet. The sheet shows only pictures: a calendar square, a beach-umbrella icon and an empty box waiting for a stamp. A big upward arrow goes from the intern to the manager. The manager reaches out to take it, glasses pushed up, looking interested.
```

### shonin

保存先: `antigravity_out/words/shonin.png`

```text
Word meaning to show: approval - the boss decides: yes, this is okay
Scene: a manager at a desk brings down a GIANT round rubber stamp with both hands and a big thump onto a form sheet, leaving a bright red circle with a check symbol inside, no characters. Shock rings and a star burst come from the stamp. In front of the desk the intern jumps into the air with both fists up, overjoyed. The manager smiles warmly.
```

### hikitsugi

保存先: `antigravity_out/words/hikitsugi.png`

```text
Word meaning to show: handover - passing your work on to a coworker before you are away
Scene: the intern hands a relay baton and, with the other arm, a neat box of work to a coworker: the box holds folders, a key and a memo sheet with a little checklist of icons and check marks. The coworker takes both with a confident nod. Behind the intern a small suitcase and a sun hat stand ready, and a dotted arrow shows that the work keeps running forward with the coworker.
```

### shiyo

保存先: `antigravity_out/words/shiyo.png`

```text
Word meaning to show: personal business - a private matter of your own, not company work
Scene: the intern holds a thought bubble above his head that is covered by a small closed curtain with a heart-shaped padlock on it. Under the bottom edge of the curtain a few private things peek out: a shopping bag, a house key and a cat's tail. In front of him his manager kindly looks away with one hand over the eyes and makes an 'okay' sign with the other hand. The intern smiles, relaxed.
```

### kaisoku

保存先: `antigravity_out/words/kaisoku.png`

```text
Word meaning to show: rapid train - a fast train that skips some stations
Scene: a sleek cute train races along a straight track with strong speed lines. It zooms straight PAST two tiny stations where a waiting passenger and a cat have their hair and fur blown sideways, hats flying. Ahead stands one big station with a star on its roof, where the train will stop. Above, a simple line diagram shows dots: small hollow dots being jumped over by a bouncing arrow, and one big filled dot. The intern grins at the front window.
```

### teishaeki

保存先: `antigravity_out/words/teishaeki.png`

```text
Word meaning to show: stations where a train stops
Scene: a train line drawn as a long string of round beads across the picture. At three of the beads, which are big, filled and glowing in the accent color, a cute train is shown stopping with its doors open and people getting on and off. The small pale beads in between have no train and no people. The intern, as a conductor with white gloves, points at the glowing beads one after another with a pointer stick.
```

### jinja

保存先: `antigravity_out/words/jinja.png`

```text
Word meaning to show: Shinto shrine - a place for the Japanese gods, with a torii gate at its entrance
Scene: a peaceful shrine among tall green trees: in front a vermilion torii gate, then a stone path with two stone guardian lion-dogs, leading to a wooden shrine hall with a thick straw rope, a big bell and a wooden offering box. Stone lanterns stand along the path. The small intern stands just before the gate and bows lightly. Sparrows hop on the path; sunbeams fall through the trees.
```

### torii

保存先: `antigravity_out/words/torii.png`

```text
Word meaning to show: torii - the gate at the entrance of a shrine
Scene: one GIANT bright vermilion gate fills the whole picture: two thick round pillars and two long crossbeams on top, the upper beam curving up gently at both ends. The tiny intern walks through underneath, looking straight up with his mouth open, about to bow. A stone fox statue with a red bib sits beside one pillar, and three sparrows perch on the top beam. Behind the gate a path leads into green trees.
```

### temizu

保存先: `antigravity_out/words/temizu.png`

```text
Word meaning to show: purification water - at a shrine you wash your hands and rinse your mouth before praying
Scene: a stone water basin under a small wooden roof, with clear water pouring from a bamboo spout and long-handled wooden ladles resting across it. The intern holds a ladle in his right hand and carefully pours water over his left hand, with a very serious face, the tip of his tongue out. Water drops sparkle, and little shine marks show the clean hands. A small frog on the basin edge copies him with a tiny leaf.
```

### omairi

保存先: `antigravity_out/words/omairi.png`

```text
Word meaning to show: visiting a shrine or temple to pray
Scene: the intern stands in front of a wooden shrine hall, eyes closed, head bowed, palms pressed together in front of his chest. Above him a thick rope with a big round bell still swings and gives off ring lines, and one coin flies in an arc into the slatted wooden offering box in front of him. A sparrow next to him bows its head in the same way. Calm and warm.
```

### negai

保存先: `antigravity_out/words/negai.png`

```text
Word meaning to show: wish - something you hope will come true
Scene: the intern presses his palms together with his eyes shut tight in hope. From his head a big glowing dream bubble rises, holding his wishes as pictures: himself as a confident engineer at a shining laptop with a star, and his smiling family. A shooting star crosses the evening sky. Beside him hangs a rack of small wooden wish plaques with simple drawings only (a heart, a star, a house), no writing.
```

### shashin

保存先: `antigravity_out/words/shashin.png`

```text
Word meaning to show: photo - a picture taken with a camera or a smartphone
Scene: the intern holds up a smartphone with both hands, one eye closed, tongue out, and the phone gives a big star-shaped flash. In front of him two friends pose stiffly with peace signs in front of a red gate. From the top of the phone a printed photo with a white border pops out, showing the very same scene in miniature: the two friends and the gate. A picture inside the picture.
```

### omiyage

保存先: `antigravity_out/words/omiyage.png`

```text
Word meaning to show: souvenir - a gift, often sweets, that you buy on a trip and give to people such as coworkers
Scene: back at the office, the intern, with a small suitcase still at his feet, opens a big gift box with a ribbon and holds it out with both hands. Inside are neat rows of individually wrapped round sweets; the wrapping paper has a tiny red gate pattern, no writing. Coworkers crowd around with sparkling eyes, each reaching in to take one, and one is already chewing happily with a hand on the cheek.
```

### aimai

保存先: `antigravity_out/words/aimai.png`

```text
Word meaning to show: vague / unclear - not said clearly
Scene: a client in a brown suit shrugs with a wobbly so-so hand gesture. His speech bubble is a grey foggy cloud, and inside it a shape wobbles between a circle and a square with a blurry outline, impossible to tell which. The intern leans in and squints hard through the fog, pencil hovering over an empty notebook, three small question marks above his head.
```

### gutaiteki

保存先: `antigravity_out/words/gutaiteki.png`

```text
Word meaning to show: concrete / specific - said clearly, with numbers and names
Scene: a client in a brown suit speaks with a crisp, sharp-edged speech bubble, one finger raised. Inside it, clear objects in clean outlines: an exactly stacked pile of coins next to a ruler, a calendar square with a red pin, and a name badge with a face icon. Bits of grey fog are blown away at the edges of the picture. The intern writes fast in his notebook with a delighted face, and a big sparkle shines on the sharp bubble.
```

### sodanchu

保存先: `antigravity_out/words/sodanchu.png`

```text
Word meaning to show: still under discussion - people are still talking about it and it is not decided yet
Scene: two coworkers sit at a small table leaning toward each other, both still talking, their two speech bubbles overlapping. Between them floats a photo-frame icon inside a spinning loading circle made of chasing dots, next to an empty check box. A sand timer on the table is still running. At the door the intern waits patiently with a matching empty photo frame under his arm, peeking in.
```

### gijiroku

保存先: `antigravity_out/words/gijiroku.png`

```text
Word meaning to show: meeting minutes - a written record of what was said and decided in a meeting
Scene: a meeting table where four coworkers talk, their speech bubbles (holding only icons: a light bulb, a clock, a check mark, a gear) flying up into the air. The intern runs around with a butterfly net, catches the bubbles one by one and pins them neatly in order onto a GIANT sheet of paper, like a tidy collection. His other hand types on a laptop. He looks busy and proud.
```

## foods（22 件）

共通の絵柄（全部の件の頭に付ける）:

```text
Style: original warm picture-book illustration, hand-painted gouache and colored-pencil texture, soft rounded simple shapes, gentle pastel palette with one strong appetizing accent color, light cream paper background with visible paper grain. Charming, cozy life-sim mood, like an illustrated travel diary of Japanese food.
Purpose: a menu picture for a Japanese set-meal restaurant, shown to young adult IT students from Cambodia who have never seen this dish. They must understand WHAT the food is made of at a glance, even at small size.
Composition: the dish seen from a three-quarter top view on a dark wooden tray, the main food large in the center and slightly exaggerated in size so its key feature is unmistakable. For a set meal, add a small bowl of white rice, a small bowl of miso soup and a tiny dish of pickles around it. Chopsticks on a chopstick rest. Soft steam where the food is hot. Delicious and friendly, never gross.
Format: square 1024x1024, the tray fills the frame.
Never: readable text, letters, numbers, kanji, logos, labels, people, hands, realistic photo rendering, scary or gross imagery.
```

### omurice

保存先: `antigravity_out/foods/omurice.png`

```text
Dish: omurice - ketchup-flavored fried rice wrapped in a thin omelette
Scene: on a white oval plate, one big football-shaped mound wrapped in a smooth bright-yellow thin omelette, with a zigzag of red ketchup across the top. One end is cut open so the orange-red ketchup rice with small pieces of chicken and green peas spills out. A sprig of parsley on the side and a spoon instead of chopsticks. No rice bowl or miso soup; just a small cup of clear soup.
```

### ramen

保存先: `antigravity_out/foods/ramen.png`

```text
Dish: ramen - wheat noodles in hot soup with toppings
Scene: a big deep bowl of hot brown soy-sauce soup full of thin wavy yellow noodles, topped with two round slices of roast pork, half a soft-boiled egg with an orange yolk, strips of brown bamboo shoot, chopped green onion, one square sheet of dark seaweed standing at the rim and a pink-swirl fish cake. A bundle of noodles is lifted high by floating chopsticks. A ceramic soup spoon rests in the bowl. Lots of steam. No rice bowl or miso soup.
```

### katsudon

保存先: `antigravity_out/foods/katsudon.png`

```text
Dish: katsudon - a breaded pork cutlet cooked with egg, on a bowl of rice
Scene: a deep rice bowl with its lid resting beside it. On the white rice lies a golden breaded pork cutlet cut into strips, covered and held together by soft, half-set yellow-and-white egg with slices of onion, soaked in a sweet brown sauce, with a few green leaves on top. One strip is lifted by floating chopsticks to show the pale pork inside and the rice underneath. Steam. A small miso soup and a tiny dish of pickles beside it.
```

### zarusoba

保存先: `antigravity_out/foods/zarusoba.png`

```text
Dish: zaru soba - cold buckwheat noodles that you dip into a sauce
Scene: a pile of thin grey-brown buckwheat noodles on a square bamboo mat in a flat tray, with shredded black seaweed sprinkled on top. Next to it a small cup of dark dipping sauce and a tiny dish with sliced green onion and a dab of green wasabi. Floating chopsticks lift a bundle of noodles and dip the ends into the sauce cup. Small water drops and a cool blue shine show it is cold; no steam. No rice bowl or miso soup.
```

### napolitan

保存先: `antigravity_out/foods/napolitan.png`

```text
Dish: Napolitan - Japanese-style spaghetti fried with ketchup
Scene: on a white oval plate, a twisted mound of thick spaghetti coated in glossy orange-red ketchup sauce, mixed with slices of pink sausage, green pepper strips, onion and mushroom slices. A fork stands in the middle with noodles twirled around it. A small shaker of cheese powder with no label stands beside the plate. Light steam. A fork instead of chopsticks; no rice bowl or miso soup, just a small salad.
```

### cream-soda

保存先: `antigravity_out/foods/cream-soda.png`

```text
Dish: cream soda - green melon soda with a scoop of vanilla ice cream on top
Scene: one tall glass standing alone in the center of the tray, filled with bright emerald-green fizzy soda with ice cubes and many rising bubbles. On top floats one round scoop of white vanilla ice cream with a shiny red cherry. A striped straw and a long spoon stick out of the glass. Cold water drops run down the glass. Nothing else on the tray: no rice, no soup, no chopsticks.
```

### saba-miso

保存先: `antigravity_out/foods/saba-miso.png`

```text
Dish: saba no misoni set meal - mackerel simmered in sweet miso sauce
Scene: in a shallow dish, one thick piece of mackerel with silver-blue skin scored with a cross cut, covered in thick glossy brown miso sauce that pools around it, topped with thin yellow slivers of ginger and a piece of simmered green onion. One corner is flaked off to show the pale fish meat inside. Steam. Around it: a small bowl of white rice, a small bowl of miso soup and a tiny dish of pickles.
```

### tsukimi-udon

保存先: `antigravity_out/foods/tsukimi-udon.png`

```text
Dish: tsukimi udon - thick wheat noodles in hot soup with a raw egg that looks like the full moon
Scene: a big deep bowl of clear golden soup with very thick white noodles. In the center floats one raw egg: a perfectly round bright-yellow yolk like a full moon, with the egg white around it just turning cloudy white in the hot soup. Sliced green onion and one pink-swirl fish cake at the side. A thin wisp of steam drifts across the yolk like a cloud passing the moon. No rice bowl or miso soup.
```

### tororo-soba

保存先: `antigravity_out/foods/tororo-soba.png`

```text
Dish: tororo soba - cold buckwheat noodles topped with sticky grated yam
Scene: a bowl of thin grey-brown buckwheat noodles in a little dark sauce, with a big fluffy snow-white pile of grated yam poured over the top, plus shredded black seaweed, chopped green onion and a dab of green wasabi. Floating chopsticks lift some noodles, and thick white sticky threads of yam stretch long between the bowl and the chopsticks. Cool water drops, no steam. Funny but appetizing. No rice bowl or miso soup.
```

### ochazuke

保存先: `antigravity_out/foods/ochazuke.png`

```text
Dish: ochazuke - a bowl of rice with hot green tea poured over it
Scene: a bowl of white rice topped with pink flakes of grilled salmon, shredded black seaweed, tiny round rice crackers, a green leaf and a dab of wasabi. Above the bowl a small teapot tilts by itself and pours a thin stream of pale green tea over the rice, so the bowl is half filled with clear green tea. Steam rises. Beside it only a tiny dish of pickles; no miso soup.
```

### oyakodon

保存先: `antigravity_out/foods/oyakodon.png`

```text
Dish: oyakodon - chicken and egg cooked together, on a bowl of rice (the 'parent and child' bowl)
Scene: a deep bowl of white rice covered with bite-size pieces of chicken held together by soft, half-set yellow egg with slices of onion in a sweet brown sauce, with a few green leaves on top. One spoonful is lifted to show the chicken, the egg and the rice underneath. Steam. Behind the bowl a tiny cute hen and her chick peek over the edge of the tray. A small miso soup and a tiny dish of pickles beside it.
```

### edamame

保存先: `antigravity_out/foods/edamame.png`

```text
Dish: edamame - green soybeans boiled in their pods with salt
Scene: a heap of bright green, slightly fuzzy bean pods in a small woven bamboo basket, sprinkled with white salt crystals that sparkle. In front, one pod is squeezed open and three round shiny green beans pop out of it in a little arc. A small empty dish beside the basket holds a few empty pods. Nothing else on the tray: no rice, no soup, no chopsticks.
```

### izakaya-karaage

保存先: `antigravity_out/foods/izakaya-karaage.png`

```text
Dish: karaage - a plate of Japanese fried chicken to share
Scene: one large round sharing plate piled high with many golden-brown crispy pieces of boneless fried chicken, stacked like a small mountain on a green lettuce leaf, with a lemon wedge and a small dab of white mayonnaise at the side. One piece at the front is cut open to show juicy white chicken meat. Two small empty sharing plates are stacked beside it. Steam and sparkle marks of crispiness. No rice bowl or miso soup.
```

### yakitori

保存先: `antigravity_out/foods/yakitori.png`

```text
Dish: yakitori - grilled chicken on skewers
Scene: a long rectangular plate with five bamboo skewers side by side: three with bite-size chicken pieces and short pieces of green onion in turn, glazed with shiny dark-brown sweet sauce and marked with grill lines; two with only chicken, lightly salted and golden. A small mound of red chili powder in the corner of the plate. Thin wisps of grill smoke rise. No rice bowl, no miso soup, no chopsticks.
```

### onigiri

保存先: `antigravity_out/foods/onigiri.png`

```text
Dish: onigiri - a triangle rice ball wrapped in seaweed
Scene: two big triangle rice balls on a small plate. One is whole, wrapped in a sheet of crisp dark-green seaweed with the white rice showing at the top corner. The other is cut in half to show the white rice grains and a filling of orange-pink salmon flakes in the center. A thin clear wrapper with no label lies peeled off beside them. A small cup of green tea. No rice bowl or miso soup.
```

### nishin-soba

保存先: `antigravity_out/foods/nishin-soba.png`

```text
Dish: nishin soba - hot buckwheat noodles topped with a sweet simmered herring
Scene: a deep bowl of hot dark-brown soup with thin grey-brown buckwheat noodles. Lying right across the top is one whole long fillet of fish, glossy dark brown from sweet soy simmering, so big that its tail end sticks out over the rim of the bowl. Chopped green onion beside the fish. Noodles peek out from under the fish. Lots of steam. No rice bowl or miso soup.
```

### unaju

保存先: `antigravity_out/foods/unaju.png`

```text
Dish: unaju - grilled eel with sweet sauce on rice, served in a lacquer box
Scene: a rectangular lacquer box, black outside and red inside, with its lid leaning against it. The box is filled with white rice completely covered by two long fillets of grilled eel, glossy dark brown with sweet sauce and light grill marks. One corner of an eel fillet is lifted to show the soft white meat and the sauce-soaked rice underneath. Steam. Beside the box a small bowl of clear soup and a tiny dish of pickles.
```

### tako-su

保存先: `antigravity_out/foods/tako-su.png`

```text
Dish: tako no sunomono - sliced octopus and cucumber in vinegar
Scene: a small glass bowl with thin round slices of boiled octopus (white inside with a purple-red edge and tiny round suckers), mixed with thin green cucumber slices and a little dark-green seaweed in a clear, shiny vinegar dressing, sprinkled with sesame seeds. On top sits one small curled octopus arm tip so it is clear what it is. Cool water drops, no steam. Nothing else on the tray except chopsticks.
```

### uni-don

保存先: `antigravity_out/foods/uni-don.png`

```text
Dish: uni don - raw sea urchin on a bowl of rice
Scene: a bowl of white rice topped with many soft, bright orange-yellow tongue-shaped pieces of sea urchin arranged like flower petals, with shredded black seaweed, one green leaf and a dab of green wasabi. Beside the bowl lies half of an empty dark-purple spiky sea urchin shell, showing where the orange pieces come from, and a tiny dish of soy sauce. No steam. A small miso soup beside it.
```

### konbini-chicken

保存先: `antigravity_out/foods/konbini-chicken.png`

```text
Dish: convenience-store fried chicken - a hot boneless fried chicken fillet you buy at the register
Scene: one flat palm-sized piece of boneless fried chicken with a bumpy, crunchy golden-brown coating, standing half out of a plain white paper sleeve with no print, the top of the sleeve torn open. One corner has a bite-shaped piece missing, showing juicy white chicken meat inside. Steam and sparkle marks of crispiness. It sits alone in the center of the tray: no rice, no soup, no chopsticks.
```

### tamago-sando

保存先: `antigravity_out/foods/tamago-sando.png`

```text
Dish: tamago sando - an egg salad sandwich on soft white bread
Scene: two triangle halves of a sandwich made of very soft white bread without crusts, standing with the cut side toward the viewer so the thick, fluffy pale-yellow egg salad filling is clearly visible, with small chunks of boiled egg white and yolk in creamy mayonnaise. Behind them lies an opened clear triangle package with no label. It sits alone in the center of the tray: no rice, no soup, no chopsticks.
```

### purin

保存先: `antigravity_out/foods/purin.png`

```text
Dish: purin - a soft custard pudding with caramel sauce
Scene: on a small white plate, one pale-yellow custard pudding in the shape of a low flat-topped cone, with shiny dark-amber caramel sauce on top running down its sides into a small pool. Wobble lines on both sides show it jiggles softly. A small spoon has taken one scoop from the side, showing the smooth inside. Beside the plate an empty clear cup with no label. Nothing else on the tray: no rice, no soup, no chopsticks.
```

## whys（34 件）

共通の絵柄（全部の件の頭に付ける）:

```text
Style: original warm picture-book illustration, hand-painted gouache and colored-pencil texture, soft rounded simple shapes, characters about 3.5 heads tall with small dot eyes and big expressive mouths and body language, gentle pastel palette with one strong accent color, light cream paper background with visible paper grain. Charming, witty, cozy life-sim mood, like an illustrated travel diary.
Purpose: a picture card that explains a Japanese custom AND its reason to young adult IT students from Cambodia who have just started living and working in Japan. What people do and WHY they do it must be understood from the picture alone, at a glance, even at small size.
Make it funny, exaggerated and memorable: ONE clear visual idea, huge props, over-the-top facial expressions, a comic twist. Simple scene, few elements, strong silhouette.
Main character: a young IT intern in a dark navy business suit, white shirt, red tie, short dark-brown hair, warm light skin.
Format: square 1024x1024, the subject fills the frame.
Never: readable text, letters, numbers, kanji, logos, signs with writing, realistic photo rendering, scary or gross imagery, extra fingers, copying characters from any existing game or anime.
```

### nippo-mainichi

保存先: `antigravity_out/whys/nippo-mainichi.png`

```text
Japanese custom and its reason to show: people write a daily report every day so the leader and the team know everyone's work and who is stuck, and can help early
Scene: evening in the office. On the left the intern finishes a report sheet that shows only pictures: two check marks and one small tangled-scribble icon with a little SOS flag. The sheet flies as a paper airplane along a dotted arc to the right, where a team leader reads it, spots the scribble through a magnifying glass, and is already jumping up from the chair with a life ring under one arm to go and help. The intern looks relieved.
```

### teiji-kaeru

保存先: `antigravity_out/whys/teiji-kaeru.png`

```text
Japanese custom and its reason to show: companies have a regular closing time; when it comes, you may go home
Scene: an office with a big wall clock without numbers. Its hand has just reached a thick golden mark on the clock face, and the clock rings like a cheerful bell with small notes. Below it, coworkers happily close their laptops, push in their chairs and walk toward the door with their bags, waving. The intern stands up with his bag, looking at the clock with surprise and a growing smile. A warm sunset in the window.
```

### osakini-aisatsu

保存先: `antigravity_out/whys/osakini-aisatsu.png`

```text
Japanese custom and its reason to show: you say 'osaki ni shitsurei shimasu' because you leave while others are still working: it means sorry to leave first and thank you for today
Scene: evening office. The intern stands at the door with his bag on his shoulder and bows politely toward the room, his speech bubble holding a small bowing-figure icon and a heart. At the desks three coworkers are still working under desk lamps; they look up, smile and wave, their bubbles holding a tea-cup icon and a sparkle, as if saying 'good work today'. A big clock without numbers and a sunset window show it is the end of the day.
```

### denwa-uchi-san

保存先: `antigravity_out/whys/denwa-uchi-san.png`

```text
Japanese custom and its reason to show: to a client, you say the names of your own coworkers without '-san': you lower your own side and raise the client
Scene: a big playground seesaw. On the low end sit the intern, holding a desk-phone handset, and his own grey-haired company president, both smiling and ducking their heads modestly; the president has taken off a small golden honor ribbon and holds it in his lap. Their weight lifts the other end high into the air, where a client in a brown suit sits on a soft purple cushion wearing a golden ribbon, pleasantly surprised. The phone cord runs along the seesaw between them.
```

### denwa-3call

保存先: `antigravity_out/whys/denwa-3call.png`

```text
Japanese custom and its reason to show: you answer the office phone within three rings so the caller does not have to wait
Scene: an office desk phone rings: exactly three big sound-ring arcs with three small bell icons rise from it. The intern dives across his desk, one arm stretched out, and grabs the handset just as the third bell rings, papers and a pen flying. On the other side of the picture, connected by the phone line, the caller, a customer holding a phone, already smiles; a tiny sand timer beside the caller has barely started.
```

### shitsumon-15fun

保存先: `antigravity_out/whys/shitsumon-15fun.png`

```text
Japanese custom and its reason to show: think by yourself first, but if you are still stuck after about a quarter of an hour, ask, so the team's work is not delayed
Scene: the intern sits at a laptop with a tangled scribble cloud over his head. Beside him a kitchen timer shaped like a clock without numbers has exactly one quarter of its face shaded in the accent color, and it rings. At that moment he raises his hand and turns to a senior coworker, who is already rolling over on an office chair with a friendly smile. At the next desk an anonymous cartoon bear who never asked still stares at its screen, covered in cobwebs, with a moon in the window behind it.
```

### shitsumon-error

保存先: `antigravity_out/whys/shitsumon-error.png`

```text
Japanese custom and its reason to show: paste the error message exactly as it is, because it holds all the clues to the cause
Scene: the intern cuts a red error box right out of his monitor with GIANT scissors, whole and unchanged: the box shows only a warning triangle and zigzag lines, and tiny footprints and a fingerprint are hidden on it like detective clues. He carries it along a dotted arrow into a chat bubble. On the right a senior coworker looks at the box through a magnifying glass, follows the footprints, and happily catches one tiny cute beetle with two fingers.
```

### mask

保存先: `antigravity_out/whys/mask.png`

```text
Japanese custom and its reason to show: people wear a mask when they have a cold so that their coughs and sneezes do not pass the cold to others
Scene: inside a crowded train. The intern has a cold: red nose, rosy cheeks, a scarf, and he wears a white mask over his nose and mouth. He sneezes, and a small puff with three tiny cute round cold characters bumps against the inside of the mask and bounces back, staying with him. The passengers standing right next to him, an elderly lady and a student, stay healthy and relaxed, one giving him a grateful nod.
```

### odaijini

保存先: `antigravity_out/whys/odaijini.png`

```text
Japanese custom and its reason to show: 'odaiji ni' is a greeting that means: please take good care of your body
Scene: a clinic counter. A kind receptionist in a pale uniform leans forward and hands a small paper bag of medicine to the intern, who has rosy cheeks and a scarf. Her other hand rests on her chest in a caring gesture, and her speech bubble holds only a heart, a warm blanket and a steaming cup. A soft warm glow wraps around the intern like a blanket, and he smiles, already feeling a little better.
```

### yakkyoku

保存先: `antigravity_out/whys/yakkyoku.png`

```text
Japanese custom and its reason to show: the doctor writes the prescription and a pharmacist prepares the medicine and checks that it is safe with your other medicine
Scene: two small buildings side by side. In the left one, a clinic, a doctor with a stethoscope hands the intern a sheet with pill icons. A dotted path of footsteps leads to the right one, a pharmacy, where a pharmacist in a white coat holds that sheet next to the intern's small medicine notebook and compares the two with a magnifying glass, then offers a bag of medicine. Two big green check marks float above, one over each building: two experts, two checks.
```

### chien-web

保存先: `antigravity_out/whys/chien-web.png`

```text
Japanese custom and its reason to show: the subway delay certificate is not handed out on paper at the station; you open it on the website with your smartphone
Scene: a subway station gate area. Behind the gates a cute train stands still, with a small clock and a 'stopped' hand icon above it. At the station office window the paper tray is empty, with a tiny cobweb on it, and the attendant, smiling, points with an open hand at the intern's smartphone instead. The intern holds up the phone: on its screen, a simple certificate page with only a train icon, a clock icon and a round stamp mark, glowing. He looks relieved.
```

### card-mail

保存先: `antigravity_out/whys/card-mail.png`

```text
Japanese custom and its reason to show: the bank sends your cash card by mail to check that you really live at the address you wrote
Scene: a dotted line runs from a small bank building, across a simple town map, to a big map pin standing on an apartment building. A postal worker has followed the line and hands an envelope, with a card shape showing through it, to the intern at his own front door; the intern signs for it. Above the door the map pin turns green with a check mark. Back at the bank a clerk watching through a telescope gives a thumbs up.
```

### go-kakunin

保存先: `antigravity_out/whys/go-kakunin.png`

```text
Japanese custom and its reason to show: after you fix something, you write 'please check' so the other person notices the fix and looks at it again
Scene: left: the intern has just repaired a task card (a wrench and a fresh check mark on it) and sends it flying with a speech bubble that holds an eye icon and two hands pressed together. Right: a reviewer's notification bell rings, and the reviewer turns around in the chair and looks at the card with interest. In the corner, another repaired card sent by an anonymous cartoon cat without any message lies unnoticed behind the reviewer's back, gathering dust.
```

### mail-kenmei

保存先: `antigravity_out/whys/mail-kenmei.png`

```text
Japanese custom and its reason to show: the subject line alone should tell what the email is about, because clients read many emails every day
Scene: a client sits behind a mountain of envelopes that keeps growing as more fly in. Almost all envelopes are plain grey with nothing on the front. One envelope, sent by the intern, has a clear picture label on its front, a calendar square and a meeting icon, and glows in the accent color. The client's hand goes straight to that one, eyes lighting up. In the background the intern peeks around a laptop, fingers crossed.
```

### mail-kouho3

保存先: `antigravity_out/whys/mail-kouho3.png`

```text
Japanese custom and its reason to show: you offer three candidate dates so that the meeting can be decided with just one reply
Scene: the intern holds out three calendar cards fanned like playing cards (each an empty grid with one square circled, in three different colors) toward a client. The client happily pulls out one card with two fingers. Above them one envelope flies from the intern to the client and one single envelope flies back with a big green check mark: one round trip and it is decided. The two calendar cards not chosen wave goodbye cheerfully.
```

### mail-sama

保存先: `antigravity_out/whys/mail-sama.png`

```text
Japanese custom and its reason to show: in emails to clients you use '-sama' because it is more polite than '-san': raise the client, lower your own side
Scene: the intern, wearing white gloves and holding his breath, places a blank name card for the client on a tall stand with a plush purple cushion, a golden tassel and a tiny crown on top. Next to it, on a much lower plain wooden block, sits a second blank name card with a small face icon of the intern himself. A big envelope waits open behind them, ready to be sent. The contrast in height is extreme and funny.
```

### denwa-fukusho

保存先: `antigravity_out/whys/denwa-fukusho.png`

```text
Japanese custom and its reason to show: you repeat numbers back on the phone because voices are easy to mishear; repeating lets the caller notice a mistake
Scene: a phone call across the picture. The caller's speech bubble holds a row of four colored shapes standing for a number: circle, triangle, star, square. The intern, with the handset at his ear, has written them on a notepad, but one is wrong: the triangle became a diamond. He reads his row back in his own speech bubble; the caller spots the diamond, an alert spark pops, and the caller points at the triangle. The intern corrects it with an eraser, and a green check mark appears.
```

### shitsumon-matomeru

保存先: `antigravity_out/whys/shitsumon-matomeru.png`

```text
Japanese custom and its reason to show: put the greeting and the whole question in one message, because many short messages stop the other person's work again and again
Scene: top half: the intern sends ONE neatly tied parcel-message from his laptop; through its window we see a greeting wave icon, a question mark and a small screenshot packed together. A senior coworker in headphones opens it once and smiles, a calm bubble of concentration still whole around her head. Bottom half: an anonymous cartoon woodpecker taps another worker on the shoulder again and again, a stream of many tiny separate bubbles, and that worker's concentration bubble pops each time.
```

### eew

保存先: `antigravity_out/whys/eew.png`

```text
Japanese custom and its reason to show: the phone alarm rings before the shaking because sensors catch the fast weak wave and send the warning ahead of the slow strong wave
Scene: gentle cross-section picture. Underground on the left, a small glowing starting point sends out two waves along the ground: a small quick rabbit-shaped wave racing ahead and a big slow elephant-shaped wave walking far behind. A little sensor box on the ground notices the rabbit and sends a lightning-bolt signal through the air to the intern's smartphone on the right, which rings with big sound rings. The intern, calm and quick, is already ducking under a sturdy desk while the elephant is still far away.
```

### elevator

保存先: `antigravity_out/whys/elevator.png`

```text
Japanese custom and its reason to show: after an earthquake you do not use the elevator, because it stops automatically and people can be shut inside; you take the stairs
Scene: an office hallway after a small shake. On the left an elevator with closed doors has a sleepy face and a 'paused' symbol above it, a small wrench icon showing it is waiting for a safety check. On the right a stairway door stands wide open with a glowing green running-person pictogram above it. The intern, in a white safety helmet, turns away from the elevator button and walks calmly toward the stairs, pointing the way for a coworker behind him.
```

### kunren

保存先: `antigravity_out/whys/kunren.png`

```text
Japanese custom and its reason to show: companies hold evacuation drills so that your body remembers what to do and you do not panic in a real disaster
Scene: an office stairway. A calm, even slightly cheerful line of coworkers in white safety helmets walks down the stairs, led by a coworker with a small flag and a stopwatch. The intern walks in the line, one hand on the rail; glowing footprints on the steps flow up into a thought bubble above his head that shows the same route as a simple map with a check mark: the route is now stored in his memory. Nobody runs; this is practice.
```

### jishin-ooi

保存先: `antigravity_out/whys/jishin-ooi.png`

```text
Japanese custom and its reason to show: Japan has many earthquakes because it sits on the border where several plates of the earth meet
Scene: a cute cross-section of the earth. On top, a row of small green islands with a tiny mountain, a tiny tower and little houses floats on a blue sea. Underneath, four GIANT puzzle-piece slabs of rock with sleepy friendly faces push against each other right below the islands, one sliding slowly under another, with small wobble lines at the seam. The intern stands on the islands in a white helmet, bending over to look down at the slabs through a magnifying glass, curious and calm.
```

### kakitome-box

保存先: `antigravity_out/whys/kakitome-box.png`

```text
Japanese custom and its reason to show: registered mail is not put into a delivery locker, because it must be handed to you and you sign for it
Scene: an apartment entrance with a wall of parcel lockers. One locker door stands open and empty with a hopeful little face. A postal worker holds an important envelope with a red ribbon seal AWAY from the locker, shaking the head kindly, and instead holds it out to the intern together with a pen. The intern signs on a small pad. A dotted arrow from the envelope to the locker is crossed out; a solid arrow goes from the envelope to the intern's hand.
```

### sec-cafe

保存先: `antigravity_out/whys/sec-cafe.png`

```text
Japanese custom and its reason to show: in a cafe you watch out for your screen, because people behind you can read it
Scene: a cozy cafe. The intern works on a laptop whose screen shows only small customer face cards and a chart. He has chosen the corner seat with his back flat against the wall and holds one arm around the screen like a shield. Behind the next table an anonymous cartoon giraffe customer stretches its very long neck in a big curve, trying to peek at the screen from every angle, but only reaches the back of the laptop lid and looks puzzled. A small padlock icon glows on the laptop.
```

### jikantai

保存先: `antigravity_out/whys/jikantai.png`

```text
Japanese custom and its reason to show: you can choose a narrow delivery time so the parcel arrives on the first try and fewer parcels have to be delivered again
Scene: the intern opens his apartment door at exactly the right moment: above the door a round clock without numbers has one slice glowing in the accent color, with a moon icon. A delivery driver hands over the parcel with a huge happy smile, and the two almost high-five. Above the driver's head a thought bubble shows a little delivery truck driving the same loop again and again, crossed out with a big cross. The truck behind the driver looks relieved too.
```

### kyuryo-koza

保存先: `antigravity_out/whys/kyuryo-koza.png`

```text
Japanese custom and its reason to show: pay goes into your bank account: if the worker agrees, the company may transfer it instead of handing over cash, on a fixed day every month
Scene: on the left an office building tips a stream of gold coins into a transparent tube. The tube arcs across the picture into a bank passbook with a small bank building behind it on the right, where the coins stack up neatly. In the middle the intern sits relaxed with a cup of tea, giving an okay sign and watching the coins arrive on his smartphone. Above the tube a calendar grid without numbers has the same one square circled, with a circular 'every month' arrow.
```

### hikareru

保存先: `antigravity_out/whys/hikareru.png`

```text
Japanese custom and its reason to show: tax and insurance are taken from your pay; thanks to health insurance you pay only a small part of the bill at the clinic
Scene: a clinic counter with a GIANT round bill drawn as a pie. A big friendly umbrella character with a heart on it (health insurance) covers the large part of the pie with its shade and pays for it with a heap of coins. The intern, standing under the umbrella, pays only the one small remaining slice with a few coins, amazed and grateful. In the corner, a thin line of small coins flows from his pay envelope into the umbrella's handle, showing where its coins come from.
```

### juminzei

保存先: `antigravity_out/whys/juminzei.png`

```text
Japanese custom and its reason to show: resident tax is zero in your first year because it is decided by your pay in Japan in the previous year
Scene: a friendly town hall building with a face and glasses opens a big diary marked with a curved 'last year' back-arrow, looking for the intern's pay in Japan. The page is empty except for a little picture of the intern still studying at a desk under palm trees in his home country. So the bill the town hall hands him shows only a big empty circle (a zero shape, not a digit) made of a crossed-out coin. The intern takes it, surprised. Behind the town hall a second diary for next summer waits with a small coin bag on it.
```

### sec-wifi

保存先: `antigravity_out/whys/sec-wifi.png`

```text
Japanese custom and its reason to show: be careful with free Wi-Fi outside, because other people may be able to read what you send; for work, use only the way your company allows
Scene: a cafe table with the intern's laptop. Two tubes lead away from it into the sky. One is a wide open glass tube coming from a free Wi-Fi sign with only a signal-waves icon: little envelope packets inside it are completely visible, and an anonymous cartoon raccoon with binoculars happily reads them from a nearby table. The other is a sturdy armored tube with a big padlock, leading to a small office building; nothing inside can be seen. The intern firmly plugs his laptop into the armored tube.
```

### irai-mijikai

保存先: `antigravity_out/whys/irai-mijikai.png`

```text
Japanese custom and its reason to show: requests at Japanese workplaces are often short and leave details unsaid, so a listener who asks good questions is valued
Scene: a senior coworker hands over a task with a TINY speech bubble that holds just one small button icon. But behind the senior's head floats a HUGE thought cloud full of unspoken details: a color palette, a screen with an arrow showing where, a clock, a calendar square. The intern, smiling, casts a fishing rod with a question-mark hook into the thought cloud and reels the details out one by one into his notebook. The senior gives an impressed thumbs up.
```

### kintai-gate

保存先: `antigravity_out/whys/kintai-gate.png`

```text
Japanese custom and its reason to show: the time you passed the building gate is an exact record, so the work time you enter should match it
Scene: left: the intern walks through an office building security gate in the morning, tapping his ID card; a round eye-like clock on the gate stamps the moment onto a long paper ribbon that comes out of the gate, as a small clock icon with its hands in one position. Right: later at his desk, he holds that ribbon next to his attendance sheet on the screen, where he draws a clock icon with the hands in exactly the same position. A big green check mark and an equals sign link the two clocks.
```

### toritsugi-horyu

保存先: `antigravity_out/whys/toritsugi-horyu.png`

```text
Japanese custom and its reason to show: you press the hold button so the caller cannot hear the voices inside the office; the caller hears music instead
Scene: the intern presses one big glowing button with a pause symbol on a desk phone. At that moment a GIANT clear glass dome drops over the whole office side: inside it coworkers chatter loudly, their speech bubbles full of face icons and customer-card icons bouncing off the inside of the glass. On the outside, at the far end of the phone cord, the caller hears only a neat line of music notes coming from the handset and sways a little to the tune.
```

### yukyu-riyu

保存先: `antigravity_out/whys/yukyu-riyu.png`

```text
Japanese custom and its reason to show: writing only 'for personal reasons' is enough for paid leave, because how you use your paid leave is your own free choice
Scene: the intern hands a leave form to his manager; the reason box on the form shows only a small heart-shaped padlock. Above the intern floats his private plan bubble, half hidden behind a little curtain: a hammock, a fishing rod, a sleeping cat. A big friendly law book with arms and a judge's small wooden hammer stands beside the bubble like a bodyguard, holding an umbrella over it. The manager does not peek: one hand covers the eyes, the other already brings down an approval stamp with a smile.
```

### yukyu-hikitsugi

保存先: `antigravity_out/whys/yukyu-hikitsugi.png`

```text
Japanese custom and its reason to show: you hand over your work before a day off so the team's work does not stop while you are away, and you can rest without being called
Scene: split picture. Left: the office keeps running smoothly. A coworker at the intern's empty desk follows a handover memo pinned there, a checklist of small icons with arrows pointing to coworker face icons, and gives a thumbs up; gears turn and a task card moves forward. Right: the intern lies in a hammock between two trees, fast asleep with a peaceful smile, his smartphone asleep beside him on a tiny pillow with its screen dark. A dotted line connects the memo to the sleeping phone: no calls needed.
```

## globe 地球儀の看板（7 件）

字は「入れる字」と一字もちがわないこと。濃い地の上の字は白。あとで まん中を切りぬくので、字は まん中に寄せる。

### runner-sign.webp

保存先: `antigravity_out/globe/runner-sign.png`（1024x1536。あとで 768x1024 に切りぬく）

入れる字: がんばろう！

```text
A tall rooftop advertising billboard (portrait, 3:4) for a fictional Osaka riverside street. In the center an ORIGINAL cheerful young office worker in a navy suit runs toward the viewer with both arms raised in joy, crossing a finish line tape, big smile, motion lines. Bright sky-blue background with a white sunburst, thick dark-blue frame (#1f4fa8) around the board. At the top, large bold white Japanese kana text with a dark outline. It must NOT resemble any famous real advertising character or pose; no brand, no logo, no other letters or numbers.
The Japanese text to draw exactly: がんばろう！
```

### dotonbori-signs.webp

保存先: `antigravity_out/globe/dotonbori-signs.png`（1536x1024。あとで 1024x512 に切りぬく）

入れる字: たこやき／うどん／くしかつ／おこのみやき／らーめん／カフェ／すし／ぎょうざ

```text
A sheet of 8 small shop signboards for a fictional Osaka food street, arranged in a strict grid of 4 columns x 2 rows, each signboard filling its cell edge to edge with a thin white border (top row left to right, then bottom row: the 8 kana words given, in that order, one word per signboard). Each board: a different bright solid color (red, blue, orange, green, purple, magenta, gold, navy), one large bold white kana word in the center, plus one tiny simple food icon matching the word. Keep ALL boards and text inside the central 2:1 band of the image (top and bottom margins may be cropped). Flat, clean, readable at very small size. No brand names, no logos, no other text or numbers.
The Japanese text to draw exactly: たこやき／うどん／くしかつ／おこのみやき／らーめん／カフェ／すし／ぎょうざ
```

### tsutenkaku-sign.webp

保存先: `antigravity_out/globe/tsutenkaku-sign.png`（1024x1536。あとで 256x1024 に切りぬく）

入れる字: しんせかい

```text
One very tall, narrow vertical neon-style tower sign (ratio 1:4) standing in the exact center of the image, occupying only the middle quarter of the width (the left and right sides will be cropped away, so put nothing important there; fill the sides with plain dark navy). The sign: deep navy (#1f3f8f) panel with a glowing white-yellow border, the kana text written VERTICALLY top to bottom, one character under another, large bold white letters. Retro friendly Osaka downtown feeling. No other text, no logos, no numbers.
The Japanese text to draw exactly: しんせかい
```

### shotengai-banner.webp

保存先: `antigravity_out/globe/shotengai-banner.png`（1536x1024。あとで 1024x256 に切りぬく）

入れる字: しょうてんがい

```text
A long horizontal shopping-arcade entrance banner (ratio 4:1) placed across the vertical center of the image; only the central horizontal band will be kept, so the top and bottom areas will be cropped (fill them with the same warm red). The banner: warm brick-red (#c8462c) with a golden yellow border, small festive decorations (paper lanterns, little flags) at both ends, and the kana text in large bold white letters centered. No other text, no logos, no numbers.
The Japanese text to draw exactly: しょうてんがい
```

### takoyaki-noren.webp

保存先: `antigravity_out/globe/takoyaki-noren.png`（1536x1024。あとで 512x256 に切りぬく）

入れる字: たこやき

```text
A short Japanese shop curtain (noren) for a takoyaki street stall, ratio 2:1, filling the central 2:1 band of the image (top and bottom margins may be cropped). Bright red cloth split into 3 panels with slits, a cute round octopus-ball icon, and the kana text in large bold white letters across the panels. Simple, flat, readable at small size. No other text, no logos, no numbers.
The Japanese text to draw exactly: たこやき
```

### osaka-station-sign.webp

保存先: `antigravity_out/globe/osaka-station-sign.png`（1536x1024。あとで 512x256 に切りぬく）

入れる字: おおさか

```text
A clean railway station name board, ratio 2:1, filling the central 2:1 band of the image (top and bottom margins may be cropped). Dark navy (#24407a) board with a thin white frame and a thin orange line along the bottom, the kana station name in large bold white letters in the center. Modern, simple, no arrows, no other text, no logos, no numbers.
The Japanese text to draw exactly: おおさか
```

### neonmall-logo.webp

保存先: `antigravity_out/globe/neonmall-logo.png`（1536x1024・背景は透明。あとで 1024x256 に切りぬく）

入れる字: ネオンモール

```text
A logo wordmark for a fictional modern shopping mall: the katakana text in large, bold, rounded, friendly WHITE letters with a soft magenta-pink glow edge, on a FULLY TRANSPARENT background (PNG with alpha). Wide format: the wordmark spans the central horizontal 4:1 band. A small simple original star-or-sparkle mark may sit at the left. It must not resemble any real mall or company logo or typeface. No other text, no numbers, no background shapes.
The Japanese text to draw exactly: ネオンモール
```

## words: 単語 セット（14 件。2026-12-15 に 足した）

授業で 配る 単語 セット（`content/word-sets.json`。`docs/design/04_ことばと読む補助.md` §12）で 新しく 足した ことば。
共通の 絵柄は 上の「words（61 件）」の 文を そのまま 頭に 付ける。絵が できるまでは 絵文字で 出る（`img` を 書けば そのまま 替わる）。

### kaisha

保存先: `antigravity_out/words/kaisha.png`

```text
Word meaning to show: company - the organization where people work together
Scene: a cheerful office building drawn like a big friendly face, with many tiny workers waving from every window. The intern stands at the front door holding a briefcase as big as his body, looking up in awe. A sun smiles in the sky.
```

### shain

保存先: `antigravity_out/words/shain.png`

```text
Word meaning to show: employee - a person who works for a company
Scene: a long row of employees in matching suits wearing identical badges on lanyards, all doing the same proud pose like a team photo. The intern squeezes into the end of the row, his badge glowing brightly, grinning with joy.
```

### shigyo

保存先: `antigravity_out/words/shigyo.png`

```text
Word meaning to show: start of the workday - the moment when work officially begins
Scene: a GIANT wall clock with both hands pointing straight at nine, a big golden bell on top ringing loudly with motion lines. In the office below, everyone snaps to their desks at once like a starting gun went off. The intern is already sitting ready, coffee in hand, looking proud.
```

### hiruyasumi

保存先: `antigravity_out/words/hiruyasumi.png`

```text
Word meaning to show: lunch break - the rest time in the middle of the day for eating lunch
Scene: a wall clock pointing at twelve sprouts little wings. Office workers float away from their desks toward a GIANT steaming rice bowl and bento boxes, eyes closed in bliss. The intern holds chopsticks as big as baseball bats, drooling happily.
```

### shigoto

保存先: `antigravity_out/words/shigoto.png`

```text
Word meaning to show: work / job - the tasks you do at the company
Scene: the intern juggles many things at once with a big smile: a laptop, a document, a phone, a coffee cup and a small bug icon. Sweat drops and sparkles fly. A senior colleague behind him gives a thumbs up.
```

### namae

保存先: `antigravity_out/words/namae.png`

```text
Word meaning to show: name - the word used to call a person
Scene: the intern proudly points at a GIANT name tag on his chest, as big as a door sign. The tag has only a smiley face symbol, no letters. Coworkers around him wave and call to him with speech bubbles holding a heart.
```

### yoroshiku

保存先: `antigravity_out/words/yoroshiku.png`

```text
Word meaning to show: nice to work with you - the greeting said when you start working with someone
Scene: the intern bows deeply, a perfect 45-degree bow, in front of a smiling team. Golden sparkles and small hearts float up from the bow. The team members bow back at the same time, like a synchronized wave.
```

### ticket

保存先: `antigravity_out/words/ticket.png`

```text
Word meaning to show: ticket - one task written on a card
Scene: a GIANT glowing card with a single check box and a little bug icon on it flies down from the sky like a magic letter. The intern catches it with both hands, eyes sparkling, as if receiving a treasure map.
```

### tadashii

保存先: `antigravity_out/words/tadashii.png`

```text
Word meaning to show: correct / right - having no mistakes
Scene: a GIANT green check mark lands on a laptop screen like a superhero landing, with sparkles and confetti. The intern raises both fists in victory, beaming.
```

### machigai

保存先: `antigravity_out/words/machigai.png`

```text
Word meaning to show: mistake / error - something that is not correct
Scene: on a laptop screen one item is clearly upside down among neat rows of identical items. A GIANT red magnifying glass hovers over it. The intern points at it with a shocked face, eyebrows up, sweat drop flying.
```

### tochu

保存先: `antigravity_out/words/tochu.png`

```text
Word meaning to show: in the middle - started but not finished yet
Scene: the intern is crossing a bridge drawn as a progress bar, standing exactly at the half-filled point. Behind him the bar is green and filled, in front of him it is still empty. He carries a half-built block tower and looks determined.
```

### kanryo

保存先: `antigravity_out/words/kanryo.png`

```text
Word meaning to show: finished / done - completely completed
Scene: the intern breaks through a finish-line ribbon with both arms raised, a GIANT golden check mark trophy in the background. Confetti bursts everywhere. A task card behind him is stamped with a big check.
```

### naosu

保存先: `antigravity_out/words/naosu.png`

```text
Word meaning to show: to fix / to correct - to make something wrong into something right
Scene: the intern wearing a tool belt uses a GIANT wrench to tighten a broken gear inside a laptop screen. Little bugs run away from the screen. Sparkles show the part becoming shiny and new.
```

### tashikameru

保存先: `antigravity_out/words/tashikameru.png`

```text
Word meaning to show: to check / to make sure - to look carefully to see if something is really true
Scene: the intern holds a GIANT magnifying glass to a task card, with one eye enlarged comically through the lens. A senior colleague beside him nods with a check mark speech bubble. Question marks above his head turn into a light bulb.
```

## 追加（2026-12-22 の画面共有レビュー。ことば 22 件と、週末の予定の絵 1 枚）

共通の絵柄は上の「words」の共通の文を頭に付ける（同じ文は `tools/word_pictures/style.txt`）。
保存先は `antigravity_out/words/<id>.png`。

### fuku

保存先: `antigravity_out/words/fuku.png`

```text
Word meaning to show: clothes
Scene: An open wardrobe bursts like a fountain: shirts, a sweater, trousers and a skirt fly out on hangers. The intern stands in the middle, happily buried in a huge pile of clothes with only the head and one arm sticking out.
```

### kigaeru

保存先: `antigravity_out/words/kigaeru.png`

```text
Word meaning to show: to change clothes
Scene: Three-step comic of one continuous motion: the intern in striped pajamas spins like a whirlwind behind a folding screen and comes out on the other side in a neat navy suit, pajamas still flying in the air. A large curved arrow shows the change.
```

### jidohanbaiki

保存先: `antigravity_out/words/jidohanbaiki.png`

```text
Word meaning to show: vending machine
Scene: A giant friendly vending machine on a Japanese street drops an avalanche of bottles and cans into the arms of the amazed intern who has just put in one giant coin.
```

### nomimono

保存先: `antigravity_out/words/nomimono.png`

```text
Word meaning to show: a drink
Scene: The intern hugs three huge drinks at once: a glass of water, a cup of green tea and a bottle of juice with a straw, drinking from all straws with happy closed eyes.
```

### atatakai

保存先: `antigravity_out/words/atatakai.png`

```text
Word meaning to show: a warm drink or food
Scene: The intern wraps both hands around a giant steaming cup, cheeks rosy, a soft orange glow around them while cold wind blows outside the glow.
```

### fuyu

保存先: `antigravity_out/words/fuyu.png`

```text
Word meaning to show: winter
Scene: The intern wrapped in five scarves like a ball, shivering next to a huge smiling snowman, big snowflakes and bare trees.
```

### kamisama

保存先: `antigravity_out/words/kamisama.png`

```text
Word meaning to show: a god of a Japanese shrine
Scene: A gentle glowing elderly spirit with white robes and a soft halo floats above a small shrine, leaning down to listen while the intern puts both palms together and wishes very hard.
```

### oshogatsu

保存先: `antigravity_out/words/oshogatsu.png`

```text
Word meaning to show: New Year's holiday
Scene: A New Year morning: a huge kadomatsu pine decoration, a stack of two round mochi with an orange on top, a big rising sun, and the intern in the doorway bowing happily.
```

### omatsuri

保存先: `antigravity_out/words/omatsuri.png`

```text
Word meaning to show: a festival
Scene: A summer night festival: a giant taiko drum, rows of red paper lanterns without writing, fireworks, and the intern in a festival jacket beating the drum with enormous energy.
```

### mon

保存先: `antigravity_out/words/mon.png`

```text
Word meaning to show: a gate
Scene: A huge wooden gate with a tiled roof stands wide open at the entrance of a garden; the tiny intern looks up in awe right in the middle of the opening.
```

### sento

保存先: `antigravity_out/words/sento.png`

```text
Word meaning to show: a public bath house
Scene: A neighborhood bath house with a tall chimney puffing steam and a short curtain without writing at the door; neighbors with towels and little buckets line up, the intern first in line.
```

### ofuro

保存先: `antigravity_out/words/ofuro.png`

```text
Word meaning to show: a bath
Scene: The intern sits blissfully in a big round wooden tub up to the shoulders, a tiny folded towel on the head, steam shaped like soft clouds.
```

### karada

保存先: `antigravity_out/words/karada.png`

```text
Word meaning to show: the body
Scene: The intern does a huge stretch in sports clothes, the whole body from head to toes clearly visible, with small sparkles pointing at head, arms, stomach and feet.
```

### arau

保存先: `antigravity_out/words/arau.png`

```text
Word meaning to show: to wash
Scene: The intern scrubs both hands under a tap inside an enormous mountain of soap bubbles, even a bubble on the nose.
```

### taoru

保存先: `antigravity_out/words/taoru.png`

```text
Word meaning to show: a towel
Scene: The intern, hair dripping wet, pulls a comically long fluffy towel around the whole body, water drops flying.
```

### mukashi

保存先: `antigravity_out/words/mukashi.png`

```text
Word meaning to show: long ago
Scene: A giant old hourglass and an open old scroll: out of the scroll appears a sepia-toned scene of people in old Japanese clothes and thatched houses, while the modern intern peeks in from the side.
```

### zutto

保存先: `antigravity_out/words/zutto.png`

```text
Word meaning to show: all the time, for a very long time
Scene: The intern waits under a traffic light that stays red while the sky behind changes from morning sun to sunset to moon; a spider web has grown between the intern and the pole.
```

### hashira

保存先: `antigravity_out/words/hashira.png`

```text
Word meaning to show: a pillar or pole
Scene: The intern hugs a very thick tall red wooden pillar that holds up a roof, arms not reaching around it.
```

### matsu

保存先: `antigravity_out/words/matsu.png`

```text
Word meaning to show: to wait
Scene: The intern stands by a station clock tapping one foot, checking a wristwatch, a long neck stretched comically to look down the road.
```

### tsugaku

保存先: `antigravity_out/words/tsugaku.png`

```text
Word meaning to show: commuting to school
Scene: A cheerful student with a big backpack rides a train toward a school building with a clock, a curved dotted arrow from a small house to the school.
```

### tanoshimi

保存先: `antigravity_out/words/tanoshimi.png`

```text
Word meaning to show: looking forward to something
Scene: The intern hugs a calendar with one day circled by a big heart and bounces in the air, sparkles everywhere, imagining balloons and cake in a thought cloud.
```

### kaimono

保存先: `antigravity_out/words/kaimono.png`

```text
Word meaning to show: shopping
Scene: The intern skips down a shop street carrying an impossibly tall stack of shopping bags and boxes, grinning.
```

### 週末の予定の絵（描き直し）

今の `public/img/dream/weekend.webp` だけ、ほかの絵とタッチがちがう（3D のねんどのような絵）。絵本風で描き直す。共通の絵柄の文は付けず、下の文だけを使う。
保存先: `antigravity_out/dream/weekend.png`（できたら 1200×800 の webp にして `public/img/dream/weekend.webp` を上書き）

```text
Redraw of the "weekend daydream" illustration in the same picture-book style as our vocabulary cards.
Style: original warm picture-book illustration, hand-painted gouache and colored-pencil texture, soft rounded simple shapes, characters about 3.5 heads tall with small dot eyes and big expressive mouths, gentle pastel palette, light cream paper background with visible paper grain. Not 3D, not glossy, not clay.
Scene: on the left third, a young IT intern (dark navy business suit, white shirt, red tie, short dark-brown hair, warm light skin) holds up a light-blue IC card and daydreams with sparkling eyes. Three large round thought bubbles in one horizontal row on the right side: (1) a friendly giraffe at a zoo, (2) a plate of hot takoyaki with steam, (3) a bright shopping arcade with shopping bags.
Layout (important, the app puts labels there): the centers of the three bubbles are at about 39%, 62% and 85% of the image width and about 28% of the height; the bubbles end above 43% of the height; leave the area just under each bubble (around 47% of the height) plain for a label.
Format: 1536x1024 (3:2). No readable text, letters, numbers, logos or signs with writing.
```
