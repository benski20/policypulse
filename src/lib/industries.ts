import type { Analysis, CompanyExposure, ExposureReason } from "./types";

export interface Company {
  ticker: string;
  name: string;
}

export interface Industry {
  id: string;
  name: string;
  keywords: RegExp;
  companies: Company[];
  /** Default way companies in this industry tend to be exposed to policy. */
  defaultReason: ExposureReason;
}

/**
 * A small, hand-picked taxonomy. Representative companies are large, liquid
 * names commonly used as industry bellwethers; they are not recommendations.
 */
export const INDUSTRIES: Industry[] = [
  {
    id: "semiconductors",
    name: "Semiconductors",
    keywords: /\b(semiconductor|microchip|chips? act|microelectronic|chipmak|fabrication facilit|foundr(y|ies))/i,
    defaultReason: "products",
    companies: [
      { ticker: "INTC", name: "Intel" },
      { ticker: "NVDA", name: "NVIDIA" },
      { ticker: "MU", name: "Micron Technology" },
      { ticker: "TSM", name: "Taiwan Semiconductor" },
      { ticker: "AMAT", name: "Applied Materials" },
    ],
  },
  {
    id: "renewables",
    name: "Renewable Energy",
    keywords: /\b(solar|renewable|wind (energy|power|turbine)|clean energy|photovoltaic|geothermal|clean electricity)/i,
    defaultReason: "subsidies",
    companies: [
      { ticker: "FSLR", name: "First Solar" },
      { ticker: "ENPH", name: "Enphase Energy" },
      { ticker: "NEE", name: "NextEra Energy" },
      { ticker: "RUN", name: "Sunrun" },
    ],
  },
  {
    id: "ev",
    name: "Electric Vehicles",
    keywords: /\b(electric vehicles?|EV charging|charging station|zero[- ]emission vehicle|battery (manufactur|storage|cell)|lithium)/i,
    defaultReason: "subsidies",
    companies: [
      { ticker: "TSLA", name: "Tesla" },
      { ticker: "GM", name: "General Motors" },
      { ticker: "F", name: "Ford Motor" },
      { ticker: "RIVN", name: "Rivian Automotive" },
    ],
  },
  {
    id: "oil_gas",
    name: "Oil & Gas",
    keywords: /\b(oil|natural gas|petroleum|drilling|pipeline|LNG|offshore lease|fossil fuel|crude|methane|fracking|hydraulic fracturing)\b/i,
    defaultReason: "regulation",
    companies: [
      { ticker: "XOM", name: "Exxon Mobil" },
      { ticker: "CVX", name: "Chevron" },
      { ticker: "COP", name: "ConocoPhillips" },
      { ticker: "KMI", name: "Kinder Morgan" },
    ],
  },
  {
    id: "utilities",
    name: "Utilities",
    keywords: /\b(electric utilit|utilities|power grid|electric grid|transmission line|power plant|ratepayer|nuclear (power|energy|reactor))/i,
    defaultReason: "regulation",
    companies: [
      { ticker: "DUK", name: "Duke Energy" },
      { ticker: "SO", name: "Southern Company" },
      { ticker: "AEP", name: "American Electric Power" },
      { ticker: "NEE", name: "NextEra Energy" },
    ],
  },
  {
    id: "banking",
    name: "Banking & Financial Services",
    keywords: /\b(bank(s|ing)?|financial institution|lending|lender|deposit insurance|capital requirement|credit card|securities|broker[- ]dealer|consumer financial)\b/i,
    defaultReason: "regulation",
    companies: [
      { ticker: "JPM", name: "JPMorgan Chase" },
      { ticker: "BAC", name: "Bank of America" },
      { ticker: "WFC", name: "Wells Fargo" },
      { ticker: "GS", name: "Goldman Sachs" },
    ],
  },
  {
    id: "crypto",
    name: "Digital Assets",
    keywords: /\b(digital assets?|crypto(currency|currencies)?|stablecoins?|blockchain|bitcoin)\b/i,
    defaultReason: "regulation",
    companies: [
      { ticker: "COIN", name: "Coinbase" },
      { ticker: "HOOD", name: "Robinhood Markets" },
      { ticker: "MSTR", name: "Strategy (MicroStrategy)" },
    ],
  },
  {
    id: "healthcare",
    name: "Healthcare & Pharma",
    keywords: /\b(drugs?|pharmaceutical|medicare|medicaid|prescription|health insurance|hospital|biologic|vaccine|medical device)/i,
    defaultReason: "regulation",
    companies: [
      { ticker: "UNH", name: "UnitedHealth Group" },
      { ticker: "LLY", name: "Eli Lilly" },
      { ticker: "PFE", name: "Pfizer" },
      { ticker: "MRK", name: "Merck & Co." },
      { ticker: "CVS", name: "CVS Health" },
    ],
  },
  {
    id: "defense",
    name: "Defense & Aerospace",
    keywords: /\b(defense|military|armed forces|national security|missile|munitions|aircraft|shipbuilding|aerospace)\b/i,
    defaultReason: "contracts",
    companies: [
      { ticker: "LMT", name: "Lockheed Martin" },
      { ticker: "RTX", name: "RTX" },
      { ticker: "NOC", name: "Northrop Grumman" },
      { ticker: "GD", name: "General Dynamics" },
    ],
  },
  {
    id: "housing",
    name: "Housing & Real Estate",
    keywords: /\b(housing|mortgage|homebuyer|home ownership|homeowner|real estate|zoning|rental|affordable homes?)\b/i,
    defaultReason: "regulation",
    companies: [
      { ticker: "DHI", name: "D.R. Horton" },
      { ticker: "LEN", name: "Lennar" },
      { ticker: "PHM", name: "PulteGroup" },
      { ticker: "Z", name: "Zillow Group" },
    ],
  },
  {
    id: "tech",
    name: "Big Tech & Internet",
    keywords: /\b(artificial intelligence|\bAI\b|data privacy|online platform|social media|app store|algorithm|cybersecurity|antitrust|section 230|children online)/i,
    defaultReason: "regulation",
    companies: [
      { ticker: "GOOGL", name: "Alphabet" },
      { ticker: "META", name: "Meta Platforms" },
      { ticker: "MSFT", name: "Microsoft" },
      { ticker: "AMZN", name: "Amazon" },
    ],
  },
  {
    id: "telecom",
    name: "Telecommunications",
    keywords: /\b(broadband|spectrum|telecommunication|wireless|5G|internet access|FCC)\b/i,
    defaultReason: "regulation",
    companies: [
      { ticker: "T", name: "AT&T" },
      { ticker: "VZ", name: "Verizon" },
      { ticker: "TMUS", name: "T-Mobile US" },
    ],
  },
  {
    id: "agriculture",
    name: "Agriculture & Food",
    keywords: /\b(agricultur|farm(s|ers|ing)?\b|crop|livestock|food safety|nutrition|USDA|fertilizer|meat|poultry|dairy)/i,
    defaultReason: "subsidies",
    companies: [
      { ticker: "ADM", name: "Archer-Daniels-Midland" },
      { ticker: "DE", name: "Deere & Company" },
      { ticker: "CTVA", name: "Corteva" },
      { ticker: "TSN", name: "Tyson Foods" },
    ],
  },
  {
    id: "infrastructure",
    name: "Infrastructure & Construction",
    keywords: /\b(infrastructure|highway|bridges?|rail(road|way)?|transit|airport|ports?\b|water systems?|construction)\b/i,
    defaultReason: "contracts",
    companies: [
      { ticker: "VMC", name: "Vulcan Materials" },
      { ticker: "MLM", name: "Martin Marietta Materials" },
      { ticker: "CAT", name: "Caterpillar" },
      { ticker: "URI", name: "United Rentals" },
    ],
  },
  {
    id: "trade",
    name: "Retail & Trade-Exposed",
    keywords: /\b(tariffs?|import dut|imports?|trade agreement|customs|country of origin|de minimis|retail)\b/i,
    defaultReason: "supply_chain",
    companies: [
      { ticker: "WMT", name: "Walmart" },
      { ticker: "TGT", name: "Target" },
      { ticker: "NKE", name: "Nike" },
      { ticker: "AAPL", name: "Apple" },
    ],
  },
];

