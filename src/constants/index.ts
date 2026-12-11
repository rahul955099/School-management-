export const SCHOOL_NAME = "AI Acharya International School";
export const PRODUCT_NAME = "AI Acharya";
export const TAGLINE = "AI-Powered School Management & Learning Platform";
/** Short form for tight spaces such as the sidebar logo. */
export const TAGLINE_SHORT = "AI-Powered School Platform";
export const CURRENT_ACADEMIC_YEAR = "2026-27";
export const ACADEMIC_YEARS = ["2024-25", "2025-26", "2026-27"];
export const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const SECTIONS = ["A", "B", "C"];
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
/** Moved to src/shared so mobile and API use the same list; re-exported here for existing imports. */
export { COUNTRY_CODES } from "@/shared/constants/phone";
export const MAX_UPLOAD_MB = 10;
export const ALLOWED_DOC_EXTENSIONS = ["pdf", "doc", "docx", "jpg", "jpeg", "png", "ppt", "pptx", "txt"];
export const ALLOWED_IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];
