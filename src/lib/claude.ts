import Anthropic from "@anthropic-ai/sdk";
import { AsyncLocalStorage } from "node:async_hooks";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

// The key for the current request. Set by aiRoute() in aikey.ts, so each house can use its own key.
export const keyStore = new AsyncLocalStorage<string>();

function client() {
  return new Anthropic({ apiKey: keyStore.getStore() ?? process.env.ANTHROPIC_API_KEY! });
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

export async function readPhotos(images: string[], categories: string[], isBusiness: boolean) {
  const prompt = `You are given ${images.length} photo${images.length === 1 ? "" : "s"}, in order (photo 1, photo 2, and so on) for an inventory app.
Each photo is exactly one of:
- "object": the product itself
- "sticker": a label or sticker with a model, serial number or ratings
- "bill": a purchase bill, receipt or invoice
- "order": a screenshot of an online order page or order email (for example Amazon order history or an order confirmation)
- "product": a screenshot of an online product page (for example an Amazon product page)
- "other": anything else

Return ONLY a JSON object:
{
  "photo_kinds": ["object", "sticker", "bill", "order", "product", "other"] (one entry per photo),
  "name": "short item name, e.g. Samsung 27 inch monitor S27BG402EM", or null if you cannot tell what the product is,
  "guess_name": "your best guess of what the item is, even if unsure, e.g. computer monitor", or null,
  "confidence": "high" or "medium" or "low",
  "product_type": "short generic type, e.g. monitor",
  "brand": string or null,
  "model": "exact model number from the sticker" or null,
  "serial_number": string or null,
  "serial_uncertain": true if any character of the serial number is hard to read (for example 0 or O, 1 or I, 8 or B), otherwise false,
  "category": "pick the best match from this list: ${categories.join(" | ")}",
  "specs": { "key": "value" },
  "notes": string or null
}
photo_kinds must have exactly ${images.length} entries, one per photo, in the same order.

Rules:
- Use stickers and the product photo together. Work out the product type from words printed on the sticker (for example "LED TV") and from what the product looks like.
- Put everything useful that is printed into specs: screen size, power rating, voltage, capacity, manufacture date, country of origin, part number, version, MAC address, IMEI.
- Copy serial numbers and model numbers exactly as printed. If a character is unclear, give your best reading and set serial_uncertain to true. Never invent characters you cannot see at all; if the serial number is not visible, use null.
- Bill and order photos are not part of the product. Ignore them for the product details.
- A product-page screenshot does describe the product: use its title, brand, model and listed specs. The price on a product page is not what was paid, so ignore it.
- Only report what you can see. Do not guess a warranty period, a price or a purchase date.
- "confidence" is how sure you are about WHAT THE PRODUCT IS.
${isBusiness ? "This is a business workshop asset." : "This is a home item."}`;
  return ask([...images.map(imageBlock), { type: "text", text: prompt }], 2000);
}

// Searches the web for the exact model. Needs web search to be switched on
// for your Anthropic account in the Anthropic Console.
export async function lookupOnline(brand: string, model: string, productType: string) {
  const prompt = `Use web search to find specifications for this exact product.
Brand: ${brand || "unknown"}
Model: ${model || "unknown"}
Type: ${productType || "unknown"}

Rules:
- Only use a page that matches this exact model or model code. If you cannot find a page that clearly matches, return {"found": false}.
- Never guess. Do not report prices.
- Report the manufacturer's standard warranty only if a page clearly states it.
- Give at most 12 of the most useful specs, such as size, resolution, panel type, refresh rate, ports, power, dimensions and weight.

Return ONLY a JSON object:
{
  "found": true or false,
  "matched_name": "the product name on the page",
  "source_url": "the page you used",
  "specs": { "key": "value" },
  "manual_url": "a direct link to the official user manual PDF on the manufacturer's own website, if you found one" or null,
  "warranty_note": string or null
}`;
  const messages: any[] = [{ role: "user", content: prompt }];
  let text = "";
  for (let i = 0; i < 3; i++) {
    const res: any = await client().messages.create({
      model: MODEL,
      max_tokens: 2500,
      messages,
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }] as any,
    });
    text = res.content.map((c: any) => (c.type === "text" ? c.text : "")).join("");
    if (res.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: res.content });
  }
  return parseJson(text);
}

