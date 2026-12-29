export const CURRENCIES = ["AED", "INR", "USD", "EUR", "GBP", "SAR", "QAR", "KWD", "OMR", "BHD"];

// The language is chosen once at setup. The screens are English for now;
// the choice is stored so translations can be added later.
export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ar", label: "العربية" },
  { code: "ml", label: "മലയാളം" },
  { code: "hi", label: "हिन्दी" },
];

// Asset categories that already exist in your ERPNext.
// Edit this list to match your own ERPNext.
export const ERPNEXT_EXISTING_CATEGORIES = [
  "Tools and Toolkits",
  "Specialty Tools",
  "Work Floor Furniture and Fixtures",
  "Network Equipment",
  "Office Electronic Equipment",
  "Office Furniture",
  "Other Equipment",
  "Computer Equipment",
  "Electric Tools",
  "Pneumatic Tools",
  "Motor Vehicles",
];

// Extra categories suggested for a workshop. These are NOT in ERPNext yet,
// so the export lists them under "Missing categories" until you create them.
export const ERPNEXT_NEW_CATEGORIES = [
  "Diagnostic Equipment",
  "Lifting Equipment",
  "Workshop Machinery",
  "Compressors and Air Systems",
  "Safety and Fire Equipment",
  "Air Conditioning and Appliances",
];

// Starting categories for a home household
export const HOME_CATEGORIES = [
  "Electronics",
  "Appliances",
  "Furniture",
  "Computers",
  "Tools",
  "Kitchen",
  "Clothing",
  "Toys and Games",
  "Documents",
  "Books",
  "Other",
];
