export const htmlToPlainText = (html = "") =>
  String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

// Build prompt
const buildPrompt = (note) => `
You are NoteNest's writing assistant.

Summarize the following note in 3 to 5 short bullet points.

Rules:
- Keep the original meaning.
- Include important details.
- Be concise and useful.
- Return plain text only.
- Do not add headings.

Title: ${note?.title || "Untitled note"}

Content:
${htmlToPlainText(note?.note || "").slice(0, 12000)}
`;



// Sarvam AI API
const summarizeWithSarvam = async (prompt) => {
  const response = await fetch(
    "https://api.sarvam.ai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": process.env.SARVAM_API_KEY,
      },
      body: JSON.stringify({
        model: process.env.SARVAM_MODEL || "sarvam-105b",
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.3,
        max_tokens: 500,
        reasoning_effort: null,
      }),
      signal: AbortSignal.timeout(20000),
    },
  );

  if (!response.ok) {
    throw new Error(`Sarvam Error ${response.status}: ${await response.text()}`);
  }

  const data = await response.json();

  const summary = data?.choices?.[0]?.message?.content?.trim();

  if (!summary) throw new Error("Sarvam returned an empty response");

  return summary;
};



// Check AI configuration
export const GetAIStatusService = () => {
  const provider = [
    
    ["sarvam", process.env.SARVAM_API_KEY],
    
  ].find(([, key]) => Boolean(key))?.[0];

  return {
    provider: provider || null,
    configured: Boolean(provider),
  };
};

// Generate summary
export const GenerateSummaryService = async ({ note }) => {
  const content = htmlToPlainText(note?.note || "");

  if (!content) {
    return {
      summary: "Add some content to your note first.",
      provider: null,
      fallback: false,
    };
  }

  const prompt = buildPrompt(note);

  // Available AI providers in priority order
  const providers = [
  
    {
      name: "sarvam",
      key: process.env.SARVAM_API_KEY,
      generate: summarizeWithSarvam,
    }
   
  ];

  const availableProviders = providers.filter(
    (provider) => provider.key,
  );

  if (availableProviders.length === 0) {
    throw new Error("No AI API key configured.");
  }

  let lastError;

  for (const [index, provider] of availableProviders.entries()) {
    try {
      console.log(`Trying ${provider.name} AI...`);

      const summary = await provider.generate(prompt);

      console.log(`${provider.name} summary generated successfully`);

      return {
        summary,
        provider: provider.name,
        fallback: index > 0,
      };
    } catch (error) {
      lastError = error;

      console.error(`${provider.name} failed:`, error.message);
    }
  }

  throw new Error(
    `All AI providers failed. Last error: ${lastError?.message || "Unknown error"}`,
  );
};