export const INDUSTRY_BY_ID = new Map(INDUSTRIES.map((i) => [i.id, i]));

/**
 * Sector funds used as a second benchmark, so a policy's effect is separated
 * from moves that hit the whole industry. Chosen for long price histories.
 */
export const SECTOR_ETF: Record<string, { ticker: string; name: string }> = {
  semiconductors: { ticker: "SMH", name: "VanEck Semiconductor ETF" },
  renewables: { ticker: "TAN", name: "Invesco Solar ETF" },
  ev: { ticker: "CARZ", name: "First Trust Global Auto Index Fund" },
  oil_gas: { ticker: "XLE", name: "Energy Select Sector SPDR" },
  utilities: { ticker: "XLU", name: "Utilities Select Sector SPDR" },
  banking: { ticker: "KRE", name: "SPDR S&P Regional Banking ETF" },
  healthcare: { ticker: "XLV", name: "Health Care Select Sector SPDR" },
  defense: { ticker: "ITA", name: "iShares U.S. Aerospace & Defense ETF" },
  housing: { ticker: "XHB", name: "SPDR S&P Homebuilders ETF" },
  tech: { ticker: "XLK", name: "Technology Select Sector SPDR" },
  telecom: { ticker: "IYZ", name: "iShares U.S. Telecommunications ETF" },
  agriculture: { ticker: "MOO", name: "VanEck Agribusiness ETF" },
  infrastructure: { ticker: "PAVE", name: "Global X U.S. Infrastructure Development ETF" },
  trade: { ticker: "XRT", name: "SPDR S&P Retail ETF" },
};

