import { PrismaClient, type Language, type MarkingMode, type QuestionType } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function upsertUser(email: string, name: string, role: "ADMIN" | "TEACHER" | "STUDENT", password: string) {
  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.user.upsert({
    where: { email },
    update: { name, role },
    create: { email, name, role, passwordHash },
  });
}

async function upsertSubject(code: string, nameZh: string, nameEn: string) {
  return prisma.subject.upsert({
    where: { code },
    update: { nameZh, nameEn },
    create: { code, nameZh, nameEn },
  });
}

interface SeedQuestion {
  type: QuestionType;
  prompt: string;
  marks: number;
  topic?: string;
  language?: Language;
  modelAnswer?: string;
  markingScheme?: string;
  options?: Array<{ label: string; isCorrect: boolean }>;
}

async function seedPaper(input: {
  subjectId: string;
  titleZh: string;
  titleEn: string;
  year: number;
  source: string;
  durationMinutes: number;
  language: Language;
  markingMode: MarkingMode;
  createdById: string;
  questions: SeedQuestion[];
}) {
  const existing = await prisma.paper.findFirst({
    where: { subjectId: input.subjectId, titleEn: input.titleEn, year: input.year },
  });
  if (existing) {
    console.log(`  - paper already exists: ${input.titleEn}`);
    return existing;
  }

  const paper = await prisma.paper.create({
    data: {
      subjectId: input.subjectId,
      titleZh: input.titleZh,
      titleEn: input.titleEn,
      year: input.year,
      source: input.source,
      durationMinutes: input.durationMinutes,
      language: input.language,
      markingMode: input.markingMode,
      published: true,
      createdById: input.createdById,
    },
  });

  for (const [index, question] of input.questions.entries()) {
    await prisma.question.create({
      data: {
        paperId: paper.id,
        order: index,
        type: question.type,
        prompt: question.prompt,
        marks: question.marks,
        topic: question.topic,
        language: question.language ?? input.language,
        modelAnswer: question.modelAnswer,
        markingScheme: question.markingScheme,
        options:
          question.type === "MC"
            ? {
                create: (question.options ?? []).map((option, optionIndex) => ({
                  order: optionIndex,
                  label: option.label,
                  isCorrect: option.isCorrect,
                })),
              }
            : undefined,
      },
    });
  }

  console.log(`  - seeded paper: ${input.titleEn} (${input.questions.length} questions)`);
  return paper;
}

