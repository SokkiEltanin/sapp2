// Ciekawostki po angielsku, część 1 (zdrowie, medycyna, materiały, początek kosmosu). id → [temat, zajawka, akapity].
import type { FactEn } from './types';

export const FACTS_P1: Record<string, FactEn> = {
  'z-sen-pamiec': ["Sleep saves memories", "The night after studying matters as much as the studying itself — and a sleepless one costs almost half of your ability to remember.", [
    "In deep sleep (stage N3) the hippocampus “replays” the day’s patterns and hands them over to the cortex, where they last longer. On an EEG this shows up as slow waves synchronized with so-called sleep spindles.",
    "In a study by Yoo and Walker (2007), people after a night without sleep remembered new images **about 40% worse** than rested ones. Brain scans showed weaker hippocampal activity while learning — as if memory’s “inbox” were clogged.",
    "Sleep works both ways: before learning it makes room for new information, and after learning it consolidates it. Even a **short nap** in the afternoon improves recall compared with staying awake.",
    "The practical takeaway: an all-nighter before an exam takes away what was supposed to stick. An adult needs **7–9 hours of sleep** — better to stop studying and get some rest.",
  ]],
  'z-siedzenie': ["The antidote to sitting", "An hour of movement a day can cancel out the risk of a whole day at a desk.", [
    "Ekelund and colleagues (Lancet 2016) pooled data from 16 studies covering **more than a million adults**. People who sat over 8 hours a day and moved little had the highest risk of premature death.",
    "But in people who got **60–75 minutes of moderate activity** a day (brisk walking, cycling), the extra risk from sitting practically disappeared — even with 8 hours at a desk.",
    "With more than 5 hours of TV a day, exercise only partly offset the risk. The suspected reason is **snacking and evening sitting** after a whole day of sitting at work.",
    "No gym needed — walks, cycling to work and stairs all count. Movement can be **split into chunks** during the day: three quarter-hour walks work much like one long workout.",
  ]],
  'z-swiatlo-rano': ["Morning light", "Even a cloudy sky is several times brighter than a lit office — and it is what sets your clock.", [
    "The retina has melanopsin cells that are not used for seeing. They only measure brightness and send a signal straight to the **body clock** in the hypothalamus.",
    "A cloudy day outdoors is **1,000–10,000 lux**, and full sun up to 100,000. A typical office has 300–500 lux — bright to the eyes, but almost dusk for the body clock.",
    "Bright light in the morning shifts the clock earlier: it is easier to fall asleep at night and get up in the morning. Bright light in the evening does the opposite — it **suppresses melatonin** and delays sleep.",
    "A dozen or so minutes outside before noon gives the brain more signal than a whole day under lamps. In winter, when days are short, a **morning walk** helps the most.",
  ]],
  'z-kofeina': ["Caffeine lingers", "Coffee drunk at 5 pm is still half active at 10 pm.", [
    "Caffeine blocks adenosine receptors — adenosine is the molecule that builds “sleep pressure” all day. Coffee does not give energy, it only **masks tiredness**, which keeps building up.",
    "Caffeine’s half-life averages **about 5 hours** (from 2 to 10 depending on the person). Coffee drunk at 5 pm is still half active at 10 pm, and a quarter active at 3 am.",
    "In a study by Drake et al. (2013), 400 mg of caffeine (about 3–4 coffees) taken even 6 hours before bed cut sleep by **more than an hour**. Participants often did not notice they slept worse.",
    "Caffeine is broken down more slowly by, among others, women on hormonal contraception and pregnant women. In practice: if you fall asleep around 11 pm, have your **last coffee before 2–3 pm**.",
  ]],
  'z-sila-chwytu': ["Grip strength", "Handgrip strength predicts the risk of death better than blood pressure.", [
    "The PURE study (Leong et al., Lancet 2015) followed **almost 140,000 adults** from 17 countries, from Canada to India, for 4 years. Their grip strength was measured with an ordinary dynamometer.",
    "Every 5 kg of lower grip strength was linked with a **16% higher risk of death** from any cause and 17% from heart disease. Grip strength turned out to be a stronger predictor than systolic blood pressure.",
    "It is not about the hands — it is a simple measure of **overall muscle mass and quality**. After 30, muscles slowly start to waste away if they are not used.",
    "They can be built at any age. The WHO recommends **2 strength sessions a week** — push-ups, squats and resistance bands count too.",
  ]],
  'z-oddech': ["A sigh for stress", "Five minutes of special breathing a day improved mood more than meditation.", [
    "In a Stanford study (Balban et al., Cell Reports Medicine 2023), 108 people practised **5 minutes a day** of different breathing techniques or mindfulness meditation for a month.",
    "The winner was the **“cyclic sigh”**: two inhales through the nose (the second short, topping up the lungs) and a long, slow exhale through the mouth. This group had the biggest mood improvement and a drop in resting breathing rate.",
    "The mechanism: a long exhale stimulates the vagus nerve and the parasympathetic system, so the heart slows down. Breathing at **about 6 breaths a minute** maximizes heart rate variability (HRV).",
    "We do the same double inhale spontaneously before crying and in sleep — it is how the body **re-inflates collapsed air sacs** in the lungs. A few such breaths work right away under stress.",
  ]],
  'z-cukier': ["Sugar in a bottle", "A single half-litre cola has more than twice the sugar the WHO considers ideal for a whole day.", [
    "The WHO recommends that free sugars (added, plus those from juice and honey) make up less than 10% of energy, ideally under 5%. At 2,000 kcal that is **50 g and about 25 g** a day respectively.",
    "Regular cola has about 10.6 g of sugar per 100 ml, so a 0.5 l bottle is **about 53 g**, or about 13 teaspoons — more than twice the ideal amount for a whole day.",
    "Fruit juice is not much better: **about 9–10 g per 100 ml**. Whole fruit is different — fibre slows absorption and fills you up.",
    "Liquid sugar does not fill you up, because the brain does not “count” calories from drinks the way it does from food. That is why **sweetened drinks** are one of the main sources of excess sugar in the diet.",
  ]],
  'm-ospa': ["The end of smallpox", "A disease that killed more people in the 20th century than all its wars combined now exists only in two freezers.", [
    "Smallpox killed **about 30% of those infected**, and survivors were often left scarred or blind. It is estimated to have caused about 300 million deaths in the 20th century alone — more than all the wars of that century.",
    "Edward Jenner created the first vaccine in **1796**, using mild cowpox (hence the word “vaccine” — from Latin vacca, cow).",
    "From 1967 the WHO ran a **“ring vaccination”** campaign: instead of vaccinating everyone, it vaccinated the contacts of every patient. The last natural case: Ali Maow Maalin, Somalia, 1977.",
    "In 1980 smallpox was declared eradicated — the **only human disease** for which this has been achieved. Officially, virus samples exist in only two laboratories: in the US and in Russia.",
  ]],
  'm-mrna': ["mRNA vaccines", "The COVID vaccine was designed in 2 days — but it took 15 years of rejected work.", [
    "In 2005 Katalin Karikó and Drew Weissman discovered that swapping one “letter” in mRNA (uridine for pseudouridine) means the body **does not attack it as an intruder**. For years journals and funders rejected their work.",
    "When the coronavirus sequence was published on 11 January 2020, Moderna had a vaccine design **by 13 January** — two days later. The rest of the time went into production and safety trials.",
    "The Pfizer/BioNTech phase 3 trial in about 43,000 people showed **95% efficacy** against symptomatic disease. mRNA breaks down in the cell within a few days and never enters the nucleus with the DNA.",
    "In 2023 Karikó and Weissman received the **Nobel Prize in Medicine**. The same technology is now being tested in personalized cancer vaccines.",
  ]],
  'm-crispr': ["Gene scissors", "In 2023 a drug that edits a patient’s DNA was approved for the first time — and it cured almost everyone in the trial.", [
    "CRISPR-Cas9 is a bacterial defence system against viruses. Jennifer Doudna and Emmanuelle Charpentier turned it into **precise DNA scissors** that can be programmed to target any piece of a gene (Nobel 2020).",
    "Casgevy, the first approved drug of this kind, treats sickle cell disease. The patient’s bone marrow cells are collected, edited to produce **fetal haemoglobin**, and given back.",
    "In the trial, **29 of 31 patients** had not a single severe pain crisis for at least a year — before, these crises put them in hospital several times a year.",
    "Approval: the UK (November 2023), the US (December 2023). For now the therapy costs **about 2 million dollars** per patient and requires chemotherapy before the cells are given.",
  ]],
  'm-placebo': ["Open-label placebo", "Placebo works even when the patient knows it is just sugar.", [
    "Ted Kaptchuk of Harvard (2010) gave patients with irritable bowel syndrome pills labelled “placebo” and told them plainly: there is **no drug** inside, but the ritual of taking them might help.",
    "After 3 weeks, adequate relief was reported by **59% of people** on open placebo versus 35% in the group with no pills. Similar results were repeated for chronic back pain.",
    "Placebo does not shrink tumours or kill bacteria, but it really affects **how symptoms feel**: pain, fatigue, gut complaints. In the brain it triggers, among others, natural opioids.",
    "It works the other way too: the **nocebo effect**. People warned about side effects report them more often, even when they were given a placebo.",
  ]],
  'm-opornosc': ["Resistant bacteria", "Antibiotic-resistant bacteria kill more people each year than HIV and malaria.", [
    "The GRAM study (The Lancet, 2022) calculated that in 2019 bacterial resistance directly caused **1.27 million deaths** and contributed to 4.95 million. That is more than HIV (about 860,000) or malaria (about 640,000).",
    "Every use of an antibiotic gives an edge to the bacteria that happened to survive. Taking antibiotics **for viral infections** (colds, flu), on which they have no effect at all, is especially harmful.",
    "A huge share of the world’s antibiotics goes not to people but to **livestock farming**. The European Union banned giving them “for weight gain” in 2006.",
    "New classes of antibiotics hardly ever appear — the last widely used new class was discovered **in the late 1980s**. So take an antibiotic exactly as prescribed, never “just in case” and never from leftovers.",
  ]],
  'm-rtg': ["The first X-ray", "The first X-ray image in history shows the hand of the discoverer’s wife — wedding ring included.", [
    "In November **1895** Wilhelm Röntgen was experimenting with cathode tubes and noticed that a screen in a dark room glowed even though the tube was covered with black cardboard. He called the unknown rays “X”.",
    "Two weeks later he took a picture of his wife Anna Bertha’s hand — the bones and the **wedding ring** are visible. She reportedly said: “I have seen my death.”",
    "The news spread instantly: as early as **1896** army doctors used X-rays to find bullets in the body. Nobody knew back then that radiation was harmful.",
    "Röntgen received the very first **Nobel Prize in Physics** (1901) and deliberately did not patent the discovery so every hospital could use it.",
  ]],
  'm-serce': ["The pump in your chest", "Every day your heart pumps enough blood to fill a tanker.", [
    "At rest the heart pumps about 5 litres of blood a minute — almost all the blood in the body. That adds up to **about 7,000 litres** a day, the contents of a small tanker.",
    "At about 70 beats a minute that is **about 100,000 beats** a day and 2.5–3 billion over a lifetime. During exercise the flow can rise 4–5 times.",
    "The heart has its own pacemaker — the **sinoatrial node** — so it beats even when cut off from the nerves. That is why a transplanted heart works although it is not connected to the brain.",
    "Heart muscle cells barely renew — in an adult **less than 1% a year** is replaced. That is why a heart attack leaves a permanent scar.",
  ]],
  'mat-beton-rzymski': ["Self-healing concrete", "Roman concrete patches its own cracks — which is why the Pantheon has stood for almost 1,900 years.", [
    "White lumps of lime have long been seen in Roman concrete and were blamed on careless mixing. An MIT team (Seymour et al., Science Advances 2023) showed they are **a deliberate ingredient**.",
    "The Romans mixed concrete “hot” with quicklime. When a crack appears and water gets in, the lumps dissolve and crystallizing calcium carbonate **seals the crack on its own**.",
    "The Pantheon’s dome is 43.3 m across and has stood for almost 1,900 years. It is still **the largest unreinforced concrete dome** in the world.",
    "Modern concrete with steel bars cracks after a few decades because rust bursts it from the inside. Researchers are testing the Roman method to **extend the life** of new buildings.",
  ]],
  'mat-aerozel': ["Frozen smoke", "A material that is more than 99% air caught dust from a comet’s tail.", [
    "Silica aerogel is made by removing the liquid from a gel so gently that the fragile network stays intact. **99.8% of its volume** is air — it looks like frozen, bluish smoke.",
    "It is one of the best thermal insulators. A few centimetres of aerogel over a burner are enough for **a flower placed on top** not to wilt.",
    "NASA used aerogel blocks as a net on the Stardust mission: in 2004 the probe flew through the tail of comet Wild 2, and dust travelling at about 6 km/s **slowed down without burning up**.",
    "The sample capsule returned to Earth in 2006. Every grain left a **carrot-shaped track** in the aerogel — a long channel ending in the particle itself.",
  ]],
  'mat-szklo-tel': ["Phone glass", "Your phone’s screen is stronger because it was bathed in molten salt.", [
    "Phone glass is dipped in molten potassium nitrate at **about 400 °C**. This is called chemical strengthening.",
    "Large potassium ions take the place of smaller sodium ions at the surface and squeeze in tightly. This creates a layer **compressed like a spring**.",
    "For a crack to even start, it first has to overcome that compression. Corning developed the method in the 1960s (Project Chemcor), but it reached phones on a mass scale **only in 2007**.",
    "The weakest spots are the edges, where the layer is easy to damage. That is why a screen breaks more often **when dropped on a corner** than from hard pressure in the middle.",
  ]],
  'mat-pajeczyna': ["The toughest web", "The silk of a spider from Madagascar absorbs 10 times more energy before breaking than Kevlar.", [
    "Darwin’s bark spider (Caerostris darwini) from Madagascar spins webs across rivers. The anchor lines they hang from are **up to 25 metres** long.",
    "Agnarsson et al. (2010) measured how much energy its silk absorbs before breaking: about 350 MJ/m³. That is **about 10 times more than Kevlar** used in bulletproof vests.",
    "The secret is strength combined with stretch. The silk is not the strongest in the world, but before it snaps it **stretches a long way** and dissipates the energy.",
    "Spiders cannot be farmed like silkworms because they **eat each other**. So companies are trying to produce spider silk with bacteria and yeast.",
  ]],
  'mat-nitinol': ["Metal with a memory", "A crumpled nitinol wire returns to its original shape in warm water.", [
    "Nitinol is an alloy of nickel and titanium, discovered at the Naval Ordnance Laboratory — hence the name **Ni-Ti-NOL**. It has two crystal structures and switches between them depending on temperature.",
    "It can be deformed by about 8% and returns to its remembered shape when heated. Ordinary steel is permanently deformed at **about 0.5%**.",
    "Its most important use is vascular stents. A compressed stent is inserted with a catheter, and in body heat it **expands by itself** and opens the artery.",
    "Nitinol is also used for orthodontic wires and glasses frames that **spring back into shape** after bending. They work at the temperature they were “trained” for.",
  ]],
  'mat-krzem': ["A Pole in every chip", "Almost every processor in the world starts with a method a Polish chemist discovered by mistake.", [
    "In 1916 Jan Czochralski dipped his pen into a crucible of molten tin instead of the inkwell. He pulled out a thin thread of metal that turned out to be **a single crystal**.",
    "That is how the Czochralski method was born. Today it is used to pull cylinders **300 mm** in diameter and weighing several hundred kilograms out of molten silicon.",
    "The cylinders are sliced into thin wafers that become processors, memory and solar cells. Without this method **almost no chip** would exist.",
    "Silicon for electronics must be at least 99.9999999% pure — the so-called **nine nines**. At most one foreign atom per billion.",
  ]],
  'mat-tytan': ["Titanium fuses with bone", "Dental implants exist because a Swedish scientist could not detach a titanium chamber from a rabbit’s bone.", [
    "In 1952 Per-Ingvar Brånemark screwed titanium chambers into rabbit bones to observe blood flow. After the experiments **they could not be removed**.",
    "The bone had fused with the metal for good. He called the phenomenon **osseointegration** and began looking for uses for it.",
    "In 1965 the first patient received titanium dental implants. They worked for **more than 40 years** — until the end of his life.",
    "Titanium has a density of 4.5 g/cm³, steel 7.9 — so it is **almost twice as light**. It does not corrode in the body, and bone cells treat its thin oxide layer as their own.",
  ]],
  'mat-diament': ["Diamonds fade slowly", "At room temperature a diamond should turn into graphite — it would just take longer than the age of the universe.", [
    "Under normal conditions the more stable form of carbon is graphite. Diamond is **metastable**: the transformation needs so much energy that it practically never happens.",
    "Waiting for a diamond at room temperature to turn into graphite would take **longer than the age of the universe**. So “forever” is almost honest.",
    "Diamond conducts heat about 5 times better than copper, because its rigid lattice carries vibrations very well. That is why jewellers’ testers **measure thermal conductivity**.",
    "General Electric produced a synthetic diamond in 1954. Today’s lab-grown diamonds are **chemically identical** to natural ones.",
  ]],
  'k-voyager': ["Voyager’s light-day", "Right now a probe from 1977 is becoming the first human-made object a full light-day away from Earth.", [
    "Voyager 1 launched in September 1977. In 2012 it became the first human-made object to **leave the heliosphere** — the bubble of the solar wind.",
    "It travels at about 17 km/s. According to NASA, at the end of 2026 it will pass **one light-day** from Earth, about 25.9 billion km.",
    "A signal sent to the probe reaches it after 24 hours, and the reply comes back after another 24. **A single question** takes two days.",
    "The probe’s computer has about 70 KB of memory and its transmitter about 22 W — like a weak light bulb. Yet after almost 50 years it **still sends data**.",
  ]],
  'k-neutronowa': ["A teaspoon of star", "A teaspoon of neutron star matter would weigh several times as much as all the people on Earth.", [
    "A neutron star is the core of a star that exploded as a supernova. About 1.4 solar masses are squeezed into a ball **about 20 km** across — the size of a city.",
    "A teaspoon of this matter (5 ml) would weigh 2–3 billion tonnes. That is **several times more than all of humanity**, which weighs about 0.5 billion tonnes.",
    "Some neutron stars spin like tops. The record holder, PSR J1748−2446ad, rotates **716 times a second**.",
    "At that speed its equator races at more than 40,000 km/s — about **13% of the speed of light**.",
  ]],
};
