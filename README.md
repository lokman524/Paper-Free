# Paper-Free

### Every practice paper. Every mistake. Every step forward.

Paper-Free is a bilingual exam-practice platform that helps schools turn practice into measurable progress.
Students work through real exam-style papers, get immediate feedback, and build a personal record of the
questions they got wrong. Teachers get a clear view of how their classes are doing—without collecting and
marking piles of paper.

<p align="center">
  <img src="docs/screenshots/student-home.png" width="260" alt="Student home screen" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/student-quiz.png" width="260" alt="Quiz question screen" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/student-results.png" width="260" alt="Quiz results screen" />
</p>

---

## The problem

Exam practice is still largely paper-based.

- Worksheets get lost, damaged or never returned.
- Students repeat the same mistakes because nothing tracks them.
- Teachers spend hours marking multiple-choice questions by hand.
- Long answers are hard to review consistently.
- School leaders have little visibility into what students actually struggle with.

Paper-Free replaces that loose collection of papers and spreadsheets with one organised practice system.

---

## What Paper-Free does

Paper-Free connects the full practice cycle:

1. **Teachers build the question bank** — subjects, papers, questions, marks and marking schemes.
2. **Students practise** — full papers, selected ranges or random question sets.
3. **Answers are marked** — multiple choice instantly; long answers through guided self-marking.
4. **Mistakes are collected** — wrong questions go into a personal error book automatically.
5. **Progress becomes visible** — students and teachers see accuracy, attempts and learning records.

<p align="center">
  <img src="docs/assets/how-it-works.png" width="100%" alt="How Paper-Free works: build, practise, mark, review, improve" />
</p>

---

## Core functions

### For students

- Browse subjects and exam-style papers.
- Practise a whole paper, a question range or a random set.
- See whether a multiple-choice answer is correct straight away.
- Mark long answers against a model answer and marking scheme.
- Build an error book of questions to revisit.
- Follow learning records and see which subjects need more work.
- Switch between **English** and **繁體中文**.
- Use the same account on phone, tablet and web.

### For teachers

- Create and organise subjects, papers and questions.
- Publish papers when they are ready.
- Share a class join code instead of collecting accounts manually.
- See class accuracy and individual student progress.
- Reuse and refine the question bank each year.

### For school leaders

- A single view of student and class activity.
- Consistent practice across classes.
- A reusable, school-owned content library.
- Admin controls for accounts, roles and password resets.
- No paper handling, scanning or manual score collection.

---

## A closer look

<p align="center">
  <img src="docs/screenshots/student-subjects.png" width="260" alt="Subject and paper list" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/student-error-books.png" width="260" alt="Error book screen" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/student-records.png" width="260" alt="Learning records screen" />
</p>

<p align="center">
  <img src="docs/screenshots/admin-dashboard.png" width="100%" alt="School admin dashboard" />
</p>

<p align="center">
  <img src="docs/screenshots/admin-paper-editor.png" width="100%" alt="Admin paper and question editor" />
</p>

---

## Why schools choose Paper-Free

**Practice feels like the real exam.**  
Full-paper mode, optional timers and the same question structure students will meet in the exam hall.

**Mistakes become a study plan.**  
Every wrong answer is collected automatically, so revision starts from what the student actually needs.

**Long answers are not ignored.**  
Students compare their work with a model answer and marking scheme, then award partial marks honestly.

**Teachers get their time back.**  
Multiple-choice marking is instant. Class progress is visible without collecting and marking paper.

**It works the way students already work.**  
Phone, tablet and web—no new hardware required.

**Bilingual by design.**  
The interface switches between English and Traditional Chinese, and content can be tagged by language.

**The school owns the content.**  
Accounts, papers and classes live in a school-controlled deployment, not inside a public question marketplace.

---

## What Paper-Free helps achieve

- More practice completed, with less administrative effort.
- Faster feedback after every attempt.
- A clear record of mistakes and improvement over time.
- Better-targeted revision for individual students.
- Evidence for teachers about which topics need re-teaching.
- A question bank that grows more valuable every year.

---

## Who it is for

- Secondary schools preparing students for public examinations.
- Tutoring centres running repeated practice programmes.
- Schools building a shared, bilingual question bank.
- Teachers who want useful progress data without extra marking.

Paper-Free is designed for a school-scale pilot: start with one class and one paper, then expand as the
question bank and workflows settle.

---

## At a glance

| | |
| --- | --- |
| **Users** | Students, teachers, school admins and guests |
| **Subjects** | Any school subject, with bilingual names |
| **Question types** | Multiple choice and long answer |
| **Practice modes** | Full paper, selected range and random set |
| **Platforms** | Android, iOS and web |
| **Languages** | English and Traditional Chinese |
| **Content** | School-owned, with import and export |
| **Progress** | Error books, accuracy and learning records |

---

## A typical school journey

1. **Start small.** Add one paper and one class.
2. **Share the class code.** Students join and practise immediately.
3. **Review the first results.** Look at accuracy by class and by student.
4. **Build the habit.** Add papers, refine questions and revisit error books.
5. **Scale.** Add more classes, teachers and subjects to the same platform.

---

## For technical teams

The repository includes full engineering documentation:

- [Development guide](docs/DEVELOPMENT.md) — local setup, commands and project layout
- [Technical documentation](docs/TECHNICAL.md) — architecture, data model, scoring and security
- [Deployment guide](docs/DEPLOYMENT.md) — Railway, Cloudflare, R2 and EAS setup

The platform is built with a modern web stack and can be deployed in a school-controlled environment,
with the school retaining control of its own content and accounts.

---

## Status

Paper-Free is deployment-ready for a school pilot. The core student, teacher and admin flows are built and
tested. A production rollout still needs school-specific content, branding, a privacy review and—if image
uploads are required—a configured Cloudflare R2 bucket.

For a pilot discussion, start with the deployment guide and one real paper.
