import { createRng } from "@/lib/utils";
import type { MockQuestion } from "@/types";

type Q = [topic: string, difficulty: MockQuestion["difficulty"], text: string, options: string[], correct: number, explanation: string];

const BANK: Record<string, Q[]> = {
  Science: [
    ["Microorganisms", "Easy", "Which microorganism is used to make curd from milk?", ["Yeast", "Lactobacillus", "Rhizobium", "Penicillium"], 1, "Lactobacillus bacteria convert lactose into lactic acid, which sets milk into curd."],
    ["Microorganisms", "Medium", "Rhizobium bacteria help plants by:", ["Producing antibiotics", "Fixing atmospheric nitrogen", "Decomposing leaves", "Causing disease"], 1, "Rhizobium lives in root nodules of legumes and fixes atmospheric nitrogen."],
    ["Combustion and Flame", "Easy", "The hottest zone of a candle flame is the:", ["Innermost zone", "Middle zone", "Outermost zone", "Wick"], 2, "The outer (non-luminous) zone undergoes complete combustion and is the hottest."],
    ["Combustion and Flame", "Medium", "Ignition temperature is the:", ["Temperature at which a substance melts", "Lowest temperature at which a substance catches fire", "Temperature of a flame", "Boiling point of a fuel"], 1, "It is the minimum temperature at which a substance starts burning."],
    ["Force and Pressure", "Easy", "Pressure is defined as:", ["Force × Area", "Force / Area", "Area / Force", "Mass × Acceleration"], 1, "Pressure = Force acting per unit area."],
    ["Force and Pressure", "Hard", "A force of 200 N acts on an area of 0.5 m². The pressure is:", ["100 Pa", "400 Pa", "200 Pa", "250 Pa"], 1, "P = F/A = 200 / 0.5 = 400 Pa."],
    ["Friction", "Easy", "Which of these reduces friction?", ["Sandpaper", "Ball bearings", "Treaded tyres", "Rough surfaces"], 1, "Ball bearings convert sliding friction into much smaller rolling friction."],
    ["Friction", "Medium", "Fluid friction is also called:", ["Static friction", "Drag", "Rolling friction", "Inertia"], 1, "Friction exerted by fluids (liquids and gases) is called drag."],
    ["Sound", "Easy", "Sound cannot travel through:", ["Water", "Steel", "Vacuum", "Air"], 2, "Sound needs a medium; it cannot travel through a vacuum."],
    ["Sound", "Medium", "The audible range of frequencies for humans is about:", ["2 Hz–2,000 Hz", "20 Hz–20,000 Hz", "200 Hz–200,000 Hz", "0.2 Hz–20 Hz"], 1, "Humans hear roughly 20 Hz to 20 kHz."],
    ["Cell – Structure and Functions", "Easy", "The control centre of the cell is the:", ["Cytoplasm", "Nucleus", "Cell membrane", "Vacuole"], 1, "The nucleus contains genetic material and controls cell activities."],
    ["Cell – Structure and Functions", "Medium", "Which structure is found in plant cells but NOT in animal cells?", ["Mitochondria", "Cell wall", "Nucleus", "Cell membrane"], 1, "Plant cells have a rigid cellulose cell wall; animal cells do not."],
    ["Light", "Medium", "The angle of incidence equals the angle of reflection. This is the:", ["Law of refraction", "First law of reflection", "Second law of reflection", "Snell's law"], 2, "The second law of reflection states ∠i = ∠r."],
    ["Coal and Petroleum", "Easy", "Which of these is an exhaustible natural resource?", ["Sunlight", "Air", "Coal", "Wind"], 2, "Coal forms over millions of years and will run out."],
  ],
  English: [
    ["Grammar: Reported Speech", "Easy", "Choose the reported form: He said, \"I am tired.\"", ["He said that he is tired.", "He said that he was tired.", "He said that I was tired.", "He says he was tired."], 1, "Present tense changes to past tense in reported speech."],
    ["Grammar: Reported Speech", "Medium", "Change to reported speech: She asked, \"Where do you live?\"", ["She asked where did I live.", "She asked where I lived.", "She asked where do I live.", "She asked me where I live?"], 1, "Questions become statements in word order; tense shifts back."],
    ["Grammar: Reported Speech", "Hard", "\"Let's go to the market,\" said Ravi. The correct reported form is:", ["Ravi said let's go to the market.", "Ravi suggested that they should go to the market.", "Ravi told to go to the market.", "Ravi asked that we go market."], 1, "'Let's' is reported with 'suggested that … should'."],
    ["Vocabulary", "Easy", "The synonym of 'benevolent' is:", ["Cruel", "Kind", "Lazy", "Proud"], 1, "Benevolent means well-meaning and kindly."],
    ["Vocabulary", "Medium", "The antonym of 'scarce' is:", ["Rare", "Plentiful", "Little", "Short"], 1, "Scarce means insufficient; plentiful is its opposite."],
    ["The Tsunami", "Medium", "In 'The Tsunami', which animals sensed the disaster early?", ["Dogs and cats", "Elephants and flamingos", "Cows and goats", "Parrots and crows"], 1, "Elephants fled to higher ground and flamingos left their breeding area."],
    ["Glimpses of the Past", "Medium", "'Glimpses of the Past' is presented mainly through:", ["A diary", "A comic strip", "Letters", "A play"], 1, "The chapter uses a comic-strip format to depict history from 1757–1857."],
    ["Writing: Formal Letters", "Easy", "A formal letter ends with:", ["Lots of love", "Yours faithfully / sincerely", "Bye", "Cheers"], 1, "Formal letters close with 'Yours faithfully' or 'Yours sincerely'."],
    ["Grammar: Tenses", "Easy", "Choose the correct option: She ___ to school every day.", ["go", "goes", "going", "gone"], 1, "Third-person singular in the simple present takes -s/-es."],
    ["Grammar: Tenses", "Medium", "By next year, they ___ the bridge.", ["will complete", "will have completed", "completed", "have completed"], 1, "The future perfect describes an action completed before a future time."],
  ],
  "Social Studies": [
    ["Resources", "Easy", "Which of these is a renewable resource?", ["Coal", "Petroleum", "Solar energy", "Natural gas"], 2, "Solar energy is replenished naturally."],
    ["The Indian Constitution", "Easy", "The Constitution of India came into effect on:", ["15 August 1947", "26 January 1950", "26 November 1949", "2 October 1950"], 1, "It came into force on 26 January 1950."],
    ["The Indian Constitution", "Medium", "Who chaired the Drafting Committee of the Constitution?", ["Jawaharlal Nehru", "Dr. B. R. Ambedkar", "Sardar Patel", "Dr. Rajendra Prasad"], 1, "Dr. B. R. Ambedkar chaired the Drafting Committee."],
    ["Parliament and Making of Laws", "Medium", "The Lok Sabha is also called the:", ["Council of States", "House of the People", "Upper House", "Legislative Council"], 1, "Lok Sabha is the House of the People."],
    ["Judiciary", "Medium", "The highest court in India is the:", ["High Court", "District Court", "Supreme Court", "Lok Adalat"], 2, "The Supreme Court is the apex court."],
    ["From Trade to Territory", "Medium", "The Battle of Plassey was fought in:", ["1757", "1764", "1857", "1761"], 0, "Robert Clive defeated Siraj-ud-Daulah at Plassey in 1757."],
    ["Agriculture", "Easy", "Which is a Kharif crop?", ["Wheat", "Rice", "Mustard", "Barley"], 1, "Rice is sown in the monsoon (Kharif season)."],
    ["Land, Soil and Water", "Medium", "Which soil is best suited for cotton?", ["Alluvial", "Black soil", "Laterite", "Sandy"], 1, "Black (regur) soil retains moisture and suits cotton."],
    ["Understanding Secularism", "Hard", "Secularism in India means the State:", ["Promotes one religion", "Keeps a principled distance from all religions", "Bans religion", "Is ruled by religious leaders"], 1, "The Indian State maintains principled distance and equal respect for all religions."],
  ],
  "Computer Science": [
    ["Python Basics", "Easy", "Which symbol starts a comment in Python?", ["//", "#", "<!--", "%"], 1, "Python single-line comments start with #."],
    ["Python Basics", "Medium", "What is the output of print(3 * 'ab')?", ["ab3", "ababab", "Error", "3ab"], 1, "Multiplying a string by n repeats it n times."],
    ["Conditional Statements", "Medium", "Which keyword handles 'otherwise if' in Python?", ["else if", "elseif", "elif", "otherwise"], 2, "Python uses 'elif'."],
    ["Loops", "Medium", "How many times does `for i in range(2, 10, 3)` run?", ["2", "3", "4", "8"], 1, "Values are 2, 5, 8 — three iterations."],
    ["Algorithms and Flowcharts", "Easy", "In a flowchart, a decision is shown by a:", ["Rectangle", "Diamond", "Oval", "Parallelogram"], 1, "Diamonds represent decisions."],
    ["HTML Fundamentals", "Easy", "Which tag creates a hyperlink?", ["<link>", "<a>", "<href>", "<url>"], 1, "The anchor tag <a> creates hyperlinks."],
    ["Cyber Safety", "Easy", "A strong password should:", ["Be your birth date", "Mix letters, numbers and symbols", "Be 'password123'", "Be shared with friends"], 1, "Mixed character types make passwords harder to guess."],
    ["Spreadsheets", "Medium", "=SUM(A1:A3) adds:", ["A1 and A3 only", "A1, A2 and A3", "All of column A", "Row 1 to 3 of every column"], 1, "The range A1:A3 includes A1, A2 and A3."],
  ],
};