export async function readBill(image: string) {
  const prompt = `You are reading a photo of a purchase bill, receipt or invoice, or a screenshot of an online order page such as Amazon. For an order screenshot, bill_date is the order date and shop is the store name.
Return ONLY a JSON object. Use null when not shown.
{
  "shop": string or null,
  "order_number": string or null,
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

// Reads a batch of photos for building an assembly such as a custom PC.
// "start" is the number of the first photo in this batch, so photo numbers stay the same across batches.
export async function readBuildPhotos(images: string[], start: number) {
  const end = start + images.length - 1;
  const prompt = `You are helping record the parts of a custom computer (or a similar assembly) for an inventory.
The photos are numbered ${start} to ${end}, in the order shown. The photos can be dark or blurry.
Each photo shows one or more of: a part or its box, a label with a model or serial number, a purchase bill or invoice (a screenshot of an online order page such as Amazon counts as a bill), a screenshot of a product page (treat it as information about a part), the whole assembled build, or something else.

Return ONLY a JSON object:
{
  "photos": [ { "index": ${start}, "kind": "component" or "sticker" or "bill" or "whole" or "other", "about": "very short note, e.g. RTX 4070 box" } ],
  "components": [
    {
      "type": "motherboard" or "cpu" or "gpu" or "ram" or "storage" or "psu" or "case" or "cooler" or "fan" or "monitor" or "other",
      "name": "short name with brand and model, e.g. ASUS TUF Gaming B650 motherboard",
      "brand": string or null,
      "model": string or null,
      "serial_number": string or null,
      "serial_uncertain": true or false,
      "specs": { "key": "value" },
      "photo_indexes": [numbers of the photos that show this part],
      "confidence": "high" or "medium" or "low"
    }
  ],
  "bills": [
    {
      "photo_index": number,
      "shop": string or null,
      "bill_date": "YYYY-MM-DD" or null,
      "currency": "3-letter code" or null,
      "total": number or null,
      "warranty_months": number or null,
      "lines": [ { "description": string, "amount": number or null, "quantity": number or null } ]
    }
  ]
}

Rules:
- One entry in "components" per physical part. A photo of a box and a photo of the serial label of the same part belong to one entry.
- If you cannot tell which part a label belongs to, still list it as its own entry with confidence "low".
- Copy model and serial numbers exactly as printed. If a character is unclear, give your best reading and set serial_uncertain to true. Never invent a value you cannot see.
- Do not guess prices, dates or warranty. Only copy them from a bill.
- If a photo is not about any part or bill, give it the kind "other".`;
  return ask([...images.map(imageBlock), { type: "text", text: prompt }], 4000);
}

// Combines what was read from all the batches: removes duplicates and works out
// which bill line pays for which part. Text only, so it is quick and cheap.
export async function mergeBuild(extractions: any[]) {
  const prompt = `Below is what was read from several batches of photos of a custom computer's parts and bills. Photo numbers are the same across batches.

${JSON.stringify(extractions)}

Combine it into one list of parts.
- If the same part appears in more than one batch (same serial number, or same brand and model), merge it into one entry and join its photo_indexes.
- For each part, find the bill line that most likely paid for it (match by brand, model or description). Copy the price, date, shop, currency and warranty from the bill. If no bill line matches, leave those null. Never invent a price.
- If a bill's total is for several parts and no line amounts are given, leave the price null and say so in check_reason.
- Put a short reason in check_reason when the person should double-check the part, for example a hard-to-read serial number or an uncertain match. Otherwise use null.

Return ONLY a JSON object:
{
  "build_name": "short name for the whole build, e.g. Custom PC",
  "components": [
    {
      "type": string,
      "name": string,
      "brand": string or null,
      "model": string or null,
      "serial_number": string or null,
      "serial_uncertain": true or false,
      "specs": { "key": "value" },
      "photo_indexes": [numbers],
      "bill_photo_index": number or null,
      "price": number or null,
      "currency": string or null,
      "shop": string or null,
      "purchase_date": "YYYY-MM-DD" or null,
      "warranty_months": number or null,
      "check_reason": string or null
    }
  ],
  "unmatched_bill_indexes": [numbers of bill photos that no part was matched to],
  "whole_photo_indexes": [numbers of photos that show the whole assembled build],
  "notes": string or null
}`;
  return ask([{ type: "text", text: prompt }], 6000);
}

// Quick first look at the photos: is it one item, or several? Cheap, and it decides which screen comes next.
export async function triage(images: string[]) {
  const prompt = `You are looking at ${images.length} photo${images.length === 1 ? "" : "s"} for an inventory app.
Estimate how many DIFFERENT physical items are shown across all the photos.
Photos of the same item from different angles, its sticker or label, its box, its bill, or an online order or product page for it all count as ONE item.

Return ONLY a JSON object:
{
  "distinct_items": number (your best estimate; use 1 if it is plausibly a single item),
  "likely": "separate" or "assembled" or null,
  "clothing": true if most of the photos show clothes, shoes, bags or other things worn (for a wardrobe), otherwise false,
  "summary": "one short sentence for the person, for example: I can see 5 similar Wi-Fi access points lined up."
}

"assembled" means the items are different kinds of parts that together make one thing (for example the motherboard, graphics card and memory of one computer).
"separate" means independent things, or many of the same kind (books, tools, devices).
Use null for "likely" when there is only one item.`;
  return ask([...images.map(imageBlock), { type: "text", text: prompt }], 400);
}

// Reads several separate items that are lined up or shelved together: books, tools, access points, and so on.
// "start" is the number of the first photo in this batch, so photo numbers stay the same across batches.
export async function readMany(images: string[], start: number, categories: string[]) {
  const end = start + images.length - 1;
  const prompt = `You are looking at ${images.length} photo${images.length === 1 ? "" : "s"} showing several separate items together, for example books on a shelf, tools laid out, or devices lined up with their labels facing the camera. The photos are numbered ${start} to ${end}, in the order shown. They can be dark or blurry.
List every item you can identify, one entry per physical item, from left to right and top to bottom.

Return ONLY a JSON object:
{
  "category": "the best match from this list: ${categories.join(" | ")}. If none fits, a short new category name",
  "group_name": "what these items are, for example Wi-Fi access points" or null,
  "items": [
    {
      "name": "short name: brand and model for a product, the title for a book, size and type for a tool, for example 13 mm combination wrench",
      "brand": "the brand, or the author for a book" or null,
      "model": string or null,
      "serial_number": string or null,
      "serial_uncertain": true if any character of the serial number is hard to read, otherwise false,
      "specs": { "key": "value" },
      "uncertain": true if any part of the name was hard to read, otherwise false,
      "photo_index": number
    }
  ],
  "unreadable_count": number of items you can see but cannot identify
}

Rules:
- Only use what is printed or clearly visible. Never invent a serial number, model, title or size.
- Copy serial numbers exactly as printed. If a character is unclear, give your best reading and set serial_uncertain to true.
- If two items look identical and have no readable text that tells them apart, still list both.
- If photos overlap, list an item only once.
- Do not list the shelf, table or box itself.`;
  return ask([...images.map(imageBlock), { type: "text", text: prompt }], 8000);
}

// ----- Wardrobe (from the Family Closet project) -----

// Describes one garment from a photo and picks the closet it belongs in.
export async function analyzeClothing(image: string, closets: string[], itemTypes: string[]) {
  const prompt = `You catalogue clothing photos for a family wardrobe app.
Describe the garment or item in this photo.
Existing closets: ${closets.join(", ")}.
Return ONLY a JSON object: {"name": short plain name like "Navy slim-fit blazer", "type": one of ${itemTypes.join("|")}, "colors": up to 3 plain color names, "pattern": "solid" or the pattern name, "formality": 1 (very casual) to 5 (very formal), "closet": the best existing closet name exactly as written, or a new short closet name only if none fit}`;
  return ask([imageBlock(image), { type: "text", text: prompt }], 400);
}

const STYLIST = `You are a personal stylist for a family wardrobe. Use only the items provided, referenced by id.
Styling principles:
- Match the outfit's formality to the event; keep every piece within one formality level of the others.
- Build around one statement piece and keep the rest quiet.
- Neutrals (black, white, grey, navy, beige, brown) pair with everything. For colour, use analogous or complementary pairs and no more than three colours in total.
- Avoid two competing patterns; pair a pattern with solids.
- Make each outfit complete: a top and bottom, or a dress or traditional outfit, plus outerwear, footwear and an accessory when the wardrobe has them.
- Offer up to three clearly different outfits.
Reply with one JSON object and nothing else: {"outfits":[{"title":"short name","itemIds":["id",...],"why":"one or two sentences on the colour and formality logic"}],"note":"optional: what the wardrobe is missing for this event"}`;

export async function suggestOutfits(event: string, personName: string, items: any[]) {
  const list = items.map((i) => ({ id: i.id, name: i.name, type: i.type, colors: i.colors, pattern: i.pattern, formality: i.formality, closet: i.closet }));
  const res = await client().messages.create({
    model: MODEL,
    max_tokens: 1500,
    system: STYLIST,
    messages: [{ role: "user", content: `Dress ${personName} for: ${event}\n\nWardrobe:\n${JSON.stringify(list)}` }],
  });
  const text = res.content.map((c: any) => (c.type === "text" ? c.text : "")).join("");
  return parseJson(text);
}

// Reads books from photos of shelves, stacks or covers. Each book becomes its own entry.
// "start" is the number of the first photo in this batch, so photo numbers stay the same across batches.
export async function readBooks(images: string[], start: number) {
  const end = start + images.length - 1;
  const prompt = `You are looking at ${images.length} photo${images.length === 1 ? "" : "s"} of books: a shelf, a stack, or a few books laid out. The photos are numbered ${start} to ${end}, in the order shown.
List every book you can identify, one entry per book, from left to right and top to bottom.

Return ONLY a JSON object:
{
  "books": [
    {
      "title": "the title as printed",
      "author": string or null,
      "isbn": string or null,
      "uncertain": true if any part of the title or author was hard to read, otherwise false,
      "photo_index": number
    }
  ],
  "unreadable_count": number of books you can see but cannot read a title for
}

Rules:
- Read titles and authors from the spines or covers. Only use what is printed. If the author is not visible, use null.
- Give an ISBN only if its digits are clearly printed. Otherwise null.
- If the same title appears twice (two copies), list it twice.
- If photos overlap, list a book only once.
- Do not guess a title you cannot read. Count it in unreadable_count instead.`;
  return ask([...images.map(imageBlock), { type: "text", text: prompt }], 6000);
}
