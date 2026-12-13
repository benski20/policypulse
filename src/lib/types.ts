export type PolicyKind = "bill" | "executive_order" | "rule" | "proposed_rule";

export type Stage =
  | "introduced"
  | "committee"
  | "passed_one"
  | "passed_both"
  | "enacted"
  | "failed"
  | "proposed"
  | "final"
  | "signed";

export interface Milestone {
  date: string; // YYYY-MM-DD
  label: string;
}

export interface Policy {
  id: string;
  kind: PolicyKind;
  jurisdiction: string; // "Federal" or a state name
  identifier: string; // e.g. "H.R. 1234", "EO 14xxx", "FR 2026-12345"
  title: string;
  summary?: string;
  latestAction?: string;
  date: string; // most recent activity, YYYY-MM-DD
  introducedDate?: string;
  stage: Stage;
  source: "Congress.gov" | "Federal Register" | "Open States" | "Curated";
  sourceUrl: string;
  agencies?: string[];
  sponsor?: string;
  cosponsorCount?: number;
  committees?: string[];
  policyArea?: string;
  industries: string[]; // industry ids
  milestones?: Milestone[];
  historical?: boolean;
  /** Shown when full detail could not be loaded from the source. */
  notice?: string;
}

export type Direction = "positive" | "negative" | "mixed";
export type ExposureLevel = "high" | "medium" | "low";
export type ExposureReason =
  | "products"
  | "subsidies"
  | "regulation"
  | "supply_chain"
  | "contracts";

export interface IndustryImpact {
  name: string;
  direction: Direction;
  rationale: string;
}

export interface CompanyExposure {
  ticker: string;
  name: string;
  exposure: ExposureLevel;
  direction: Direction;
  reasons: ExposureReason[];
  explanation: string;
  /** Verbatim quote from the official text, present only when verified. */
  evidence?: string;
}

export interface Scenarios {
  ifEnacted: string;
  ifStalled: string;
  /** Concrete signals that would change the outlook (votes, comment deadlines, court dates). */
  watchFor: string[];
}

export interface Analysis {
  summary: string;
  scenarios?: Scenarios;
  industries: IndustryImpact[];
  companies: CompanyExposure[];
  caveats: string;
  method: "claude" | "keyword" | "curated";
  /** Whether Claude read the official text, not just the title and summary. */
  hadText?: boolean;
  /** Companies removed because their ticker returned no market data. */
  droppedTickers?: number;
}

export interface PricePoint {
  date: string; // YYYY-MM-DD
  close: number;
}

export interface PriceSeries {
  ticker: string;
  name: string;
  points: PricePoint[];
}
