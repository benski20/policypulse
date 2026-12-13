import type { Analysis, Policy } from "./types";

/**
 * Hand-curated historical case studies. These power the "Historical" view and
 * let the timeline chart show how markets moved around real milestones.
 */
export interface HistoricalCase {
  policy: Policy;
  analysis: Analysis;
  question: string;
}

export const HISTORICAL_CASES: HistoricalCase[] = [
  {
    question: "What happened to semiconductor stocks around the CHIPS and Science Act?",
    policy: {
      id: "hist-chips-act",
      kind: "bill",
      jurisdiction: "Federal",
      identifier: "H.R. 4346 (117th)",
      title: "CHIPS and Science Act",
      summary:
        "Provides roughly $52.7 billion for domestic semiconductor manufacturing, research and workforce development, including about $39 billion in manufacturing incentives, and creates a 25% investment tax credit for semiconductor manufacturing facilities. Recipients face limits on expanding advanced chip capacity in certain countries of concern.",
      date: "2022-08-09",
      stage: "enacted",
      source: "Curated",
      sourceUrl: "https://www.congress.gov/bill/117th-congress/house-bill/4346",
      policyArea: "Science, Technology, Communications",
      industries: ["semiconductors"],
      historical: true,
      milestones: [
        { date: "2022-07-27", label: "Passed Senate" },
        { date: "2022-07-28", label: "Passed House" },
        { date: "2022-08-09", label: "Signed into law" },
      ],
    },
    analysis: {
      method: "curated",
      summary:
        "Direct grants and a 25% investment tax credit lower the cost of building chip fabs in the United States. Companies with large planned U.S. manufacturing projects are the most directly exposed.",
      industries: [
        {
          name: "Semiconductors",
          direction: "positive",
          rationale: "Manufacturing incentives and tax credits reduce the cost of new U.S. fabrication capacity.",
        },
        {
          name: "Semiconductor equipment",
          direction: "positive",
          rationale: "New fab construction drives demand for wafer fabrication equipment.",
        },
      ],
      companies: [
        {
          ticker: "INTC",
          name: "Intel",
          exposure: "high",
          direction: "positive",
          reasons: ["subsidies", "products"],
          explanation: "Largest U.S.-based chip manufacturer with major announced domestic fab investments eligible for grants and the investment credit.",
        },
        {
          ticker: "MU",
          name: "Micron Technology",
          exposure: "high",
          direction: "positive",
          reasons: ["subsidies", "products"],
          explanation: "U.S. memory maker that announced large domestic manufacturing expansions after passage.",
        },
        {
          ticker: "TSM",
          name: "Taiwan Semiconductor",
          exposure: "medium",
          direction: "mixed",
          reasons: ["subsidies", "regulation"],
          explanation: "Building fabs in Arizona that can qualify for incentives, but recipients accept limits on advanced expansion in countries of concern.",
        },
        {
          ticker: "AMAT",
          name: "Applied Materials",
          exposure: "medium",
          direction: "positive",
          reasons: ["supply_chain"],
          explanation: "Supplies the equipment new fabs need, so it benefits indirectly from construction.",
        },
        {
          ticker: "NVDA",
          name: "NVIDIA",
          exposure: "low",
          direction: "mixed",
          reasons: ["supply_chain"],
          explanation: "Fabless designer: does not build fabs itself, but could benefit from more domestic manufacturing capacity over time.",
        },
      ],
      caveats:
        "Grant awards were negotiated and announced over the following years, so much of the effect was not knowable at signing. Chip stocks in 2022 were also driven by an inventory downturn and broader market moves.",
    },
  },
  {
    question: "How did clean energy and pharma stocks react to the Inflation Reduction Act?",
    policy: {
      id: "hist-inflation-reduction-act",
      kind: "bill",
      jurisdiction: "Federal",
      identifier: "H.R. 5376 (117th)",
      title: "Inflation Reduction Act of 2022",
      summary:
        "Extends and expands clean energy tax credits (including production and investment credits and a new advanced manufacturing production credit), revises the EV tax credit with domestic sourcing requirements, lets Medicare negotiate prices for certain drugs, and adds a 15% corporate minimum tax and a 1% excise tax on stock buybacks.",
      date: "2022-08-16",
      stage: "enacted",
      source: "Curated",
      sourceUrl: "https://www.congress.gov/bill/117th-congress/house-bill/5376",
      policyArea: "Taxation",
      industries: ["renewables", "ev", "healthcare", "utilities"],
      historical: true,
      milestones: [
        { date: "2022-07-27", label: "Senate deal announced" },
        { date: "2022-08-07", label: "Passed Senate" },
        { date: "2022-08-12", label: "Passed House" },
        { date: "2022-08-16", label: "Signed into law" },
      ],
    },
    analysis: {
      method: "curated",
      summary:
        "The law created long-dated tax credits for solar, wind, storage and domestic clean-energy manufacturing, which was broadly positive for renewable developers and U.S. solar manufacturers. Medicare drug price negotiation was a long-term headwind for large pharmaceutical companies.",
      industries: [
        {
          name: "Renewable Energy",
          direction: "positive",
          rationale: "Ten-year visibility on production and investment credits, plus manufacturing credits for U.S.-made components.",
        },
        {
          name: "Electric Vehicles",
          direction: "mixed",
          rationale: "Removed the per-manufacturer cap on EV credits but added battery and mineral sourcing requirements.",
        },
        {
          name: "Healthcare & Pharma",
          direction: "negative",
          rationale: "Medicare can negotiate prices for selected high-spend drugs starting later in the decade.",
        },
      ],
      companies: [
        {
          ticker: "FSLR",
          name: "First Solar",
          exposure: "high",
          direction: "positive",
          reasons: ["subsidies", "products"],
          explanation: "U.S.-based solar module manufacturer, directly eligible for the advanced manufacturing production credit.",
        },
        {
          ticker: "ENPH",
          name: "Enphase Energy",
          exposure: "high",
          direction: "positive",
          reasons: ["subsidies", "products"],
          explanation: "Residential solar inverter maker. Extended homeowner credits support demand.",
        },
        {
          ticker: "NEE",
          name: "NextEra Energy",
          exposure: "medium",
          direction: "positive",
          reasons: ["subsidies"],
          explanation: "Large renewable developer whose project economics depend on production and investment tax credits.",
        },
        {
          ticker: "TSLA",
          name: "Tesla",
          exposure: "medium",
          direction: "mixed",
          reasons: ["subsidies", "supply_chain"],
          explanation: "Buyers regained access to EV credits after the manufacturer cap was removed, but sourcing rules limit eligibility for some models.",
        },
        {
          ticker: "PFE",
          name: "Pfizer",
          exposure: "medium",
          direction: "negative",
          reasons: ["regulation"],
          explanation: "Large Medicare drug revenue makes it exposed to future negotiated prices.",
        },
        {
          ticker: "MRK",
          name: "Merck & Co.",
          exposure: "medium",
          direction: "negative",
          reasons: ["regulation"],
          explanation: "Top-selling drugs with heavy Medicare usage were likely candidates for negotiation.",
        },
      ],
      caveats:
        "Solar stocks had already moved sharply on the surprise July 27 deal announcement, before any vote. Pharma effects begin years after enactment, so short-window price moves understate or misstate them.",
    },
  },
  {
    question: "Did infrastructure and materials stocks move on the bipartisan infrastructure law?",
    policy: {
      id: "hist-infrastructure-act",
      kind: "bill",
      jurisdiction: "Federal",
      identifier: "H.R. 3684 (117th)",
      title: "Infrastructure Investment and Jobs Act",
      summary:
        "Authorizes about $1.2 trillion for transportation and infrastructure, including roughly $550 billion in new federal spending on roads, bridges, rail, transit, water systems, the power grid, broadband and EV charging.",
      date: "2021-11-15",
      stage: "enacted",
      source: "Curated",
      sourceUrl: "https://www.congress.gov/bill/117th-congress/house-bill/3684",
      policyArea: "Transportation and Public Works",
      industries: ["infrastructure", "telecom", "ev", "utilities"],
      historical: true,
      milestones: [
        { date: "2021-08-10", label: "Passed Senate" },
        { date: "2021-11-05", label: "Passed House" },
        { date: "2021-11-15", label: "Signed into law" },
      ],
    },
    analysis: {
      method: "curated",
      summary:
        "Multi-year federal funding for roads, bridges and public works supports demand for construction aggregates, heavy equipment and equipment rental.",
      industries: [
        {
          name: "Infrastructure & Construction",
          direction: "positive",
          rationale: "Large, multi-year increase in federal highway and public works spending.",
        },
        {
          name: "Telecommunications",
          direction: "mixed",
          rationale: "About $65 billion for broadband deployment, distributed through state programs over several years.",
        },
      ],
      companies: [
        {
          ticker: "VMC",
          name: "Vulcan Materials",
          exposure: "high",
          direction: "positive",
          reasons: ["contracts", "products"],
          explanation: "Largest U.S. producer of construction aggregates, a core input to road and bridge work.",
        },
        {
          ticker: "MLM",
          name: "Martin Marietta Materials",
          exposure: "high",
          direction: "positive",
          reasons: ["contracts", "products"],
          explanation: "Major aggregates and cement supplier with heavy exposure to public infrastructure.",
        },
        {
          ticker: "CAT",
          name: "Caterpillar",
          exposure: "medium",
          direction: "positive",
          reasons: ["products"],
          explanation: "Construction equipment demand rises with public works activity.",
        },
        {
          ticker: "URI",
          name: "United Rentals",
          exposure: "medium",
          direction: "positive",
          reasons: ["supply_chain"],
          explanation: "Equipment rental demand tracks construction volumes.",
        },
      ],
      caveats:
        "Spending flows out over many years through state programs, so the near-term stock reaction mostly reflects expectations. Rising rates and inflation in late 2021 also moved these stocks.",
    },
  },
  {
    question: "How did regional banks react to the 2018 rollback of Dodd-Frank rules?",
    policy: {
      id: "hist-dodd-frank-rollback",
      kind: "bill",
      jurisdiction: "Federal",
      identifier: "S. 2155 (115th)",
      title: "Economic Growth, Regulatory Relief, and Consumer Protection Act",
      summary:
        "Raises the asset threshold for enhanced Federal Reserve supervision of bank holding companies from $50 billion to $250 billion, exempts small banks from the Volcker Rule, and eases capital, stress-testing and mortgage-reporting requirements for smaller and mid-size lenders.",
      date: "2018-05-24",
      stage: "enacted",
      source: "Curated",
      sourceUrl: "https://www.congress.gov/bill/115th-congress/senate-bill/2155",
      policyArea: "Finance and Financial Sector",
      industries: ["banking"],
      historical: true,
      milestones: [
        { date: "2018-03-14", label: "Passed Senate" },
        { date: "2018-05-22", label: "Passed House" },
        { date: "2018-05-24", label: "Signed into law" },
      ],
    },
    analysis: {
      method: "curated",
      summary:
        "Mid-size banks between $50 billion and $250 billion in assets were released from the strictest supervision, lowering compliance costs and freeing capital. The largest banks were largely unaffected.",
      industries: [
        { name: "Banking & Financial Services", direction: "positive", rationale: "Lower compliance and capital costs for regional and community banks." },
      ],
      companies: [
        { ticker: "ZION", name: "Zions Bancorporation", exposure: "high", direction: "positive", reasons: ["regulation"], explanation: "Just above the old $50 billion threshold, so among the most directly relieved of enhanced supervision and stress tests." },
        { ticker: "KEY", name: "KeyCorp", exposure: "medium", direction: "positive", reasons: ["regulation"], explanation: "Regional bank inside the $50–250 billion band whose supervisory requirements were eased." },
        { ticker: "RF", name: "Regions Financial", exposure: "medium", direction: "positive", reasons: ["regulation"], explanation: "Regional bank inside the $50–250 billion band whose supervisory requirements were eased." },
        { ticker: "CFG", name: "Citizens Financial", exposure: "medium", direction: "positive", reasons: ["regulation"], explanation: "Regional bank inside the $50–250 billion band whose supervisory requirements were eased." },
        { ticker: "MTB", name: "M&T Bank", exposure: "medium", direction: "positive", reasons: ["regulation"], explanation: "Regional bank inside the $50–250 billion band whose supervisory requirements were eased." },
      ],
      caveats:
        "Bank stocks also respond strongly to interest rates and the economy, and the law's effects depended on how regulators implemented it over the following year.",
    },
  },
  {
    question: "What happened to steelmakers and automakers after the 2018 steel tariffs?",
    policy: {
      id: "hist-steel-tariffs",
      kind: "executive_order",
      jurisdiction: "Federal",
      identifier: "Proclamation 9705",
      title: "Section 232 Tariffs on Steel Imports",
      summary:
        "Imposes a 25% tariff on imported steel under Section 232 of the Trade Expansion Act of 1962, citing national security, with country exemptions negotiated afterward.",
      date: "2018-03-08",
      stage: "signed",
      source: "Curated",
      sourceUrl: "https://www.federalregister.gov/documents/2018/03/15/2018-05478/adjusting-imports-of-steel-into-the-united-states",
      agencies: ["Executive Office of the President"],
      industries: ["trade", "infrastructure", "ev"],
      historical: true,
      milestones: [
        { date: "2018-03-01", label: "Tariffs announced" },
        { date: "2018-03-08", label: "Proclamation signed" },
        { date: "2018-03-23", label: "Tariffs take effect" },
      ],
    },
    analysis: {
      method: "curated",
      summary:
        "A 25% tariff on imported steel raised domestic steel prices, helping U.S. steelmakers while raising input costs for heavy steel users such as automakers.",
      industries: [
        { name: "Steel", direction: "positive", rationale: "Protection from imports allowed domestic producers to raise prices and utilization." },
        { name: "Automakers", direction: "negative", rationale: "Higher steel costs feed directly into vehicle production costs." },
      ],
      companies: [
        { ticker: "NUE", name: "Nucor", exposure: "high", direction: "positive", reasons: ["products"], explanation: "Largest U.S. steel producer, selling into a market shielded from imports." },
        { ticker: "STLD", name: "Steel Dynamics", exposure: "high", direction: "positive", reasons: ["products"], explanation: "Domestic steelmaker that benefits from higher U.S. steel prices." },
        { ticker: "F", name: "Ford Motor", exposure: "medium", direction: "negative", reasons: ["supply_chain"], explanation: "Large buyer of steel; higher domestic prices raise production costs." },
        { ticker: "GM", name: "General Motors", exposure: "medium", direction: "negative", reasons: ["supply_chain"], explanation: "Large buyer of steel; higher domestic prices raise production costs." },
      ],
      caveats:
        "Markets were also reacting to broader trade-war fears in 2018, which hit many industrial and auto stocks regardless of steel exposure.",
    },
  },
];

export const HISTORICAL_BY_ID = new Map(HISTORICAL_CASES.map((c) => [c.policy.id, c]));
