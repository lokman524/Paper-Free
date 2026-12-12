export type Role = "ADMIN" | "TEACHER" | "STUDENT";
export type Language = "ZH_HK" | "EN";
export type QuestionType = "MC" | "LONG";
export type MarkingMode = "IMMEDIATE" | "END";
export type AttemptMode = "FULL" | "RANGE" | "RANDOM";
export type AttemptStatus = "IN_PROGRESS" | "AWAITING_SELF_MARK" | "COMPLETED";
export type ErrorBookSource = "AUTO" | "MANUAL";

export interface ApiUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  isGuest?: boolean;
  avatarKey?: string | null;
  avatarUrl?: string | null;
  preferredLanguage: Language;
  createdAt: string;
}

export interface AuthResponse {
  user: ApiUser;
  accessToken: string;
  refreshToken: string;
}

export interface Subject {
  id: string;
  code: string;
  nameZh: string;
  nameEn: string;
  paperCount?: number;
}

export interface PaperSummary {
  id: string;
  subjectId: string;
  subject?: Subject;
  titleZh: string;
  titleEn: string;
  year?: number | null;
  source?: string | null;
  durationMinutes: number;
  language: Language;
  markingMode: MarkingMode;
  published: boolean;
  questionCount: number;
  totalMarks: number;
}

export interface PaperQuestionOption {
  id: string;
  order: number;
  label: string;
}

export interface PaperQuestion {
  id: string;
  order: number;
  type: QuestionType;
  prompt: string;
  language: Language;
  marks: number;
  topic?: string | null;
  imageUrl?: string | null;
  options: PaperQuestionOption[];
}

export interface PaperDetail extends PaperSummary {
  questions: PaperQuestion[];
}

export interface AdminQuestionOption extends PaperQuestionOption {
  isCorrect: boolean;
}

export interface AdminQuestion extends PaperQuestion {
  imageKey?: string | null;
  answerImageKey?: string | null;
  schemeImageKey?: string | null;
  answerImageUrl?: string | null;
  schemeImageUrl?: string | null;
  modelAnswer?: string | null;
  markingScheme?: string | null;
  options: AdminQuestionOption[];
}

export interface AdminPaperDetail extends PaperSummary {
  questions: AdminQuestion[];
}

export interface AttemptQuestionState {
  id: string;
  questionId: string;
  order: number;
  type: QuestionType;
  prompt: string;
  marks: number;
  options: PaperQuestionOption[];
  selectedOptionId?: string | null;
  answerText?: string | null;
  answerPhotoKeys?: string[];
  answerPhotoUrls?: string[];
  awardedMarks?: number | null;
  selfMarked: boolean;
  isCorrect?: boolean | null;
  imageUrl?: string | null;
}

export interface AttemptSummary {
  id: string;
  paperId: string;
  paper?: PaperSummary;
  mode: AttemptMode;
  status: AttemptStatus;
  startedAt: string;
  expiresAt?: string | null;
  submittedAt?: string | null;
  score: number;
  maxScore: number;
}

export interface AttemptDetail extends AttemptSummary {
  questions: AttemptQuestionState[];
}

export interface AttemptReviewQuestion extends AttemptQuestionState {
  modelAnswer?: string | null;
  markingScheme?: string | null;
  answerImageUrl?: string | null;
  schemeImageUrl?: string | null;
  correctOptionId?: string | null;
  correctOptionLabel?: string | null;
}

export interface AttemptReview extends AttemptSummary {
  questions: AttemptReviewQuestion[];
}

export interface ErrorBookItem {
  id: string;
  questionId: string;
  source: ErrorBookSource;
  addedAt: string;
  question: PaperQuestion & { paperId: string; paperTitleZh: string; paperTitleEn: string };
}

export interface ErrorBook {
  id: string;
  name: string;
  isDefault: boolean;
  itemCount: number;
  items?: ErrorBookItem[];
}

export interface LearningStats {
  totalAttempts: number;
  completedAttempts: number;
  totalQuestions: number;
  correctQuestions: number;
  accuracy: number;
  totalTimeSeconds: number;
  bySubject: Array<{ subjectId: string; nameZh: string; nameEn: string; attempts: number; accuracy: number }>;
  recentAttempts: AttemptSummary[];
}

export interface AdminClass {
  id: string;
  name: string;
  joinCode: string;
  teacherId?: string | null;
  teacherName?: string | null;
  studentCount: number;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  createdAt: string;
  classNames?: string[];
}

export interface AdminStats {
  users: number;
  students: number;
  teachers: number;
  subjects: number;
  papers: number;
  questions: number;
  attempts: number;
  completedAttempts: number;
  accuracy: number;
}

export interface PresignResult {
  uploadUrl: string;
  key: string;
  publicUrl: string;
  headers: Record<string, string>;
}
