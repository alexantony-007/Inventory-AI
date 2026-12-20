import Anthropic from "@anthropic-ai/sdk";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

function client() {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
}

function imageBlock(dataUrl: string) {
  const [meta, b64] = dataUrl.split(",");
  const media = meta.match(/data:(.*);base64/)?.[1] ?? "image/jpeg";
  return {
    type: "image" as const,
    source: { type: "base64" as const, media_type: media, data: b64 },
  };
}

function parseJson(text: string) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < 0) return {};
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return {};
  }
}

async function ask(content: any[], maxTokens = 1200) {
  const res = await client().messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    messages: [{ role: "user", content: content as any }],
  });
  const text = res.content.map((c: any) => (c.type === "text" ? c.text : "")).join("");
  return parseJson(text);
}

export async function readProduct(images: string[], categories: string[], isBusiness: boolean) {
  const prompt = `You are reading photos of a product and its model or rating sticker.
Return ONLY a JSON object with these keys. Use null when not visible. Never guess a serial number.
{
  "name": "short item name, e.g. Samsung 55 inch TV",
  "brand": string or null,
  "model": "exact model number from the sticker" or null,
  "serial_number": string or null,
  "category": "pick the best match from this list: ${categories.join(" | ")}",
  "specs": { "key": "value" },
  "notes": string or null
}
Put useful specs like screen size, power rating, voltage, capacity, manufacture date and country of origin into specs.
${isBusiness ? "This is a business workshop asset." : "This is a home item."}`;
  return ask([...images.map(imageBlock), { type: "text", text: prompt }]);
}

export async function readBill(image: string) {
  const prompt = `You are reading a photo of a purchase bill or invoice.
Return ONLY a JSON object. Use null when not shown.
{
  "shop": string or null,
  "bill_date": "YYYY-MM-DD" or null,
  "amount": number or null,
  "currency": "3-letter code like AED" or null,
  "warranty_terms": "any warranty text shown" or null,
  "warranty_months": number or null,
  "line_items": [{ "description": string, "amount": number or null }]
}`;
  return ask([imageBlock(image), { type: "text", text: prompt }]);
}

export async function readTools(images: string[]) {
  const prompt = `You are looking at photos of hand tools laid out for an inventory, such as wrench sets, socket sets, screwdrivers and pliers.
List every individual tool you can see as its own entry.

Rules:
- One entry per physical tool. A 10-piece wrench set becomes 10 entries.
- Read the size stamped on each tool. Never guess a size. If you cannot read it, set size to null and uncertain to true.
- If these photos overlap, list a tool only once.
- Do not list the toolbox itself, the table, or anything that is not a tool.
- Keep the unit that is shown (mm, or inch fractions like 1/2 in). For sockets, put the drive size in the name, for example "1/2 in drive 17 mm socket".

Return ONLY a JSON object:
{
  "toolbox_name": "brand or look of the toolbox if visible" or null,
  "tools": [
    {
      "name": "short name with size, e.g. 13 mm combination wrench",
      "type": "combination wrench",
      "size": "13 mm" or null,
      "brand": string or null,
      "uncertain": true or false
    }
  ]
}`;
  return ask([...images.map(imageBlock), { type: "text", text: prompt }], 4000);
}