type MathQ = [topic: string, difficulty: MockQuestion["difficulty"], text: string, options: (string | number)[], answer: string | number, explanation: string];

function mathQuestions(seed: number, count: number, difficulty: string): MockQuestion[] {
  const r = createRng(seed);
  const makers: Record<string, () => MathQ> = {
    square: () => { const n = r.int(11, 35), a = n * n; return ["Squares and Square Roots", "Easy", `What is the square of ${n}?`, [a, a + n, a - 2 * n + 1, a + 10], a, `${n} × ${n} = ${a}.`]; },
    root: () => { const n = r.int(12, 40); return ["Squares and Square Roots", "Medium", `Find √${n * n}.`, [n, n + 1, n - 1, n + 2], n, `${n} × ${n} = ${n * n}, so √${n * n} = ${n}.`]; },
    cube: () => { const n = r.int(3, 12); return ["Cubes and Cube Roots", "Medium", `What is the cube root of ${n ** 3}?`, [n, n + 1, n - 1, n * 2], n, `${n}³ = ${n ** 3}.`]; },
    linear: () => { const x = r.int(2, 15), a = r.int(2, 9), b = r.int(1, 30); return ["Linear Equations in One Variable", "Medium", `Solve for x: ${a}x + ${b} = ${a * x + b}`, [x, x + 1, x - 1, x + 3], x, `${a}x = ${a * x + b} − ${b} = ${a * x}, so x = ${x}.`]; },
    percent: () => { const p = r.pick([10, 12, 15, 20, 25, 30, 40]), base = r.int(4, 30) * 20, a = (p * base) / 100; return ["Comparing Quantities", "Easy", `What is ${p}% of ₹${base}?`, [a, a + 10, a * 2, a - 5], a, `${p}/100 × ${base} = ${a}.`]; },
    interest: () => { const P = r.int(5, 20) * 1000, R = r.pick([5, 8, 10, 12]), T = r.int(2, 4), si = (P * R * T) / 100; return ["Comparing Quantities", "Hard", `Simple interest on ₹${P.toLocaleString("en-IN")} at ${R}% per annum for ${T} years is:`, [si, si + 200, si / 2, si * 1.5], si, `SI = P × R × T / 100 = ${P} × ${R} × ${T} / 100 = ₹${si}.`]; },
    perimeter: () => { const l = r.int(5, 20), b = r.int(3, 15), a = 2 * (l + b); return ["Mensuration", "Easy", `Perimeter of a rectangle with length ${l} cm and breadth ${b} cm:`, [a, l * b, a + 4, l + b], a, `Perimeter = 2(l + b) = 2(${l} + ${b}) = ${a} cm.`]; },
    exponent: () => { const a = r.int(2, 9), m = r.int(2, 5), n = r.int(2, 5); return ["Exponents and Powers", "Medium", `Simplify: ${a}^${m} × ${a}^${n}`, [`${a}^${m + n}`, `${a}^${m * n}`, `${a * a}^${m + n}`, `${a}^${Math.abs(m - n) || 1}`], `${a}^${m + n}`, `aᵐ × aⁿ = aᵐ⁺ⁿ, so the answer is ${a}^${m + n}.`]; },
    polygon: () => { const n = r.pick([5, 6, 8, 10]), a = (n - 2) * 180; return ["Understanding Quadrilaterals", "Hard", `Sum of interior angles of a polygon with ${n} sides:`, [a, a + 180, a - 180, 360], a, `(n − 2) × 180° = ${a}°.`]; },
    identity: () => { const a = r.int(2, 9), b = r.int(3, 9); return ["Algebraic Expressions and Identities", "Medium", `Expand (x + ${a})(x + ${b})`, [`x² + ${a + b}x + ${a * b}`, `x² + ${a * b}x + ${a + b}`, `x² + ${a + b}x + ${a + b + 1}`, `2x + ${a + b}`], `x² + ${a + b}x + ${a * b}`, "(x + a)(x + b) = x² + (a + b)x + ab."]; },
  };
  const keys = difficulty === "Easy" ? ["square", "percent", "perimeter", "root"] : difficulty === "Hard" ? ["interest", "polygon", "linear", "identity", "cube"] : Object.keys(makers);
  const out: MockQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const [topic, diff, text, rawOptions, answer, explanation] = makers[r.pick(keys)]!();
    const options = [...new Set(rawOptions.map(String))];
    for (let k = 1; options.length < 4; k++) options.push(`${answer}${"′".repeat(k)}`);
    for (let k = options.length - 1; k > 0; k--) { const j = r.int(0, k); [options[k], options[j]] = [options[j]!, options[k]!]; }
    out.push({ id: `mq_${seed}_${i}`, topic, difficulty: diff, text, options, correctIndex: options.indexOf(String(answer)), explanation });
  }
  return out;
}

