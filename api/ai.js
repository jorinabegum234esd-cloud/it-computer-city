// IT Computer City — AI serverless function (Vercel).
// Holds OPENAI_API_KEY server-side; the key never reaches the browser.
// Set in Vercel → Project → Settings → Environment Variables:
//   OPENAI_API_KEY        (required for AI modules)
//   OPENAI_TEXT_MODEL     (optional, default gpt-4o-mini — must support vision)
//   OPENAI_IMAGE_MODEL    (optional, default gpt-image-1)
//   SUPABASE_URL + SUPABASE_ANON_KEY (optional but recommended: when set,
//     only logged-in Supabase students can call this function)
const TEXT_MODEL = process.env.OPENAI_TEXT_MODEL || "gpt-4o-mini";
const IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1";

function analysisBrief(a) {
  return [
    `Subject: ${a.subject}`, `Design style: ${a.designStyle}`,
    `Typography: ${a.typography}`, `Silhouette style: ${a.silhouette}`,
    `Shapes and symbols: ${a.shapesSymbols}`, `Composition: ${a.composition}`,
    `Visual elements: ${(a.visualElements || []).join(", ")}`,
    `Artistic characteristics: ${a.artisticCharacteristics}`, `Theme: ${a.theme}`,
    a.visibleText ? `Visible text in reference: "${a.visibleText}"` : "",
    `Keywords: ${(a.keywords || []).join(", ")}`,
  ].filter(Boolean).join("\n");
}
const PROMPT_RULES = `Rules for every prompt:
- Clear, professional English, 35-65 words, ready to paste into an AI image generator.
- Each prompt genuinely unique: vary composition, layout, typography, silhouette, framing, graphic elements. Never repeat a concept with minor word changes.
- Keep the central theme/subject of the reference, but a fresh variation — do not copy it exactly.
- Pure black artwork on pure white background only: black typography, silhouette, minimalist vector graphics, icons/symbols, line art, or geometric illustration.
- Strictly no color, colored background, gradients, shadows, 3D effects, photographic background.
- Do NOT mention pixel dimensions, aspect ratio, or hex codes; a fixed specification sentence is appended afterwards.`;

async function openai(path, body) {
  const res = await fetch(`https://api.openai.com/v1/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `OpenAI request failed (${res.status}).`);
  return data;
}
async function chatJson(messages) {
  const data = await openai("chat/completions", {
    model: TEXT_MODEL, messages, response_format: { type: "json_object" },
  });
  const text = data.choices?.[0]?.message?.content ?? "{}";
  return JSON.parse(text);
}
const imagePart = (b64, mime) => ({ type: "image_url", image_url: { url: `data:${mime};base64,${b64}` } });

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only." });
  if (!process.env.OPENAI_API_KEY)
    return res.status(500).json({ error: "OPENAI_API_KEY is not set. Vercel → Settings → Environment Variables-এ OPENAI_API_KEY বসিয়ে redeploy করো।" });
  // Optional but recommended: only logged-in Supabase students may use AI.
  if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const check = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
    }).catch(() => null);
    if (!check || !check.ok)
      return res.status(401).json({ error: "Please log in again to use AI tools. / AI ব্যবহার করতে আবার লগ ইন করো।" });
  }
  const { kind } = req.body || {};
  try {
    if (kind === "analyze") {
      const { dataBase64, mimeType, direction, lang, categories } = req.body;
      const langLine = lang === "bn"
        ? "Write the analysis fields in Bengali (বাংলা), but keep keywords, visibleText, and categories in English."
        : "Write all fields in English.";
      const out = await chatJson([{ role: "user", content: [
        { type: "text", text: `Analyze this reference design image for a black-and-white design prompt tool. Return ONLY a JSON object with keys: subject, designStyle, typography, silhouette, shapesSymbols, composition, visualElements (array of strings), artisticCharacteristics, theme, visibleText (exact text in image, "" if none), keywords (6-12 short English keywords), categories (exactly 10 English prompt category names; start from these and adapt only when another name fits clearly better: ${(categories || []).join(", ")}). Be specific to what is actually in the image; do not invent elements. ${direction ? `User direction: ${direction}. ` : ""}${langLine}` },
        imagePart(dataBase64, mimeType),
      ] }]);
      return res.status(200).json({ analysis: out });
    }
    if (kind === "promptBatch") {
      const { analysis, cats, direction, variationSeed } = req.body;
      const lines = cats.map((c) => `- Category "${c.name}": exactly ${c.count} prompts.`).join("\n");
      const avoid = cats.flatMap((c) => c.avoid || []);
      const out = await chatJson([{ role: "user", content:
        `You write TEXT prompts for AI image generators, inspired by a reference black-and-white design. You never generate images.\n\nReference design analysis:\n${analysisBrief(analysis)}\n${direction ? `\nExtra direction: ${direction}\n` : ""}${variationSeed ? `\nVariation seed ${variationSeed}: make choices noticeably different from the most obvious first ideas.\n` : ""}\nGenerate prompts for:\n${lines}\n\n${PROMPT_RULES}\n${avoid.length ? `\nDo not repeat or closely paraphrase:\n${avoid.map((p) => `- ${p}`).join("\n")}` : ""}\n\nReturn ONLY JSON: {"categories":[{"name":"...","prompts":["...", ...]}]}` }]);
      return res.status(200).json({ categories: out.categories || [] });
    }
    if (kind === "regenerate") {
      const { category, analysis, avoid } = req.body;
      const out = await chatJson([{ role: "user", content:
        `Write ONE new TEXT prompt for an AI image generator, category "${category}", inspired by:\n${analysisBrief(analysis)}\n\n${PROMPT_RULES}\n${(avoid || []).length ? `Do not repeat or closely paraphrase:\n${avoid.map((p) => `- ${p}`).join("\n")}` : ""}\n\nReturn ONLY JSON: {"prompt":"..."}` }]);
      return res.status(200).json({ prompt: out.prompt || "" });
    }
    if (kind === "stockMetadata") {
      const { dataBase64, mimeType, hint } = req.body;
      const out = await chatJson([{ role: "user", content: [
        { type: "text", text: `Write stock marketplace metadata for this vector design preview. Return ONLY JSON {"title":"5-12 word searchable title, no brand names","description":"1-2 sentences","keywords":["25-40 English keywords, most relevant first, no duplicates, no brands"],"category":"one stock category"}. ${hint ? `Student hint: ${hint}` : ""}` },
        imagePart(dataBase64, mimeType),
      ] }]);
      return res.status(200).json(out);
    }
    if (kind === "image") {
      const { prompt, orientation } = req.body;
      const size = orientation === "landscape" ? "1536x1024" : orientation === "portrait" ? "1024x1536" : "1024x1024";
      const data = await openai("images/generations", { model: IMAGE_MODEL, prompt, size, n: 1 });
      const b64 = data.data?.[0]?.b64_json;
      const url = data.data?.[0]?.url;
      if (!b64 && !url) throw new Error("Image model returned no image.");
      return res.status(200).json({ url: url || `data:image/png;base64,${b64}` });
    }
    return res.status(400).json({ error: `Unknown AI kind: ${kind}` });
  } catch (e) {
    return res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
  }
}
