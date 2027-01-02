// Shared wardrobe settings, taken from the Family Closet project.
export const DEFAULT_CLOSETS = ["Business wear", "Party wear", "Night wear", "Casual wear", "Sportswear", "Traditional wear"];
export const ITEM_TYPES = ["top", "bottom", "dress", "outerwear", "footwear", "accessory", "traditional", "nightwear", "other"];
// Order used when showing an outfit from head to toe
export const TYPE_ORDER = ["outerwear", "dress", "traditional", "top", "nightwear", "bottom", "footwear", "accessory", "other"];
export const EVENTS = ["Office day", "Wedding", "Dinner out", "Casual weekend", "Birthday party", "School event", "Festival"];

export type Wardrobe = {
  type: string;
  colors: string[];
  pattern: string;
  formality: number;
  owner_id: string;
};

export type Person = { id: string; name: string; kind: "adult" | "child"; user_id: string | null };