export function questionsFor(subject: string, count: number, difficulty: string, chapters: string[], seed = Date.now()): MockQuestion[] {
  if (subject === "Mathematics") return mathQuestions(seed, count, difficulty);
  const bank = (BANK[subject] ?? BANK.Science!).map(([topic, d, text, options, correct, explanation], i) => ({ id: `mq_${subject.slice(0, 3)}_${i}`, topic, difficulty: d, text, options, correctIndex: correct, explanation }));
  const filtered = chapters.length ? bank.filter((q) => chapters.includes(q.topic)) : bank;
  let pool = filtered.length >= Math.min(count, 4) ? filtered : bank;
  if (difficulty !== "Adaptive" && difficulty !== "Medium") {
    const d = pool.filter((q) => q.difficulty === difficulty);
    if (d.length >= Math.min(count, 4)) pool = d;
  }
  const r = createRng(seed);
  const shuffled = [...pool].sort(() => r.next() - 0.5);
  return shuffled.slice(0, Math.min(count, shuffled.length)).map((q, i) => ({ ...q, id: `${q.id}_${seed}_${i}` }));
}

export const bankSubjects = ["Mathematics", ...Object.keys(BANK)];
export const bankTopics = (subject: string) =>
  subject === "Mathematics"
    ? ["Squares and Square Roots", "Cubes and Cube Roots", "Linear Equations in One Variable", "Comparing Quantities", "Mensuration", "Exponents and Powers", "Understanding Quadrilaterals", "Algebraic Expressions and Identities"]
    : [...new Set((BANK[subject] ?? []).map((q) => q[0]))];
