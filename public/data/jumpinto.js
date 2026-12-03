window.NF_MATERIALS = window.NF_MATERIALS || {};

window.NF_MATERIALS.jumpinto = {
  id: 'jumpinto',
  name: 'JumpInto Materials',
  tagline: 'JumpInto uslubidagi Cambridge darajasidagi mock testlar + Shadowing studiyasi',
  badgeColor: '#10b981',
  listening: [
    {
      part: 1,
      title: 'Part 1: Hotel Conference Room Booking Inquiry',
      context: 'Transactional Telephone Call — Coordinator & Hotel Manager',
      durationSec: 175,
      audioLines: [
        { speaker: 'Manager', voicePitch: 0.94, text: 'Grand Meridian Hotel, Conference Desk. How may I assist you?' },
        { speaker: 'Sophia', voicePitch: 1.16, text: 'Hello, my name is Sophia Vance from Horizon Tech. We need to reserve a meeting hall for our annual developer summit.' },
        { speaker: 'Manager', voicePitch: 0.94, text: 'Certainly, Ms. Vance. What date are you looking at, and how many attendees do you expect?' },
        { speaker: 'Sophia', voicePitch: 1.16, text: 'We are aiming for the 14th of November, for roughly 85 participants.' },
        { speaker: 'Manager', voicePitch: 0.94, text: 'Our Cedar Hall fits up to 100 guests comfortably. The full-day rental is 720 dollars, which includes dual 4K projectors and high-speed fiber Wi-Fi.' },
        { speaker: 'Sophia', voicePitch: 1.16, text: 'Does that include coffee breaks or lunch catering?' },
        { speaker: 'Manager', voicePitch: 0.94, text: 'Morning coffee and pastries are included, while a buffet lunch costs an extra 22 dollars per person. Also, please note there is a 150-dollar refundable deposit due seven days prior.' },
        { speaker: 'Sophia', voicePitch: 1.16, text: 'Understood. Could you send the invoice to events@horizontech.io? Oh, and please reserve 12 vegetarian meals.' }
      ],
      questions: [
        { id: 'jl1-1', type: 'fill', prompt: '1. Event date: 14th of ________', answer: 'November', explanation: 'Sophia says: "We are aiming for the 14th of November."' },
        { id: 'jl1-2', type: 'fill', prompt: '2. Expected number of participants: ________', answer: '85', explanation: 'She expects roughly 85 participants.' },
        { id: 'jl1-3', type: 'mcq', prompt: '3. Which room is recommended?', options: ['Oak Suite', 'Cedar Hall', 'Meridian Lounge', 'Maple Studio'], answer: 'Cedar Hall', explanation: 'The manager suggests Cedar Hall (capacity 100).' },
        { id: 'jl1-4', type: 'fill', prompt: '4. Extra cost per person for buffet lunch: $________', answer: '22', explanation: 'Buffet lunch costs an extra 22 dollars per person.' },
        { id: 'jl1-5', type: 'fill', prompt: '5. Special meal requests: 12 ________ meals', answer: 'vegetarian', explanation: 'Sophia asks to reserve 12 vegetarian meals.' }
      ]
    },
    {
      part: 2,
      title: 'Part 2: Historic Railway Museum Audio Guide',
      context: 'Museum Briefing — Curator',
      durationSec: 185,
      audioLines: [
        { speaker: 'Curator', voicePitch: 1.02, text: 'Welcome to the Central Heritage Railway Museum, housed inside the restored 1894 Victorian terminal.' },
        { speaker: 'Curator', voicePitch: 1.02, text: 'Our centerpiece in Platform One is the Silver Comet steam locomotive, famous for completing its maiden cross-country journey in 1936.' },
        { speaker: 'Curator', voicePitch: 1.02, text: 'Families with children should not miss the Interactive Signal Box on the mezzanine floor, where visitors can test authentic mechanical levers.' },
        { speaker: 'Curator', voicePitch: 1.02, text: 'Please note that the Dining Car Cafe is temporarily closed for roof restoration until next Monday, so snacks are available at the West Courtyard kiosk.' },
        { speaker: 'Curator', voicePitch: 1.02, text: 'Free 20-minute miniature train rides depart every hour on the half-hour from the South Lawn.' }
      ],
      questions: [
        { id: 'jl2-1', type: 'fill', prompt: '1. Museum building constructed in: ________', answer: '1894', explanation: 'Housed inside the restored 1894 Victorian terminal.' },
        { id: 'jl2-2', type: 'fill', prompt: '2. Famous locomotive name: Silver ________', answer: 'Comet', explanation: 'Named the Silver Comet steam locomotive.' },
        { id: 'jl2-3', type: 'mcq', prompt: '3. Where can visitors try mechanical signal levers?', options: ['Platform One', 'Mezzanine floor', 'West Courtyard', 'South Lawn'], answer: 'Mezzanine floor', explanation: 'Interactive Signal Box is on the mezzanine floor.' },
        { id: 'jl2-4', type: 'mcq', prompt: '4. Why is the Dining Car Cafe closed?', options: ['Staff holiday', 'Roof restoration', 'Private event', 'Plumbing upgrade'], answer: 'Roof restoration', explanation: 'Closed for roof restoration until next Monday.' },
        { id: 'jl2-5', type: 'fill', prompt: '5. Miniature train ride duration: ________ minutes', answer: '20', explanation: 'Free 20-minute miniature train rides.' }
      ]
    },
    {
      part: 3,
      title: 'Part 3: Designing a Sustainable Packaging Prototype',
      context: 'Tutorial Feedback — Engineering Students (Noah & Priya)',
      durationSec: 205,
      audioLines: [
        { speaker: 'Priya', voicePitch: 1.15, text: 'Noah, our seaweed-film packaging passed the tensile strength test, though it absorbs moisture too quickly in humid warehouses.' },
        { speaker: 'Noah', voicePitch: 0.91, text: 'Right. If we coat the outer layer with beeswax emulsion, water resistance improves by 65 percent without losing compostability.' },
        { speaker: 'Priya', voicePitch: 1.15, text: 'Beeswax works, but what about vegans or industrial cost? Carnauba plant wax might be cheaper and completely plant-based.' },
        { speaker: 'Noah', voicePitch: 0.91, text: 'Smart point. Let us run a five-day soil decomposition trial comparing both coatings before presenting to the enterprise panel.' },
        { speaker: 'Priya', voicePitch: 1.15, text: 'I will order the carnauba samples today, and let us double-check the labeling rules for home-compostable certification.' }
      ],
      questions: [
        { id: 'jl3-1', type: 'fill', prompt: '1. Base material of the packaging film: ________', answer: 'seaweed', explanation: 'Priya refers to their seaweed-film packaging.' },
        { id: 'jl3-2', type: 'mcq', prompt: '2. What weakness did the prototype initially show?', options: ['Low tensile strength', 'Absorbs moisture too quickly', 'Tears when printed', 'High melting point'], answer: 'Absorbs moisture too quickly', explanation: 'It absorbed moisture too quickly in humid warehouses.' },
        { id: 'jl3-3', type: 'fill', prompt: '3. Plant-based wax alternative suggested by Priya: ________', answer: 'carnauba', explanation: 'Priya suggests carnauba plant wax.' },
        { id: 'jl3-4', type: 'fill', prompt: '4. Duration of soil decomposition trial: ________ days', answer: 'five', explanation: 'Noah suggests a five-day soil decomposition trial.' },
        { id: 'jl3-5', type: 'mcq', prompt: '5. Who will they present their findings to?', options: ['Local supermarkets', 'Enterprise panel', 'City council', 'Chemistry department'], answer: 'Enterprise panel', explanation: 'Before presenting to the enterprise panel.' }
      ]
    },
    {
      part: 4,
      title: 'Part 4: The Rise of Autonomous Micro-Grids in Rural Communities',
      context: 'Academic Lecture — Renewable Energy Systems',
      durationSec: 225,
      audioLines: [
        { speaker: 'Lecturer', voicePitch: 0.96, text: 'Over the past decade, decentralized micro-grids have revolutionized rural electrification in mountainous and island regions.' },
        { speaker: 'Lecturer', voicePitch: 0.96, text: 'Unlike sprawling national grids vulnerable to storm damage along hundred-kilometer transmission lines, a micro-grid generates and stores power locally.' },
        { speaker: 'Lecturer', voicePitch: 0.96, text: 'Modern installations combine rooftop solar panels with lithium-iron-phosphate batteries, valued for thermal stability and lifespans exceeding 4,000 charge cycles.' },
        { speaker: 'Lecturer', voicePitch: 0.96, text: 'Crucially, artificial intelligence controllers forecast cloud cover every 15 minutes, automatically shifting irrigation pumps to peak solar hours.' },
        { speaker: 'Lecturer', voicePitch: 0.96, text: 'In pilot villages across Nepal and Kenya, reliable cold-storage micro-grids cut post-harvest dairy spoilage by 58 percent within two years.' }
      ],
      questions: [
        { id: 'jl4-1', type: 'mcq', prompt: '1. Why are national grids vulnerable in remote areas?', options: ['High electricity taxes', 'Storm damage along long lines', 'Lack of trained mechanics', 'Outdated meters'], answer: 'Storm damage along long lines', explanation: 'Vulnerable to storm damage along hundred-kilometer transmission lines.' },
        { id: 'jl4-2', type: 'fill', prompt: '2. Battery lifespan exceeds ________ charge cycles', answer: '4000', explanation: 'Lifespans exceeding 4,000 charge cycles.' },
        { id: 'jl4-3', type: 'fill', prompt: '3. AI controllers forecast cloud cover every ________ minutes', answer: '15', explanation: 'Forecast cloud cover every 15 minutes.' },
        { id: 'jl4-4', type: 'fill', prompt: '4. Dairy spoilage drop in Nepal & Kenya pilots: ________ %', answer: '58', explanation: 'Cut post-harvest dairy spoilage by 58 percent.' },
        { id: 'jl4-5', type: 'mcq', prompt: '5. Which appliances do AI controllers shift to peak solar hours?', options: ['Streetlights', 'Irrigation pumps', 'Electric buses', 'School heaters'], answer: 'Irrigation pumps', explanation: 'Automatically shifting irrigation pumps to peak solar hours.' }
      ]
    }
  ],
  reading: [
    {
      part: 1,
      title: 'Passage 1: How Polynesians Navigated the Pacific Without Instruments',
      level: 'Academic Reading — Part 1',
      paragraphs: [
        'Long before European mariners ventured out of sight of land with magnetic compasses and sextants, Polynesian wayfinders systematically settled an oceanic triangle stretching from Hawaii to New Zealand and Easter Island. Far from accidental drifting—a dismissive theory popularized in the mid-twentieth century—modern experimental voyages have proven that ancient navigators relied on a rigorous empirical science passed down orally.',
        'At the heart of non-instrument wayfinding is the "star compass," a mental map dividing the horizon into 32 named houses where specific stars rise and set. Because stars shift slowly across the night sky, navigators memorized rising paths near the horizon before tracking higher stars or relying on ocean swell patterns during overcast nights. Experienced wayfinders could feel up to four distinct wave swells bouncing off distant atolls by lying flat on the canoe hull.',
        'In 1976, the traditional double-hulled canoe Hokulea sailed over 4,000 kilometers from Hawaii to Tahiti guided solely by Micronesian master navigator Mau Piailug without a single Western instrument. That milestone sparked a cultural renaissance across the Pacific, demonstrating that indigenous environmental literacy rivaled—and in open-ocean swell reading, surpassed—early modern European navigation.'
      ],
      questions: [
        { id: 'jr1-1', type: 'tfng', prompt: '1. Mid-20th-century theorists once claimed Polynesians settled islands purely by accident.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'TRUE', explanation: 'Paragraph 1 mentions the dismissive "accidental drifting" theory popularized in the mid-20th century.' },
        { id: 'jr1-2', type: 'fill', prompt: '2. Number of horizon divisions in the star compass: ________', answer: '32', explanation: 'Paragraph 2: dividing the horizon into 32 named houses.' },
        { id: 'jr1-3', type: 'tfng', prompt: '3. Navigators could detect distant atolls through wave swell patterns on cloudy nights.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'TRUE', explanation: 'Paragraph 2 describes feeling wave swells bouncing off distant atolls.' },
        { id: 'jr1-4', type: 'fill', prompt: '4. Name of the 1976 traditional canoe: ________', answer: 'Hokulea', explanation: 'Paragraph 3 names the double-hulled canoe Hokulea.' },
        { id: 'jr1-5', type: 'tfng', prompt: '5. Mau Piailug taught navigation classes in New Zealand after 1976.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'NOT GIVEN', explanation: 'While a cultural renaissance is noted, teaching specifically in New Zealand is not stated.' }
      ]
    },
    {
      part: 2,
      title: 'Passage 2: The Paradox of Choice in Digital Marketplaces',
      level: 'Academic Reading — Part 2',
      paragraphs: [
        'Classical economic theory assumes that expanding consumer choice invariably increases human welfare: the more options available, the higher the probability of finding an exact match for one’s preferences. However, behavioral psychologist Barry Schwartz and subsequent e-commerce researchers have demonstrated that beyond a modest threshold, excessive choice triggers cognitive overload and decision paralysis.',
        'In a celebrated field experiment involving gourmet jam tasting tables, shoppers confronted with 24 varieties stopped to sample more frequently than those shown only 6 varieties. Yet when it came time to purchase, 30 percent of shoppers at the 6-jam display bought a jar, compared with a mere 3 percent at the 24-jam display. Facing too many near-identical alternatives amplified fear of making a suboptimal choice, leading buyers to walk away empty-handed.',
        'Modern streaming platforms and online education portals counteract this friction through curated personalization—highlighting three "recommended for you" tracks rather than displaying thousands of raw titles at once. When choice architecture balances autonomy with smart filtering, user satisfaction and completion rates climb substantially.'
      ],
      questions: [
        { id: 'jr2-1', type: 'tfng', prompt: '1. Classical economics predicts that more options always benefit consumers.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'TRUE', explanation: 'Paragraph 1: Classical economic theory assumes expanding choice invariably increases welfare.' },
        { id: 'jr2-2', type: 'mcq', prompt: '2. What percentage of shoppers actually bought jam from the 24-variety table?', options: ['3%', '6%', '24%', '30%'], answer: '3%', explanation: 'Only 3 percent purchased at the 24-jam display.' },
        { id: 'jr2-3', type: 'tfng', prompt: '3. Fewer shoppers stopped to sample at the 24-jam display than at the 6-jam display.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'FALSE', explanation: 'Shoppers stopped to sample MORE frequently at the 24-jam table.' },
        { id: 'jr2-4', type: 'fill', prompt: '4. Psychological term for freezing when given too many options: decision ________', answer: 'paralysis', explanation: 'Paragraph 1: cognitive overload and decision paralysis.' },
        { id: 'jr2-5', type: 'mcq', prompt: '5. How do modern platforms reduce choice friction?', options: ['Removing search bars', 'Curated personalization', 'Raising subscription prices', 'Hiding user reviews'], answer: 'Curated personalization', explanation: 'Paragraph 3 highlights curated personalization and smart filtering.' }
      ]
    },
    {
      part: 3,
      title: 'Passage 3: Mycorrhizal Networks — The Underground Economy of Forests',
      level: 'Academic Reading — Part 3',
      paragraphs: [
        'Beneath the forest floor lies a microscopic biological marketplace invisible to casual hikers. Over 90 percent of land plants form symbiotic partnerships with mycorrhizal fungi, whose thread-like hyphae wrap around or penetrate tree roots. In exchange for carbon-rich sugars synthesized by tree leaves through photosynthesis, the fungi mine scarce phosphorus, nitrogen, and water from mineral soil particles unreachable by thicker plant roots.',
        'Using carbon-isotope tracing, forest ecologists have observed mature "hub trees" transferring modest amounts of carbon across fungal conduits to shaded seedlings struggling in the understory. Nevertheless, prominent researchers caution against overly anthropomorphic metaphors such as "talking trees." Rather than deliberate altruism, much of this nutrient flow follows source-sink physics, moving passively from resource-abundant canopies toward nutrient-starved roots.',
        'Understanding this fungal infrastructure carries vital forestry implications. Clear-cutting entire woodlands severs underground fungal networks, slowing sapling survival by years. By preserving scattered veteran trees during selective harvesting, foresters keep the living mycorrhizal web intact, accelerating natural regeneration without chemical fertilizers.'
      ],
      questions: [
        { id: 'jr3-1', type: 'fill', prompt: '1. Percentage of land plants forming partnerships with mycorrhizal fungi: over ________ %', answer: '90', explanation: 'Paragraph 1: Over 90 percent of land plants.' },
        { id: 'jr3-2', type: 'mcq', prompt: '2. What do trees supply to the fungi in return for soil minerals?', options: ['Phosphorus', 'Carbon-rich sugars', 'Nitrogen gas', 'Heavy metals'], answer: 'Carbon-rich sugars', explanation: 'Trees supply carbon-rich sugars via photosynthesis.' },
        { id: 'jr3-3', type: 'tfng', prompt: '3. All scientists agree that hub trees consciously decide to help seedlings out of altruism.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: 'FALSE', explanation: 'Paragraph 2 notes researchers caution against altruism metaphors and cite source-sink physics.' },
        { id: 'jr3-4', type: 'fill', prompt: '4. Technique used to trace carbon movement underground: carbon-________ tracing', answer: 'isotope', explanation: 'Paragraph 2 mentions carbon-isotope tracing.' },
        { id: 'jr3-5', type: 'mcq', prompt: '5. Why should foresters preserve scattered veteran trees?', options: ['To block windstorms', 'To keep the mycorrhizal web intact', 'To attract tourists', 'To prevent soil freezing'], answer: 'To keep the mycorrhizal web intact', explanation: 'Paragraph 3: keeps the living mycorrhizal web intact, accelerating regeneration.' }
      ]
    }
  ],
  writing: {
    part1: {
      title: 'Task 1 (Academic): Global Renewable Electricity Share by Source (2015–2026)',
      prompt: 'The line chart shows the percentage of global electricity generated from Solar, Wind, and Hydropower between 2015 and 2026. Summarize the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
      minWords: 150,
      timeMinutes: 20,
      chartSvg: `<svg viewBox="0 0 560 240" width="100%" xmlns="http://www.w3.org/2000/svg" style="background:rgba(15,23,42,0.65);border-radius:14px;border:1px solid rgba(255,255,255,0.1);padding:8px">
        <text x="280" y="24" text-anchor="middle" fill="#f8fafc" font-size="13" font-weight="700">Renewable Electricity Generation Share (2015–2026)</text>
        <line x1="60" y1="190" x2="510" y2="190" stroke="#475569" stroke-width="1.5"/>
        <line x1="60" y1="50" x2="60" y2="190" stroke="#475569" stroke-width="1.5"/>
        <text x="48" y="194" text-anchor="end" fill="#94a3b8" font-size="11">0%</text>
        <text x="48" y="143" text-anchor="end" fill="#94a3b8" font-size="11">10%</text>
        <text x="48" y="93" text-anchor="end" fill="#94a3b8" font-size="11">20%</text>
        <text x="48" y="55" text-anchor="end" fill="#94a3b8" font-size="11">28%</text>
        <!-- X Labels -->
        <text x="90" y="208" text-anchor="middle" fill="#cbd5e1" font-size="11">2015</text>
        <text x="225" y="208" text-anchor="middle" fill="#cbd5e1" font-size="11">2019</text>
        <text x="360" y="208" text-anchor="middle" fill="#cbd5e1" font-size="11">2023</text>
        <text x="490" y="208" text-anchor="middle" fill="#cbd5e1" font-size="11">2026</text>
        <!-- Hydro (steady ~16% to 15%) -->
        <polyline fill="none" stroke="#38bdf8" stroke-width="3" points="90,110 225,112 360,115 490,115"/>
        <circle cx="90" cy="110" r="4" fill="#38bdf8"/><circle cx="490" cy="115" r="4" fill="#38bdf8"/>
        <!-- Wind (3.5% -> 6% -> 9% -> 13%) -->
        <polyline fill="none" stroke="#10b981" stroke-width="3" points="90,172 225,160 360,145 490,125"/>
        <circle cx="90" cy="172" r="4" fill="#10b981"/><circle cx="490" cy="125" r="4" fill="#10b981"/>
        <!-- Solar (1% -> 3% -> 11% -> 24%) -->
        <polyline fill="none" stroke="#fbbf24" stroke-width="3.5" points="90,185 225,175 360,135 490,70"/>
        <circle cx="90" cy="185" r="4.5" fill="#fbbf24"/><circle cx="490" cy="70" r="4.5" fill="#fbbf24"/>
        <!-- Legend -->
        <circle cx="145" cy="228" r="5" fill="#fbbf24"/><text x="155" y="232" fill="#cbd5e1" font-size="10">Solar (1% → 24%)</text>
        <circle cx="270" cy="228" r="5" fill="#38bdf8"/><text x="280" y="232" fill="#cbd5e1" font-size="10">Hydro (16% → 15%)</text>
        <circle cx="395" cy="228" r="5" fill="#10b981"/><text x="405" y="232" fill="#cbd5e1" font-size="10">Wind (3.5% → 13%)</text>
      </svg>`,
      tips: ['Solar eng tez o\'sib, Hydrodan o\'tib ketgan nuqtani (2023–2026) aniq yozing.', 'Hydropower barqaror (plateaued around 15–16%) qolganini ta\'kidlang.'],
      modelAnswer: `The line graph compares the proportion of global electricity generated by solar, wind, and hydropower from 2015 to 2026.\n\nOverall, while hydropower remained relatively stable throughout the period, both solar and wind energy expanded substantially, with solar overtaking hydropower to become the leading renewable source by 2026.\n\nIn 2015, hydropower accounted for 16% of global electricity, far ahead of wind at 3.5% and solar at merely 1%. Over the subsequent decade, hydropower plateaued, fluctuating narrowly before settling at 15% in 2026.\n\nBy contrast, solar power experienced exponential growth, climbing modestly to 3% in 2019 before accelerating sharply to 11% in 2023 and reaching 24% by 2026. Wind generation followed a steadier upward trajectory, nearly quadrupling from 3.5% in 2015 to 13% at the end of the timeframe, narrowing the gap with hydropower.`
    },
    part2: {
      title: 'Task 2 (Essay): Remote Work & Urban Traffic Congestion',
      prompt: 'With remote work becoming widespread, fewer employees commute daily to city centers. To what extent do the advantages of this trend outweigh the disadvantages? Write at least 250 words.',
      minWords: 250,
      timeMinutes: 40,
      tips: ['Aniq pozitsiya oling ("advantages significantly outweigh disadvantages").', 'Iqtisodiyot, transport, ekologik foyda va ijtimoiy izolyatsiya xavfini balanslang.'],
      modelAnswer: `The normalization of telecommuting has reshaped metropolitan life by sharply reducing daily peak-hour commutes. Although diminished foot traffic creates challenges for central business districts, I believe the environmental, economic, and personal benefits of remote work substantially outweigh its drawbacks.\n\nOn the downside, fewer commuters can negatively impact city-center service economies. Cafes, public transit operators, and commercial landlords face lower revenues when office towers remain half-empty. Additionally, prolonged home-based work may weaken spontaneous team collaboration and blur boundaries between professional responsibilities and domestic rest.\n\nNevertheless, the societal gains are transformative. Reduced commuter volumes alleviate severe road congestion and slash greenhouse gas emissions from private vehicles. For employees, reclaiming two hours daily previously lost in traffic enables healthier routines, stronger family engagement, and geographical flexibility—allowing talented professionals to thrive without relocating to overpriced megacities.\n\nIn summary, while urban retail sectors must adapt to decentralized work patterns, the dramatic reductions in air pollution, commuting stress, and housing pressure represent an overwhelming net gain for modern society.`
    }
  },
  speaking: {
    part1: {
      title: 'Part 1: Work, Study & Free Time (4–5 mins)',
      questions: [
        'Are you currently working or studying, and what do you enjoy most about it?',
        'What kind of weather makes you feel most energetic?',
        'Do you prefer spending weekends outdoors or relaxing at home?',
        'Have you ever tried learning a language through podcasts or videos?'
      ]
    },
    part2: {
      title: 'Part 2: Cue Card (1 min prep + 2 min talk)',
      topic: 'Describe an inspiring place in nature or a city park you visited recently.',
      bullets: [
        'where this place is located',
        'who you went there with',
        'what activities you did there',
        'and explain why you found it memorable.'
      ]
    },
    part3: {
      title: 'Part 3: Abstract Analysis (4–5 mins)',
      questions: [
        'Why is preserving green spaces inside rapidly growing cities becoming more urgent?',
        'How does eco-tourism benefit or harm fragile natural environments?',
        'Should governments charge entrance fees to national parks to fund conservation?'
      ]
    },
    samplePhrases: [
      'What struck me immediately about the atmosphere was...',
      'On a broader societal level, green corridors serve as the lungs of a metropolis.',
      'Striking a balance between economic development and ecological preservation is paramount.'
    ],
    shadowingClips: [
      {
        id: 'sh-1',
        title: 'Band 8.5 Shadowing: Explaining Urban Sustainability',
        text: 'What makes urban sustainability genuinely compelling is not merely planting more trees, but redesigning transit so citizens naturally prefer walking.',
        focus: 'Intonation & word linking ("not merely", "naturally prefer")'
      },
      {
        id: 'sh-2',
        title: 'Band 9.0 Shadowing: Expressing Balanced Contrast',
        text: 'While technological automation undeniably accelerates routine workflows, human creativity remains the decisive factor behind breakthrough innovation.',
        focus: 'Clause stress & academic rhythm ("undeniably accelerates", "decisive factor")'
      }
    ]
  }
};
