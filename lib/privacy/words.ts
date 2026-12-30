import type { Action, Label, Level, ReviewRequest, ReviewState } from "./types";

// Words for backend names. A name this file does not know is shown as sent.
const say = (words: Record<string, string>) => (name: string) => words[name] ?? name;

export const typeName = say({
  CREDIT_CARD: "Card number",
  CRYPTO: "Crypto wallet",
  EMAIL_ADDRESS: "Email address",
  IBAN_CODE: "IBAN",
  IN_AADHAAR: "Aadhaar number",
  IN_IFSC: "IFSC code",
  IN_PAN: "PAN",
  IN_UPI_ID: "UPI ID",
  IP_ADDRESS: "IP address",
  MEDICAL_LICENSE: "Medical licence",
  PERSON: "Person name",
  PHONE_NUMBER: "Phone number",
  UK_NHS: "NHS number",
  US_BANK_NUMBER: "US bank account",
  US_DRIVER_LICENSE: "US driving licence",
  US_ITIN: "US ITIN",
  US_PASSPORT: "US passport",
  US_SSN: "US social security number",
});

export const LABEL_TEXT: Record<Label, string> = {
  employee: "Employee",
  customer: "Customer",
  business_contact: "Business contact",
  public_figure: "Public figure",
  sample_data: "Sample data",
  unknown: "Unknown person",
};

export const ACTION_TEXT: Record<Action, string> = {
  keep: "Keep readable",
  partial: "Show part of it",
  alias: "Replace with an alias",
  tag: "Remove, leave the type",
};

export const LEVEL_TEXT: Record<Level, string> = {
  platform: "Platform policy",
  organisation: "Organisation policy",
  category: "Category policy",
  exception: "Accepted exception",
  mark: "Marked by a person",
};

type Tone = "ok" | "warn" | "bad" | "busy" | "idle";
export const STATE: Record<ReviewState, { text: string; tone: Tone }> = {
  evaluating: { text: "Checking personal data…", tone: "busy" },
  admin_decision: { text: "Waiting for an admin", tone: "warn" },
  uploader_review: { text: "Waiting for approval", tone: "warn" },
  releasing: { text: "Approved, being released…", tone: "busy" },
  released: { text: "Approved", tone: "ok" },
  rejected: { text: "Rejected", tone: "bad" },
};

export const REQUEST_TEXT: Record<ReviewRequest["kind"], string> = {
  exception: "Exception",
  manual_review: "Manual review",
  locked_correction: "Correction of a locked type",
  uncertain: "Uncertain detections",
};

export const KINDS = [
  "viewed",
  "corrected",
  "correction_requested",
  "marked",
  "undone",
  "requested",
  "withdrawn",
  "decided",
  "approved",
  "released",
  "rejected",
  "evaluated",
  "evaluated_again",
  "exception_lapsed",
  "re_evaluated",
  "policy_saved",
  "category_added",
  "category_changed",
] as const;

export const kindText = say({
  viewed: "Opened the text",
  corrected: "Corrected a detection",
  correction_requested: "Asked to open a locked type",
  marked: "Marked missed personal data",
  undone: "Took a change back",
  requested: "Sent a request",
  withdrawn: "Withdrew a request",
  decided: "Decided a request",
  approved: "Approved",
  released: "Released to the index",
  rejected: "Rejected",
  evaluated: "Checked for personal data",
  evaluated_again: "Started the check again",
  exception_lapsed: "An exception ended",
  re_evaluated: "Sent to review again",
  policy_saved: "Saved a policy",
  category_added: "Added a category",
  category_changed: "Changed a category",
});