/** The sector fund for a company: its own industry first, then the policy's. */
export function sectorEtfFor(ticker: string, policyIndustries: string[] = []) {
  for (const id of [...industriesForTicker(ticker).map((i) => i.id), ...policyIndustries]) {
    if (SECTOR_ETF[id]) return SECTOR_ETF[id];
  }
  return undefined;
}

export function industryName(id: string): string {
  return INDUSTRY_BY_ID.get(id)?.name ?? id;
}

/** Tag text with industry ids by keyword match. */
export function tagIndustries(text: string): string[] {
  // Agency names ("Food and Drug Administration", "Department of Agriculture") are not topics.
  const cleaned = text.replace(/\b(U\.S\. )?(Food and Drug Administration|Department of (Agriculture|Defense|Energy|Housing and Urban Development|Transportation)|Agricultural Marketing Service|Defense Health Agency)\b/gi, " ");
  return INDUSTRIES.filter((i) => i.keywords.test(cleaned)).map((i) => i.id);
}

/** Industries a ticker belongs to in our taxonomy. */
export function industriesForTicker(ticker: string): Industry[] {
  const t = ticker.toUpperCase();
  return INDUSTRIES.filter((i) => i.companies.some((c) => c.ticker === t));
}

export function companyName(ticker: string): string | undefined {
  const t = ticker.toUpperCase();
  for (const i of INDUSTRIES) {
    const c = i.companies.find((c) => c.ticker === t);
    if (c) return c.name;
  }
  return undefined;
}

export const REASON_LABELS: Record<ExposureReason, string> = {
  products: "Makes affected products",
  subsidies: "Subsidies or tax incentives",
  regulation: "Directly regulated",
  supply_chain: "Supply chain or trade",
  contracts: "Government contracts",
};

/**
 * Fallback analysis used when Claude is not configured. Transparent about
 * being a keyword match: it does not guess direction.
 */
export function keywordAnalysis(text: string): Analysis {
  const ids = tagIndustries(text);
  const reasonFromText = (fallback: ExposureReason): ExposureReason => {
    if (/\b(tax credit|incentive|grant|subsid|loan guarantee)/i.test(text)) return "subsidies";
    if (/\b(contract|procure|appropriat)/i.test(text)) return "contracts";
    if (/\b(tariff|import|export|supply chain)/i.test(text)) return "supply_chain";
    return fallback;
  };

  const companies: CompanyExposure[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const ind = INDUSTRY_BY_ID.get(id)!;
    for (const c of ind.companies) {
      if (seen.has(c.ticker)) continue;
      seen.add(c.ticker);
      companies.push({
        ticker: c.ticker,
        name: c.name,
        exposure: "medium",
        direction: "mixed",
        reasons: [reasonFromText(ind.defaultReason)],
        explanation: `Bellwether for ${ind.name}, an industry this policy's text references.`,
      });
    }
  }

  return {
    summary:
      ids.length > 0
        ? `Keyword scan found references to ${ids.map(industryName).join(", ")}.`
        : "No industries in our taxonomy were detected in this policy's title or summary.",
    industries: ids.map((id) => ({
      name: industryName(id),
      direction: "mixed",
      rationale: "Detected by keyword match. Direction of impact not assessed.",
    })),
    companies,
    caveats:
      "This is a keyword match only. It does not read the full text or judge whether the effect is positive or negative. Full AI analysis is temporarily unavailable.",
    method: "keyword",
  };
}