async function main() {
  console.log("Seeding Paper-Free database...");

  const admin = await upsertUser("admin@paperfree.local", "School Admin", "ADMIN", "Admin123!");
  const teacher = await upsertUser("teacher@paperfree.local", "Ms. Chan", "TEACHER", "Teacher123!");
  const student = await upsertUser("student@paperfree.local", "Alex Wong", "STUDENT", "Student123!");

  const existingClass = await prisma.class.findUnique({ where: { joinCode: "DSE2026" } });
  const classroom =
    existingClass ??
    (await prisma.class.create({
      data: { name: "Form 6A — DSE 2026", joinCode: "DSE2026", teacherId: teacher.id },
    }));

  await prisma.enrollment.upsert({
    where: { classId_studentId: { classId: classroom.id, studentId: student.id } },
    update: {},
    create: { classId: classroom.id, studentId: student.id },
  });

  for (const user of [admin, teacher, student]) {
    const existing = await prisma.errorBook.findFirst({ where: { userId: user.id, isDefault: true } });
    if (!existing) {
      await prisma.errorBook.create({
        data: { userId: user.id, name: "錯題簿 / Mistakes", isDefault: true },
      });
    }
  }

  const maths = await upsertSubject("MATH", "數學（必修部分）", "Mathematics (Compulsory)");
  const physics = await upsertSubject("PHYS", "物理", "Physics");
  const chemistry = await upsertSubject("CHEM", "化學", "Chemistry");

  await seedPaper({
    subjectId: maths.id,
    titleZh: "2024 數學（必修部分）模擬卷",
    titleEn: "2024 Mathematics (Compulsory) Mock Paper",
    year: 2024,
    source: "Paper-Free sample",
    durationMinutes: 75,
    language: "EN",
    markingMode: "END",
    createdById: teacher.id,
    questions: [
      {
        type: "MC",
        prompt: "Solve 3x + 7 = 22.",
        marks: 1,
        topic: "Algebra",
        language: "EN",
        options: [
          { label: "x = 3", isCorrect: false },
          { label: "x = 5", isCorrect: true },
          { label: "x = 7", isCorrect: false },
          { label: "x = 15", isCorrect: false },
        ],
      },
      {
        type: "MC",
        prompt: "The area of a circle with radius 4 cm is closest to:",
        marks: 1,
        topic: "Mensuration",
        language: "EN",
        options: [
          { label: "12.6 cm²", isCorrect: false },
          { label: "25.1 cm²", isCorrect: false },
          { label: "50.3 cm²", isCorrect: true },
          { label: "100.5 cm²", isCorrect: false },
        ],
      },
      {
        type: "MC",
        prompt: "If f(x) = 2x² − 3x + 1, find f(2).",
        marks: 1,
        topic: "Functions",
        language: "EN",
        options: [
          { label: "1", isCorrect: false },
          { label: "3", isCorrect: true },
          { label: "5", isCorrect: false },
          { label: "7", isCorrect: false },
        ],
      },
      {
        type: "LONG",
        prompt:
          "A shop sells a jacket at a 20% discount. The discounted price is $480. Find the original price and explain each step.",
        marks: 4,
        topic: "Percentage",
        language: "EN",
        modelAnswer:
          "Let the original price be x. 0.8x = 480, so x = 480 / 0.8 = 600. The original price is $600.",
        markingScheme:
          "1 mark for forming 0.8x = 480. 1 mark for correct rearrangement. 1 mark for x = 600. 1 mark for correct units and clear explanation.",
      },
      {
        type: "LONG",
        prompt:
          "Prove that the sum of two consecutive odd integers is always divisible by 4.",
        marks: 3,
        topic: "Number theory",
        language: "EN",
        modelAnswer:
          "Let the integers be 2n+1 and 2n+3. Their sum is 4n+4 = 4(n+1), which is divisible by 4.",
        markingScheme:
          "1 mark for representing consecutive odd integers algebraically. 1 mark for adding and simplifying. 1 mark for concluding divisibility by 4.",
      },
    ],
  });

  await seedPaper({
    subjectId: physics.id,
    titleZh: "2023 物理科校內試",
    titleEn: "2023 Physics School Examination",
    year: 2023,
    source: "Paper-Free sample",
    durationMinutes: 60,
    language: "ZH_HK",
    markingMode: "IMMEDIATE",
    createdById: teacher.id,
    questions: [
      {
        type: "MC",
        prompt: "一個質量為 2 kg 的物體以 3 m/s 等速移動，其動能是多少？",
        marks: 1,
        topic: "Mechanics",
        language: "ZH_HK",
        options: [
          { label: "3 J", isCorrect: false },
          { label: "6 J", isCorrect: false },
          { label: "9 J", isCorrect: true },
          { label: "18 J", isCorrect: false },
        ],
      },
      {
        type: "MC",
        prompt: "以下哪一項是標量（scalar）？",
        marks: 1,
        topic: "Mechanics",
        language: "ZH_HK",
        options: [
          { label: "速度", isCorrect: false },
          { label: "加速度", isCorrect: false },
          { label: "位移", isCorrect: false },
          { label: "速率", isCorrect: true },
        ],
      },
      {
        type: "LONG",
        prompt: "解釋為何在真空中，所有自由下落的物體加速度相同。",
        marks: 4,
        topic: "Gravitation",
        language: "ZH_HK",
        modelAnswer:
          "重力加速度 g = GM/r²，與物體質量無關。真空中沒有空氣阻力，因此不同質量的物體都以相同的加速度下落。",
        markingScheme:
          "1 分指出重力加速度與質量無關。1 分引用 g = GM/r² 或牛頓萬有引力定律。1 分指出真空中沒有空氣阻力。1 分結論完整。",
      },
    ],
  });

  await seedPaper({
    subjectId: chemistry.id,
    titleZh: "2024 化學科模擬試卷",
    titleEn: "2024 Chemistry Mock Paper",
    year: 2024,
    source: "Paper-Free sample",
    durationMinutes: 60,
    language: "EN",
    markingMode: "END",
    createdById: teacher.id,
    questions: [
      {
        type: "MC",
        prompt: "Which of the following is the chemical formula of ethanoic acid?",
        marks: 1,
        topic: "Organic chemistry",
        language: "EN",
        options: [
          { label: "CH₃OH", isCorrect: false },
          { label: "CH₃COOH", isCorrect: true },
          { label: "C₂H₅OH", isCorrect: false },
          { label: "CH₃CHO", isCorrect: false },
        ],
      },
      {
        type: "MC",
        prompt: "What is the pH of a 0.01 M HCl solution?",
        marks: 1,
        topic: "Acids and bases",
        language: "EN",
        options: [
          { label: "1", isCorrect: false },
          { label: "2", isCorrect: true },
          { label: "7", isCorrect: false },
          { label: "12", isCorrect: false },
        ],
      },
      {
        type: "LONG",
        prompt:
          "Describe the reaction between sodium and water, including observations and a balanced equation.",
        marks: 4,
        topic: "Reactions of metals",
        language: "EN",
        modelAnswer:
          "Sodium reacts vigorously with water, floats, melts into a ball, fizzes and may burn with a yellow flame. 2Na(s) + 2H₂O(l) → 2NaOH(aq) + H₂(g).",
        markingScheme:
          "1 mark for describing vigorous reaction/floating/melting. 1 mark for fizzing or hydrogen gas. 1 mark for correct balanced equation. 1 mark for stating sodium hydroxide is formed.",
      },
    ],
  });

  console.log("");
  console.log("Seed complete. Demo accounts:");
  console.log("  Admin   admin@paperfree.local / Admin123!");
  console.log("  Teacher teacher@paperfree.local / Teacher123!");
  console.log("  Student student@paperfree.local / Student123!");
  console.log("  Class join code: DSE2026");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
