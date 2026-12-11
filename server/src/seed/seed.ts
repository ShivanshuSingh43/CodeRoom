import { connectDb, disconnectDb } from "../config/db.js";
import { Problem } from "../models/index.js";
import { LANGUAGE_KEYS, STARTER_TEMPLATES } from "../config/languages.js";
import { seedProblems } from "./problems.data.js";

async function run() {
  await connectDb();
  let created = 0;
  let updated = 0;
  for (const p of seedProblems) {
    const res = await Problem.updateOne(
      { slug: p.slug },
      {
        $set: {
          title: p.title,
          description: p.description,
          difficulty: p.difficulty,
          topics: p.topics,
          constraints: p.constraints,
          inputFormat: p.inputFormat,
          outputFormat: p.outputFormat,
          examples: p.examples,
          hiddenTestCases: p.hiddenTestCases,
          hiddenCount: p.hiddenTestCases.length,
          expectedComplexity: p.expectedComplexity,
          supportedLanguages: [...LANGUAGE_KEYS],
          starterCode: STARTER_TEMPLATES,
          isCustom: false,
        },
        $setOnInsert: { slug: p.slug },
      },
      { upsert: true }
    );
    if (res.upsertedCount) created++;
    else updated++;
  }
  console.log(`[seed] problems: ${created} created, ${updated} updated`);
  await disconnectDb();
}

run().catch((err) => {
  console.error("[seed] failed:", err);
  process.exit(1);
});
