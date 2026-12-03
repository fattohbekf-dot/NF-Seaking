window.NF_MATERIALS = window.NF_MATERIALS || {};

window.NF_MATERIALS.velum = {
  id: 'velum',
  name: 'Velum Materials',
  tagline: "Akademik IELTS & Velum tizimi asosidagi chuqurlashtirilgan testlar to'plami",
  badgeColor: '#38bdf8',
  listening: [
    {
      part: 1,
      title: 'Part 1: City Sports & Fitness Membership Registration',
      context: 'Everyday Social Dialogue — Two speakers (Receptionist & New Member)',
      durationSec: 180,
      audioLines: [
        { speaker: 'Receptionist', voicePitch: 1.15, text: 'Good morning, welcome to Riverview Sports Complex. How can I help you today?' },
        { speaker: 'Daniel', voicePitch: 0.92, text: 'Hi! I moved to the neighborhood last week and would like to sign up for a monthly fitness membership.' },
        { speaker: 'Receptionist', voicePitch: 1.15, text: 'Certainly! Let me take down a few details. Could I have your full name, please?' },
        { speaker: 'Daniel', voicePitch: 0.92, text: 'Yes, it is Daniel Mercer. That is M-E-R-C-E-R.' },
        { speaker: 'Receptionist', voicePitch: 1.15, text: 'Thank you, Mr. Mercer. And what is your current street address?' },
        { speaker: 'Daniel', voicePitch: 0.92, text: 'I live at 42 Maplewood Avenue, apartment 3B.' },
        { speaker: 'Receptionist', voicePitch: 1.15, text: 'Great. Which membership package would you prefer? We have the Off-Peak plan at 45 pounds per month, or the All-Access Gold plan at 68 pounds, which includes the Olympic swimming pool and evening tennis courts.' },
        { speaker: 'Daniel', voicePitch: 0.92, text: 'I work until five, so I definitely need evening access. Let us go with the Gold plan, please.' },
        { speaker: 'Receptionist', voicePitch: 1.15, text: 'Excellent choice. Do you have any medical conditions or allergies our trainers should know about?' },
        { speaker: 'Daniel', voicePitch: 0.92, text: 'Just mild asthma, nothing serious, though I keep an inhaler in my gym bag.' },
        { speaker: 'Receptionist', voicePitch: 1.15, text: 'Noted. Finally, your induction session with a personal coach is included. Would Thursday at 6:30 PM work for you?' },
        { speaker: 'Daniel', voicePitch: 0.92, text: 'Thursday at 6:30 PM sounds perfect. Thank you!' }
      ],
      questions: [
        { id: 'vl1-1', type: 'fill', prompt: '1. Applicant Surname: Daniel ________', answer: 'Mercer', explanation: 'Daniel spells his surname: M-E-R-C-E-R.' },
        { id: 'vl1-2', type: 'fill', prompt: '2. Street Address: 42 ________ Avenue, Apt 3B', answer: 'Maplewood', explanation: 'He states: "42 Maplewood Avenue, apartment 3B."' },
        { id: 'vl1-3', type: 'mcq', prompt: '3. How much will Daniel pay monthly?', options: ['£45', '£58', '£68', '£75'], answer: '£68', explanation: 'He chooses the All-Access Gold plan at 68 pounds per month because he works until 5 PM.' },
        { id: 'vl1-4', type: 'fill', prompt: '4. Medical note: Mild ________', answer: 'asthma', explanation: 'Daniel mentions mild asthma.' },
        { id: 'vl1-5', type: 'mcq', prompt: '5. When is his induction session scheduled?', options: ['Tuesday at 6:00 PM', 'Thursday at 6:30 PM', 'Friday at 5:30 PM', 'Saturday morning'], answer: 'Thursday at 6:30 PM', explanation: 'The receptionist confirms Thursday at 6:30 PM.' }
      ]
    },
    {
      part: 2,
      title: 'Part 2: Botanical Garden Eco-Dome Tour',
      context: 'Public Information Monologue — Tour Guide',
      durationSec: 195,
      audioLines: [
        { speaker: 'Guide', voicePitch: 1.0, text: 'Welcome everyone to the National Botanical Eco-Dome. Before we enter the glasshouse, let me share a brief orientation.' },
        { speaker: 'Guide', voicePitch: 1.0, text: 'The Eco-Dome was officially opened in 2018 and houses over 1,400 rare plant species from three distinct climate zones.' },
        { speaker: 'Guide', voicePitch: 1.0, text: 'Immediately to your left as you enter is the Tropical Mist Zone, where humidity is kept at 85 percent to protect giant ferns and wild orchids.' },
        { speaker: 'Guide', voicePitch: 1.0, text: 'In the central courtyard, you will notice the Solar Water Tower, which collects rainwater from the roof and filters it naturally through volcanic rock.' },
        { speaker: 'Guide', voicePitch: 1.0, text: 'Please remember that flash photography is strictly permitted only outside, and never inside the Butterfly Pavilion, as bright flashes disorient the insects.' },
        { speaker: 'Guide', voicePitch: 1.0, text: 'At 3:15 PM, our senior botanist Dr. Lin will host a free workshop on urban balcony gardening near the North Exit cafe.' }
      ],
      questions: [
        { id: 'vl2-1', type: 'fill', prompt: '1. Year the Eco-Dome opened: ________', answer: '2018', explanation: 'The guide states it officially opened in 2018.' },
        { id: 'vl2-2', type: 'fill', prompt: '2. Humidity in the Tropical Mist Zone: ________ %', answer: '85', explanation: 'Humidity is kept at 85 percent.' },
        { id: 'vl2-3', type: 'mcq', prompt: '3. How is rainwater filtered in the Solar Water Tower?', options: ['Chemical filters', 'Sand beds', 'Volcanic rock', 'UV lamps'], answer: 'Volcanic rock', explanation: 'Rainwater is filtered naturally through volcanic rock.' },
        { id: 'vl2-4', type: 'mcq', prompt: '4. Why is flash photography banned in the Butterfly Pavilion?', options: ['It damages glass', 'It disorients the insects', 'It overheats plants', 'It is copyrighted'], answer: 'It disorients the insects', explanation: 'Bright flashes disorient the butterflies.' },
        { id: 'vl2-5', type: 'fill', prompt: '5. Workshop location: Near the ________ Exit cafe', answer: 'North', explanation: 'Dr. Lin hosts the workshop near the North Exit cafe.' }
      ]
    },
    {
      part: 3,
      title: 'Part 3: University Research on Urban Microclimates',
      context: 'Academic Discussion — Two Students (Maya & Liam) + Tutor',
      durationSec: 210,
      audioLines: [
        { speaker: 'Maya', voicePitch: 1.18, text: 'Liam, did you finish analyzing the temperature sensors we placed across the downtown rooftops?' },
        { speaker: 'Liam', voicePitch: 0.9, text: 'Yes, Maya! The data was surprising. Green roofs covered with sedum plants stayed up to 6 degrees cooler than dark bitumen roofs at midday.' },
        { speaker: 'Maya', voicePitch: 1.18, text: 'That confirms our hypothesis about the urban heat island effect. What about the sensors near the riverfront park?' },
        { speaker: 'Liam', voicePitch: 0.9, text: 'Actually, wind speed skewed two of those readings, so we should exclude sensor number four from the final regression model.' },
        { speaker: 'Maya', voicePitch: 1.18, text: 'Good catch. Professor Patel recommended adding a comparison with Singapore vertical gardens before Friday seminar.' },
        { speaker: 'Liam', voicePitch: 0.9, text: 'Agreed. I will draft the methodology slides tonight if you can format the thermal heatmaps.' }
      ],
      questions: [
        { id: 'vl3-1', type: 'mcq', prompt: '1. How much cooler were green roofs compared to dark bitumen roofs?', options: ['Up to 2°C', 'Up to 4°C', 'Up to 6°C', 'Up to 10°C'], answer: 'Up to 6°C', explanation: 'Liam says green roofs stayed up to 6 degrees cooler.' },
        { id: 'vl3-2', type: 'fill', prompt: '2. Plant species used on green roofs: ________', answer: 'sedum', explanation: 'Green roofs were covered with sedum plants.' },
        { id: 'vl3-3', type: 'mcq', prompt: '3. Why will sensor number four be excluded?', options: ['Battery failure', 'Wind speed skewed readings', 'Rain damage', 'Signal interference'], answer: 'Wind speed skewed readings', explanation: 'Liam explains wind speed skewed two readings near the riverfront.' },
        { id: 'vl3-4', type: 'fill', prompt: '4. City chosen for vertical garden comparison: ________', answer: 'Singapore', explanation: 'Professor Patel recommended comparing with Singapore.' },
        { id: 'vl3-5', type: 'mcq', prompt: '5. What will Maya prepare tonight?', options: ['Methodology slides', 'Thermal heatmaps', 'Literature review', 'Survey forms'], answer: 'Thermal heatmaps', explanation: 'Liam drafts methodology slides while Maya formats the thermal heatmaps.' }
      ]
    },
    {
      part: 4,
      title: 'Part 4: Acoustic Ecology & Whale Communication',
      context: 'Academic University Lecture — Marine Biology Professor',
      durationSec: 230,
      audioLines: [
        { speaker: 'Professor', voicePitch: 0.95, text: 'Today we examine acoustic ecology in deep-ocean environments, focusing specifically on baleen whales.' },
        { speaker: 'Professor', voicePitch: 0.95, text: 'Because sunlight penetrates barely 200 meters below the ocean surface, sound serves as the primary sensory channel for marine mammals.' },
        { speaker: 'Professor', voicePitch: 0.95, text: 'Blue whales emit low-frequency vocalizations below 20 hertz, which can travel over 800 kilometers across deep ocean thermal channels.' },
        { speaker: 'Professor', voicePitch: 0.95, text: 'However, since the 1960s, commercial container shipping has doubled ambient low-frequency ocean noise roughly every decade.' },
        { speaker: 'Professor', voicePitch: 0.95, text: 'This acoustic masking shrinks a whale communication radius by up to 70 percent, forcing animals to either sing louder or alter their migration corridors.' },
        { speaker: 'Professor', voicePitch: 0.95, text: 'Encouragingly, modern quieter propeller designs and voluntary speed reductions to 11 knots near coastal sanctuaries have reduced underwater noise by nearly half.' }
      ],
      questions: [
        { id: 'vl4-1', type: 'fill', prompt: '1. Maximum depth sunlight penetrates effectively: ________ meters', answer: '200', explanation: 'Sunlight penetrates barely 200 meters.' },
        { id: 'vl4-2', type: 'fill', prompt: '2. Blue whale call frequency is below ________ hertz', answer: '20', explanation: 'Vocalizations are below 20 hertz.' },
        { id: 'vl4-3', type: 'mcq', prompt: '3. By how much can shipping noise shrink whale communication radius?', options: ['Up to 30%', 'Up to 50%', 'Up to 70%', 'Up to 90%'], answer: 'Up to 70%', explanation: 'Acoustic masking shrinks communication radius by up to 70 percent.' },
        { id: 'vl4-4', type: 'fill', prompt: '4. Recommended ship speed near coastal sanctuaries: ________ knots', answer: '11', explanation: 'Voluntary speed reductions to 11 knots.' },
        { id: 'vl4-5', type: 'mcq', prompt: '5. What is the main theme of the lecture?', options: ['Whale diet shifts', 'Impact of shipping noise & mitigation', 'Deep sea mining tools', 'Coral reef bleaching'], answer: 'Impact of shipping noise & mitigation', explanation: 'The lecture focuses on acoustic masking from ships and quieter solutions.' }
      ]
    }
  ],
  reading: [
    {
      part: 1,
      title: 'Passage 1: Vellum, Parchment & The Preservation of Knowledge',
      level: 'Academic Reading — Part 1',
      paragraphs: [
        'For more than a millennium before the widespread arrival of paper in Europe, scholars relied on animal membranes—primarily parchment and vellum—to record legal decrees, astronomical charts, and illuminated literature. Although the two terms are often used interchangeably in casual conversation, archivists draw a sharp distinction: parchment typically originates from sheep or goat hides, whereas true vellum is crafted exclusively from the finer, tighter grain of calfskin.',
        'The manufacturing process demanded extraordinary patience and craftsmanship. Raw hides were first soaked in a lime bath for several days to loosen hair follicles and dissolve unwanted fats. Artisans then stretched the wet skin tightly across a wooden frame known as a herse, scraping both surfaces with a crescent-shaped blade called a lunellum. Finally, the sheet was dusted with chalk and rubbed smooth with pumice stone until it could hold iron-gall ink without feathering.',
        'Unlike modern wood-pulp paper, which contains acidic lignin that causes pages to yellow and crumble within a century, properly cured vellum is chemically alkaline and extraordinarily resilient. Manuscripts produced in the ninth century remain supple today, provided they are stored away from rapid fluctuations in relative humidity. Interestingly, because vellum was costly, medieval scribes frequently scraped old ink off existing sheets to write new texts—creating layered documents known as palimpsests, whose erased writings are now recovered through multispectral imaging.'
      ],
      questions: [
        { id: 'vr1-1', type: 'tfng', prompt: '1. Archivists treat parchment and vellum as identical materials.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'FALSE', explanation: 'Paragraph 1 states archivists draw a sharp distinction between them.' },
        { id: 'vr1-2', type: 'tfng', prompt: '2. True vellum is made from calfskin.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'TRUE', explanation: 'Paragraph 1: "true vellum is crafted exclusively from... calfskin."' },
        { id: 'vr1-3', type: 'tfng', prompt: '3. Iron-gall ink was invented in ancient Egypt.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'NOT GIVEN', explanation: 'Iron-gall ink is mentioned, but its geographic origin is not stated.' },
        { id: 'vr1-4', type: 'fill', prompt: '4. Crescent-shaped scraping blade used by artisans: ________', answer: 'lunellum', explanation: 'Paragraph 2 identifies the crescent-shaped blade as a lunellum.' },
        { id: 'vr1-5', type: 'mcq', prompt: '5. What allows scientists to read erased layers on palimpsests?', options: ['Lime baths', 'Multispectral imaging', 'Pumice polishing', 'Acidic lignin'], answer: 'Multispectral imaging', explanation: 'Paragraph 3 notes erased writings are recovered through multispectral imaging.' }
      ]
    },
    {
      part: 2,
      title: 'Passage 2: Chronobiology — Why Timing Governs Human Learning',
      level: 'Academic Reading — Part 2',
      paragraphs: [
        'Every living cell inside the human body operates according to an internal timekeeping network governed by a master clock in the brain called the suprachiasmatic nucleus (SCN). Driven by exposure to morning blue-spectrum daylight, the SCN synchronizes cortisol release, core body temperature, and cognitive alertness across an approximate 24-hour circadian cycle.',
        'Educational neuroscientists studying university cohorts have discovered that memory consolidation depends heavily on alignment between a student’s biological chronotype and their study schedule. While "morning larks" achieve peak analytical accuracy between 9:00 AM and noon, "night owls"—who represent nearly 25 percent of young adults—experience a delayed melatonin offset, meaning forced 8:00 AM exams systematically underestimate their true academic capability.',
        'Moreover, spaced repetition paired with adequate slow-wave sleep outperforms marathon cramming sessions. During deep sleep, newly encoded facts temporarily stored in the hippocampus are replayed and transferred to long-term neocortical networks. Skipping even one night of sleep after studying reduces retention by roughly 40 percent, proving that rest is an active phase of learning rather than lost time.'
      ],
      questions: [
        { id: 'vr2-1', type: 'fill', prompt: '1. Master brain clock abbreviation: ________', answer: 'SCN', explanation: 'Paragraph 1 defines the suprachiasmatic nucleus as SCN.' },
        { id: 'vr2-2', type: 'mcq', prompt: '2. Approximately what share of young adults are "night owls"?', options: ['10%', '25%', '40%', '50%'], answer: '25%', explanation: 'Paragraph 2 states nearly 25 percent of young adults.' },
        { id: 'vr2-3', type: 'tfng', prompt: '3. Early morning exams may unfairly disadvantage night-owl students.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'TRUE', explanation: 'Paragraph 2 confirms forced 8 AM exams underestimate their capability.' },
        { id: 'vr2-4', type: 'tfng', prompt: '4. Slow-wave sleep transfers memories from the neocortex back to the hippocampus.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'FALSE', explanation: 'Paragraph 3 says the transfer goes FROM hippocampus TO neocortical networks.' },
        { id: 'vr2-5', type: 'fill', prompt: '5. Percentage retention drop after skipping one night of sleep: ________ %', answer: '40', explanation: 'Retention drops by roughly 40 percent.' }
      ]
    },
    {
      part: 3,
      title: 'Passage 3: Rewilding Cities — Architecture for Urban Biodiversity',
      level: 'Academic Reading — Part 3',
      paragraphs: [
        'Historically, urban planning treated concrete infrastructure and wildlife habitats as mutually exclusive realms. Parks were curated as ornamental lawns with non-native turfgrass that required heavy irrigation and offered minimal shelter for pollinators. Today, however, a movement known as urban rewilding challenges this paradigm by weaving self-sustaining ecosystems directly into bridges, facades, and stormwater corridors.',
        'Critics initially feared that dense wildflower meadows and wetlands inside megacities would attract pests or appear untidy to residents. Yet sociological surveys conducted in Melbourne and Zurich revealed a striking shift: once municipal planners installed low wooden borders and explanatory plaques—a cue researchers term "orderly frames"—public approval rose above 82 percent. Residents interpreted the spaces not as neglected lots, but as intentional ecological sanctuaries.',
        'The economic dividends are equally compelling. Bioswales—shallow vegetated channels along streets—absorb flash-flood runoff up to three times more effectively than conventional storm drains while filtering heavy metals before water reaches rivers. Far from being a luxury aesthetic, biodiversity infrastructure is emerging as essential climate adaptation engineering.'
      ],
      questions: [
        { id: 'vr3-1', type: 'mcq', prompt: '1. Why did traditional ornamental lawns fail to support pollinators?', options: ['They were too shaded', 'They used non-native turfgrass with minimal shelter', 'They flooded daily', 'They lacked wooden borders'], answer: 'They used non-native turfgrass with minimal shelter', explanation: 'Paragraph 1 notes ornamental lawns offered minimal shelter for pollinators.' },
        { id: 'vr3-2', type: 'fill', prompt: '2. Term used by researchers for wooden borders & plaques around wild meadows: ________ frames', answer: 'orderly', explanation: 'Paragraph 2 calls this cue "orderly frames".' },
        { id: 'vr3-3', type: 'tfng', prompt: '3. Public approval in Melbourne and Zurich exceeded 82% after orderly frames were added.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'TRUE', explanation: 'Paragraph 2 states public approval rose above 82 percent.' },
        { id: 'vr3-4', type: 'tfng', prompt: '4. Bioswales are deeper and narrower than traditional underground pipes.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'NOT GIVEN', explanation: 'Paragraph 3 calls bioswales shallow vegetated channels, without comparing depth/width to pipes.' },
        { id: 'vr3-5', type: 'mcq', prompt: '5. What is the author’s overall tone regarding urban rewilding?', options: ['Skeptical', 'Indifferent', 'Strongly supportive', 'Nostalgic'], answer: 'Strongly supportive', explanation: 'The author calls biodiversity infrastructure "essential climate adaptation engineering."' }
      ]
    }
  ],
  writing: {
    part1: {
      title: 'Task 1 (Academic): Weekly IELTS Study Hours by Modality (2020 vs 2026)',
      prompt: 'The bar chart below compares the average weekly hours spent by IELTS candidates in Uzbekistan across four study modalities in 2020 and 2026. Summarize the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
      minWords: 150,
      timeMinutes: 20,
      chartSvg: `<svg viewBox="0 0 560 240" width="100%" xmlns="http://www.w3.org/2000/svg" style="background:rgba(15,23,42,0.65);border-radius:14px;border:1px solid rgba(255,255,255,0.1);padding:8px">
        <text x="280" y="24" text-anchor="middle" fill="#f8fafc" font-size="13" font-weight="700">Average Weekly IELTS Study Hours (2020 vs 2026)</text>
        <line x1="60" y1="190" x2="520" y2="190" stroke="#475569" stroke-width="1.5"/>
        <line x1="60" y1="50" x2="60" y2="190" stroke="#475569" stroke-width="1.5"/>
        <text x="48" y="194" text-anchor="end" fill="#94a3b8" font-size="11">0h</text>
        <text x="48" y="147" text-anchor="end" fill="#94a3b8" font-size="11">4h</text>
        <text x="48" y="100" text-anchor="end" fill="#94a3b8" font-size="11">8h</text>
        <text x="48" y="55" text-anchor="end" fill="#94a3b8" font-size="11">12h</text>
        <!-- Printed Books: 9h -> 2.5h -->
        <rect x="90" y="85" width="32" height="105" rx="4" fill="#38bdf8"/><text x="106" y="79" text-anchor="middle" fill="#38bdf8" font-size="10">9.0</text>
        <rect x="126" y="161" width="32" height="29" rx="4" fill="#a855f7"/><text x="142" y="155" text-anchor="middle" fill="#c084fc" font-size="10">2.5</text>
        <text x="124" y="210" text-anchor="middle" fill="#cbd5e1" font-size="11">Print Books</text>
        <!-- Classroom: 6h -> 4.5h -->
        <rect x="200" y="120" width="32" height="70" rx="4" fill="#38bdf8"/><text x="216" y="114" text-anchor="middle" fill="#38bdf8" font-size="10">6.0</text>
        <rect x="236" y="137" width="32" height="53" rx="4" fill="#a855f7"/><text x="252" y="131" text-anchor="middle" fill="#c084fc" font-size="10">4.5</text>
        <text x="234" y="210" text-anchor="middle" fill="#cbd5e1" font-size="11">Classroom</text>
        <!-- Video Lessons: 3.5h -> 6.5h -->
        <rect x="310" y="149" width="32" height="41" rx="4" fill="#38bdf8"/><text x="326" y="143" text-anchor="middle" fill="#38bdf8" font-size="10">3.5</text>
        <rect x="346" y="114" width="32" height="76" rx="4" fill="#a855f7"/><text x="362" y="108" text-anchor="middle" fill="#c084fc" font-size="10">6.5</text>
        <text x="344" y="210" text-anchor="middle" fill="#cbd5e1" font-size="11">Video Apps</text>
        <!-- AI Mock Platforms: 1h -> 10.5h -->
        <rect x="420" y="178" width="32" height="12" rx="4" fill="#38bdf8"/><text x="436" y="172" text-anchor="middle" fill="#38bdf8" font-size="10">1.0</text>
        <rect x="456" y="67" width="32" height="123" rx="4" fill="#a855f7"/><text x="472" y="61" text-anchor="middle" fill="#c084fc" font-size="10">10.5</text>
        <text x="454" y="210" text-anchor="middle" fill="#cbd5e1" font-size="11">AI Platforms</text>
        <rect x="190" y="224" width="12" height="10" rx="2" fill="#38bdf8"/><text x="206" y="233" fill="#cbd5e1" font-size="10">2020</text>
        <rect x="275" y="224" width="12" height="10" rx="2" fill="#a855f7"/><text x="291" y="233" fill="#cbd5e1" font-size="10">2026</text>
      </svg>`,
      tips: ['Overviewda eng katta o\'sish (AI Platforms) va eng katta pasayishni (Print Books) albatta ko\'rsating.', 'Comparatives & Superlatives ishlating: surged tenfold, declined sharply, overtook.'],
      modelAnswer: `The bar chart illustrates shifts in the average number of weekly hours IELTS candidates in Uzbekistan dedicated to four study methods between 2020 and 2026.\n\nOverall, study habits underwent a dramatic digital transformation. While printed textbooks dominated preparation in 2020, AI-powered mock platforms became by far the most popular modality by 2026, alongside a notable rise in video apps.\n\nSpecifically, reliance on printed books plummeted from a peak of 9.0 hours per week in 2020 to merely 2.5 hours in 2026. Similarly, traditional classroom attendance experienced a moderate decline from 6.0 hours to 4.5 hours.\n\nConversely, digital resources expanded rapidly. Weekly hours spent on video lessons nearly doubled, rising from 3.5 hours to 6.5 hours. Most strikingly, time invested in AI mock platforms surged more than tenfold, climbing from just 1.0 hour in 2020 to 10.5 hours in 2026, surpassing all other preparation methods combined.`
    },
    part2: {
      title: 'Task 2 (Essay): AI Tutors vs Human Teachers in Language Education',
      prompt: 'Some educators believe artificial intelligence tools will soon replace human language teachers, while others argue human mentorship remains irreplaceable. Discuss both views and give your own opinion. Write at least 250 words.',
      minWords: 250,
      timeMinutes: 40,
      tips: ['4 ta aniq paragraf yozing: Introduction, View 1 (AI benefits), View 2 + Opinion (Human teachers), Conclusion.', 'C1/C2 akademik iboralar: pedagogical empathy, instant diagnostic feedback, nuanced cultural context.'],
      modelAnswer: `The rapid integration of artificial intelligence into education has sparked debate over whether automated tutors could eventually render human language instructors obsolete. While AI systems offer unprecedented efficiency and personalization, I strongly believe they should complement rather than replace human teachers.\n\nProponents of AI-driven instruction emphasize its scalability and immediate diagnostic power. Modern language models can evaluate essays, transcribe spoken responses, and pinpoint grammatical inaccuracies within seconds—a pace impossible for overworked classroom teachers. Furthermore, adaptive software provides round-the-clock practice at a fraction of traditional tuition costs, democratizing access to high-quality IELTS preparation for students in remote regions.\n\nNevertheless, human educators fulfill cognitive and emotional functions that algorithms cannot replicate. Language acquisition is inherently social; learners require authentic interpersonal rapport, cultural nuance, and motivational encouragement when overcoming speaking anxiety. A seasoned teacher can interpret subtle facial hesitation or tailor an explanation to a student’s unique psychological needs, fostering resilience and critical thinking beyond mechanical test-taking.\n\nIn conclusion, although artificial intelligence excels at repetitive drilling and instant band-score analytics, it lacks the empathy and real-world communicative spontaneity of a human mentor. The optimal future for language education therefore lies in a hybrid model where AI handles routine assessment while teachers inspire meaningful mastery.`
    }
  },
  speaking: {
    part1: {
      title: 'Part 1: Introduction & Daily Routines (4–5 mins)',
      questions: [
        'Where is your hometown, and what makes it special to visitors?',
        'Do you prefer studying early in the morning or late at night? Why?',
        'How often do you read books or articles in English outside of exam prep?',
        'Has technology changed the way you communicate with friends in recent years?'
      ]
    },
    part2: {
      title: 'Part 2: Cue Card (1 min prep + 2 min talk)',
      topic: 'Describe a skill you learned recently that significantly improved your daily life or studies.',
      bullets: [
        'what the skill is and when you started learning it',
        'how you practiced or mastered it',
        'what challenges you faced along the way',
        'and explain why this skill has been valuable to you.'
      ]
    },
    part3: {
      title: 'Part 3: Two-Way Discussion (4–5 mins)',
      questions: [
        'Why do some adults find it harder to learn new practical skills than teenagers?',
        'In what ways can governments encourage lifelong learning among working professionals?',
        'Do you think digital certificates will eventually replace traditional university degrees?'
      ]
    },
    samplePhrases: [
      'To be completely candid, what really sets my hometown apart is...',
      'From a long-term perspective, acquiring that habit acted as a catalyst for...',
      'It is worth drawing a distinction between short-term memorization and genuine fluency.'
    ]
  }
};
