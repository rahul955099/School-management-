import type { SubjectColor } from "@/types";

export interface CurriculumSubject {
  name: string;
  code: string;
  color: SubjectColor;
  periods: number;
  type: "Core" | "Elective" | "Co-curricular";
}

const S = (name: string, code: string, color: SubjectColor, periods: number, type: CurriculumSubject["type"] = "Core"): CurriculumSubject => ({ name, code, color, periods, type });

/** Weekly periods per subject. Each band sums to 44 (5 × 8 + Saturday 4). */
export const CURRICULUM: { grades: number[]; subjects: CurriculumSubject[] }[] = [
  { grades: [1, 2, 3, 4, 5], subjects: [S("English", "ENG", "indigo", 8), S("Mathematics", "MAT", "violet", 8), S("Hindi", "HIN", "amber", 6), S("Environmental Studies", "EVS", "emerald", 6), S("Telugu", "TEL", "orange", 5), S("Computer Science", "CSC", "cyan", 3), S("Art & Craft", "ART", "fuchsia", 4, "Co-curricular"), S("Physical Education", "PED", "rose", 4, "Co-curricular")] },
  { grades: [6, 7, 8, 9, 10], subjects: [S("Mathematics", "MAT", "violet", 7), S("Science", "SCI", "emerald", 7), S("English", "ENG", "indigo", 6), S("Social Studies", "SST", "amber", 6), S("Hindi", "HIN", "orange", 5), S("Telugu", "TEL", "teal", 4), S("Computer Science", "CSC", "cyan", 4), S("Physical Education", "PED", "rose", 3, "Co-curricular"), S("Art & Craft", "ART", "fuchsia", 2, "Co-curricular")] },
  { grades: [11, 12], subjects: [S("Mathematics", "MAT", "violet", 8), S("Physics", "PHY", "sky", 8), S("Chemistry", "CHE", "emerald", 8), S("Biology", "BIO", "teal", 6, "Elective"), S("Computer Science", "CSC", "cyan", 6, "Elective"), S("English", "ENG", "indigo", 5), S("Physical Education", "PED", "rose", 3, "Co-curricular")] },
];

export const subjectsForGrade = (grade: number) => CURRICULUM.find((b) => b.grades.includes(grade))!.subjects;

export const PERIODS = [
  { period: 1, start: "08:30", end: "09:15" },
  { period: 2, start: "09:15", end: "10:00" },
  { period: 3, start: "10:00", end: "10:45" },
  { period: 4, start: "11:05", end: "11:50" },
  { period: 5, start: "11:50", end: "12:35" },
  { period: 6, start: "13:15", end: "14:00" },
  { period: 7, start: "14:00", end: "14:45" },
  { period: 8, start: "14:45", end: "15:30" },
];
export const BREAKS = [
  { after: 3, label: "Short Break", start: "10:45", end: "11:05" },
  { after: 5, label: "Lunch Break", start: "12:35", end: "13:15" },
];

export const CHAPTERS: Record<string, string[]> = {
  Mathematics: ["Rational Numbers", "Linear Equations in One Variable", "Understanding Quadrilaterals", "Data Handling", "Squares and Square Roots", "Cubes and Cube Roots", "Comparing Quantities", "Algebraic Expressions and Identities", "Mensuration", "Exponents and Powers", "Direct and Inverse Proportions", "Factorisation"],
  Science: ["Crop Production and Management", "Microorganisms", "Synthetic Fibres and Plastics", "Materials: Metals and Non-Metals", "Coal and Petroleum", "Combustion and Flame", "Conservation of Plants and Animals", "Cell – Structure and Functions", "Reproduction in Animals", "Force and Pressure", "Friction", "Sound", "Chemical Effects of Electric Current", "Light"],
  English: ["The Best Christmas Present in the World", "The Tsunami", "Glimpses of the Past", "Bepin Choudhury's Lapse of Memory", "The Summit Within", "This is Jody's Fawn", "A Visit to Cambridge", "A Short Monsoon Diary", "Grammar: Reported Speech", "Writing: Formal Letters"],
  "Social Studies": ["How, When and Where", "From Trade to Territory", "Ruling the Countryside", "Resources", "Land, Soil and Water", "Agriculture", "The Indian Constitution", "Understanding Secularism", "Parliament and Making of Laws", "Judiciary"],
  Hindi: ["ध्वनि", "लाख की चूड़ियाँ", "बस की यात्रा", "दीवानों की हस्ती", "चिट्ठियों की अनूठी दुनिया", "भगवान के डाकिए", "क्या निराश हुआ जाए", "व्याकरण: संधि"],
  Telugu: ["Amma Odi", "Telugu Velugu", "Prakruthi", "Kavitha Parichayam", "Vyakaranam", "Lekha Rachana"],
  "Computer Science": ["Introduction to Programming", "Algorithms and Flowcharts", "Python Basics", "Conditional Statements", "Loops", "HTML Fundamentals", "Cyber Safety", "Spreadsheets"],
  "Physical Education": ["Athletics", "Yoga", "Team Sports", "Health and Fitness"],
  "Art & Craft": ["Sketching", "Water Colours", "Clay Modelling", "Paper Craft"],
  Physics: ["Electric Charges and Fields", "Current Electricity", "Magnetism", "Electromagnetic Induction", "Ray Optics", "Wave Optics", "Dual Nature of Matter", "Semiconductors"],
  Chemistry: ["Solutions", "Electrochemistry", "Chemical Kinetics", "d- and f-Block Elements", "Coordination Compounds", "Haloalkanes", "Alcohols and Phenols", "Biomolecules"],
  Biology: ["Reproduction in Organisms", "Genetics", "Evolution", "Human Health and Disease", "Biotechnology", "Ecosystem"],
  "Environmental Studies": ["Our Family", "Plants Around Us", "Animals and Their Homes", "Water", "Food We Eat", "Our Neighbourhood"],
};
export const chaptersFor = (subject: string) => CHAPTERS[subject] ?? ["Chapter 1", "Chapter 2", "Chapter 3", "Chapter 4", "Chapter 5"];
