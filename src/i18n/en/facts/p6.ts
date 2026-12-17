// Ciekawostki po angielsku, część 6.
import type { FactEn } from './types';

export const FACTS_P6: Record<string, FactEn> = {
  's4-pszczoly': ["The bee dance", "Bees show the way to flowers with a dance in which the angle is the direction relative to the Sun and the duration is the distance.", [
    "Karl von Frisch watched bees in glass hives for decades and discovered that scouts **“tell” where the food is**. He received the Nobel for it in 1973.",
    "When flowers are far away, a bee performs the **waggle dance**: it runs straight, waggling its abdomen, and loops back. The angle of the straight run relative to vertical on the comb is the flight direction relative to the Sun. Running straight up? Fly straight towards the Sun.",
    "**The waggle time** encodes the distance: roughly a second of dancing per kilometre of flight (slightly different in different breeds). Bees even account for the Sun’s movement across the sky if they dance for a long time.",
    "A colony gathers nectar within a radius of **several kilometres**. To make a kilogram of honey, bees visit several million flowers.",
  ]],
  'l4-sen-glod': ["Tired people eat more", "After a short night you eat on average as much as an extra lunch with dessert the next day — and you don’t even notice.", [
    "A meta-analysis of studies in which people’s sleep was deliberately cut showed that the next day they ate **about 385 kcal more** on average — while burning the same. That is like an extra sandwich and a chocolate bar every day.",
    "The mechanism is hormonal: after a poor night **ghrelin rises** (the hunger hormone) and leptin (satiety) falls. On top of that, brain scans show a stronger response to sweet and fatty food and weaker control by the frontal cortex.",
    "What changes most is **what** we eat: more evening snacks, more fat, less protein. That is why dieting with chronic sleep loss is much harder than it should be.",
    "In practice: if you are losing weight, **sleep is part of the plan**, not an extra. Half an hour more sleep may help more than half an hour at the gym instead of sleep.",
  ]],
  'l4-prysznic': ["Warmth for sleep", "A warm shower an hour or two before bed helps you fall asleep faster — because afterwards the body cools down faster.", [
    "To fall asleep, the body has to **lower its core temperature** by about 1 °C. It does so by releasing heat through the hands and feet — which is why cold feet get in the way of falling asleep.",
    "A warm bath or shower at **40–42.5 °C** widens the vessels in the skin. Afterwards the body loses heat faster than usual and the temperature drop comes more easily.",
    "A review of 17 studies showed that a bath **1–2 hours before bed** shortened the time to fall asleep by about 10 minutes on average and improved sleep quality ratings. Too late (right before bed) works less well — the body does not have time to cool.",
    "**Warm socks** have the same effect: they widen the vessels in the feet. Intense training late in the evening, on the other hand, raises the temperature for longer and may delay sleep.",
  ]],
  'l4-chleb': ["Bread in the freezer", "The fridge makes bread go stale several times faster than on the counter. The freezer almost completely stops it.", [
    "Going stale is not drying out but **starch retrogradation**: after baking, starch is loose and soft, then slowly returns to a hard, crystalline form.",
    "This happens **fastest at fridge temperature** (about 0–5 °C). In studies, bread in the fridge went as stale in one day as on the counter in several. The fridge only protects it from mould.",
    "In the **freezer (−18 °C)** water is frozen, molecules barely move and staling practically stops. It is best to freeze fresh, sliced bread — you take out as many slices as you need.",
    "Already stale bread can be “reversed”: a few minutes in the oven at **about 180 °C** (or a toaster) loosens the starch again. It works until the bread dries out completely.",
  ]],
  't4-bluetooth': ["A king in your earbuds", "Bluetooth is named after a 10th-century Danish king, and the logo is his initials written in runes.", [
    "In 1997 Intel, Ericsson and Nokia were working on a common short-range wireless standard. Jim Kardach of Intel was reading a novel about Vikings at the time and proposed the **working name “Bluetooth”**.",
    "It is the nickname of **Harald Bluetooth** — the king who around 970 united the tribes of Denmark (and part of Norway). It fitted: the new technology was meant to unite phones, computers and accessories from different companies.",
    "The name was meant to be temporary, but the final ideas fell through during trademark checks. The logo is **two runes merged into one**: ᚼ (H) and ᛒ (B) — Harald’s initials.",
    "Underneath it is a **2.4 GHz** radio that hops between 79 channels (40 in newer Low Energy) up to 1600 times a second to avoid interference from Wi-Fi and microwaves.",
  ]],
  't4-bug': ["The first real bug", "In 1947 a real insect was found in a Harvard computer — the moth taped into the logbook is in a museum today.", [
    "On 9 September **1947** the Harvard Mark II computer started giving wrong results. The operators opened relay no. 70 in panel F and found a moth that had jammed the contacts.",
    "They taped it into the logbook with the note **“First actual case of bug being found”**. The page with the moth is now at the Smithsonian in Washington.",
    "The joke was that the word “bug” for a fault was already in use — **Thomas Edison** wrote about “bugs” in his inventions in the 1870s. The moth was simply a literal example.",
    "The story was popularized by **Grace Hopper**, a programming pioneer from that team and author of the first compiler. She is also behind the saying that it is easier to ask forgiveness than permission.",
  ]],
  't4-hasla': ["Length beats symbols", "A password made of four random words is harder to crack than a short one with digits and an exclamation mark.", [
    "Password strength is measured by the number of possible combinations. Each extra character multiplies them **dozens of times**, while adding a digit or exclamation mark to a short password does much less, because people add them predictably (capital letter at the start, “1!” at the end).",
    "Eight lowercase letters are about **200 billion combinations**. If a poorly protected database leaks, a graphics card checks them in seconds. Four random words from a list of 7776 are about 3.6 quadrillion possibilities — thousands of times more, and easier to remember.",
    "The US standards institute NIST states plainly in its guidelines (SP 800-63B): **length matters more than complexity**; services should accept passwords up to 64 characters and should not force periodic changes unless there is a breach.",
    "What matters most is something else: **a different password for every service** (a password manager) and two-step login. The strongest password is useless if the same one leaked from another site.",
  ]],
  'z5-sauna': ["Finnish sauna", "Frequent sauna use was linked with a clearly longer life in a Finnish study.", [
    "Laukkanen et al. (JAMA Internal Medicine 2015) followed **2,315 men** from eastern Finland for about 20 years.",
    "Those who used the sauna 4–7 times a week had a risk of death from any cause **about 40% lower** than with one visit a week.",
    "Heat acts on blood vessels much like moderate exercise: the heart rate rises to **100–150 beats** a minute and the vessels widen.",
    "It is an observational study — sauna may also mean more free time and less stress. People with heart conditions and after drinking alcohol should **be careful with the heat**.",
  ]],
  'z5-kroki': ["The magic 10,000", "The 10,000 steps figure came from a pedometer ad, not from research.", [
    "In 1965 a Japanese company sold a pedometer called **manpo-kei**, literally “10,000-step meter”. The number was round and sounded good.",
    "Paluch et al. (Lancet Public Health 2022) pooled 15 studies with about 47,000 adults. In people over 60 the benefit grew **up to about 6,000–8,000 steps**, then levelled off.",
    "In younger people the threshold came **at 8,000–10,000**. The most active quarter had a risk of death 40–53% lower than the least active.",
    "The takeaway: every extra thousand steps counts, especially if you start from few. You don’t have to **chase an even 10,000**.",
  ]],
  'm5-wyrostek': ["Appendix without a scalpel", "Some cases of appendicitis can be cured with antibiotics, without surgery.", [
    "For more than a hundred years appendicitis meant certain surgery. The CODA trial (NEJM 2020) included **1,552 adults** in 25 US hospitals.",
    "Half received antibiotics instead of surgery. After 90 days **about 7 in 10** of them still had their appendix.",
    "The rest ended up on the operating table anyway — more often when there was **a faecal stone** (appendicolith) in the appendix. Then the risk of recurrence was clearly higher.",
    "The decision is made by a doctor after an examination and a CT scan. For many people, though, antibiotics are **a real alternative**, not a risky experiment.",
  ]],
  'm5-stetoskop': ["A rolled-up paper", "The stethoscope was invented because a doctor was too embarrassed to put his ear to a patient’s chest.", [
    "In 1816 Parisian doctor René Laennec was examining a young woman with heart disease. He considered putting his ear directly to her chest **inappropriate**.",
    "So he rolled a few sheets of paper into a tight tube and put one end on her chest. He heard the heart **more clearly than with his ear**.",
    "Later he made a wooden tube about 25 cm long and called it a stethoscope (from Greek: **chest + to look**). In 1819 he described the sounds of diseased lungs and hearts in a book.",
    "A two-ear version, similar to today’s, was introduced in the 1850s. The principle has not changed: **the tube carries vibrations** better than air.",
  ]],
  'mat5-kevlar': ["A cloudy solution", "Kevlar came from a solution other chemists would simply have poured away.", [
    "In 1965 Stephanie Kwolek of DuPont was looking for a light fibre for tyres. Her polymer solution was **cloudy and runny** — it looked spoiled.",
    "The technician refused to run it through the spinning machine, fearing it would clog it. Kwolek persuaded him, and the fibre turned out to be **exceptionally strong**.",
    "Kevlar is about **5 times stronger than steel** at the same weight. It went on sale in 1971.",
    "Today it is in bulletproof vests, helmets, ropes and gloves. Kwolek was inducted into the **Inventors Hall of Fame** in 1995.",
  ]],
  'mat5-aluminium': ["Pricier than gold", "In the 19th century aluminium was so precious that Napoleon III served it to his most important guests.", [
    "Aluminium is the most common metal in Earth’s crust, but it **does not occur on its own** — it is tightly bound in ores and hard to extract.",
    "At Napoleon III’s court the most important guests ate with **aluminium cutlery**, the rest with gold. In 1884 an aluminium pyramid of about 2.8 kg was placed on top of the Washington Monument.",
    "In 1886 Hall and Héroult independently invented aluminium electrolysis. The price **fell by more than 90%** within a few years.",
    "Today remelting a can uses **about 5% of the energy** needed to make aluminium from ore. That is why cans are the most valuable waste in the recycling bin.",
  ]],
  'k5-sl9': ["A comet into Jupiter", "In 1994 people watched a collision between two bodies in the Solar System for the first time.", [
    "Comet Shoemaker-Levy 9 was discovered in 1993. Earlier it had passed too close to Jupiter and **broken into 21 pieces**.",
    "From 16 to 22 July 1994 the fragments hit Jupiter one after another at **about 60 km/s**.",
    "The largest, fragment G, left a dark spot **larger than Earth**. The marks were visible through ordinary amateur telescopes for many months.",
    "The event showed that Jupiter’s gravity **captures comets** that might otherwise head into the inner Solar System.",
  ]],
  'k5-foton': ["Light’s long journey", "Sunlight takes 8 minutes to reach you, but before that it spends tens of thousands of years fighting its way through the Sun.", [
    "The Sun’s energy is made in the core, by fusing hydrogen into helium. Matter there is so dense that a photon travels **a fraction of a millimetre** before it is absorbed.",
    "Then it is re-emitted in a random direction, over and over. This “drunkard’s walk” to the surface takes, by various estimates, **from 10,000 to 170,000 years**.",
    "From the Sun’s surface to Earth the light then takes only **about 8 min 20 s**.",
    "The light warming your face today started its journey in the Sun’s core **before farming began**.",
  ]],
  's5-bambus': ["Growing before your eyes", "Some bamboos grow so fast you can see the growth within an hour.", [
    "Bamboo is a grass, not a tree. Some species grow **up to 91 cm a day** — a Guinness record among plants.",
    "That is about 4 cm an hour. A young shoot does not build new cells, it **stretches existing ones**, filling them with water.",
    "Some species all flower at once every few decades — Phyllostachys bambusoides **about every 120 years**, all over the world at the same time.",
    "After flowering the plants often die. The flood of seeds causes **a rat explosion**, which in India and Burma ended in famine.",
  ]],
  's5-wrony': ["Crows remember faces", "A crow you harm will remember your face for years — and tell the others.", [
    "In 2006 John Marzluff of the University of Washington caught crows on campus while wearing **a rubber caveman mask**. Then he released them.",
    "When someone later walked around in that mask, the crows **scolded and dive-bombed** them. They ignored a neutral mask.",
    "Over time crows that had never been caught joined in — **they learned from others**. The effect lasted more than 5 years.",
    "Brain scans showed that seeing a threatening face activates the crows’ **amygdala** — the same fear area as in humans.",
  ]],
  'l5-20-20-20': ["The 20-20-20 rule", "At a screen you blink several times less often — hence dry, tired eyes.", [
    "Normally we blink **about 15–20 times a minute**. When focused on a screen, the rate drops by half or more.",
    "The tear film dries out, and the muscle that focuses on near objects **works non-stop**. Hence the burning and tiredness in the evening.",
    "The American Academy of Ophthalmology recommends the 20-20-20 rule: every **20 minutes** look at something about 6 m away for 20 seconds.",
    "A screen slightly below eye level (less exposed eye surface) and **blinking deliberately** a few times in a row also help.",
  ]],
  'l5-rozmrazanie': ["Fast thawing", "Meat thaws several times faster in cold water than in the fridge — and safely.", [
    "On the counter the outer layer quickly goes above 4 °C while the centre is still frozen. Bacteria start multiplying **long before** the whole thing thaws.",
    "The fridge is safe but slow: according to the USDA, about **a day for every 2 kg** of meat.",
    "Cold water works faster because it conducts heat much better than air. Submerge the meat in a sealed bag and **change the water every 30 minutes** — half a kilo thaws in about an hour.",
    "Meat thawed this way should be **cooked right away**. Meat thawed in the fridge can wait another 1–2 days.",
  ]],
  't5-emoji': ["The first 176 emoji", "The first emoji were 12 by 12 pixels and now hang in a New York museum.", [
    "In 1999 Shigetaka Kurita of the Japanese company NTT Docomo designed **176 pictures** for the i-mode mobile internet.",
    "Each was only **12 × 12 pixels**. They were meant to replace long descriptions of weather and emotions in messages where every character counted.",
    "In 2010 emoji entered the Unicode standard, so they work on every phone. Today there are **more than 3,700**.",
    "In 2016 Kurita’s original set entered the collection of the **Museum of Modern Art** (MoMA) in New York.",
  ]],
  't5-captcha': ["You were transcribing books", "By typing the wavy words in CAPTCHAs, you helped digitize old books and newspapers.", [
    "Luis von Ahn co-created CAPTCHA, then calculated that people were losing **hundreds of thousands of hours** a day on them. He decided to put that time to use.",
    "In 2007 reCAPTCHA was born: one word was known, and the other came from **a scan of an old book** that a computer could not read.",
    "When several people typed the same thing, the word was considered read. Among other things, **the New York Times archive** back to 1851 was transcribed this way.",
    "Google bought reCAPTCHA in 2009. Today, instead of words, it usually analyses **mouse movement and behaviour** on the page.",
  ]],
};
