import type { StatementData, StatementLine } from "@/lib/statements/types";

/*
 * Every facility, patient, insurer, phone number and account on this page is invented.
 * Phone numbers use the 555-01xx fictional range and websites use .example domains.
 */

const lone = { name: "Lone Star Health Benefits", claimNumber: "LSB-26-0447190" };

export const riverbendStatement: StatementData = {
  id: "riverbend-multi-visit",
  country: "US",
  currency: "USD",
  dateStyle: "us",
  facility: {
    name: "Riverbend Regional Medical Center",
    street: "1200 Riverbend Parkway",
    city: "Austin",
    region: "TX",
    postal: "78701",
    phone: "(555) 010-4400",
    website: "billing.riverbend-regional.example",
    taxLabel: "Tax ID 00-0000117",
  },
  patient: {
    name: "Casey Nguyen",
    dateOfBirth: "1964-03-29",
    street: "415 Elm Hollow Drive",
    cityLine: "Austin, TX 78704",
    memberId: "LSB8820415",
    groupId: "GRP-30917",
  },
  payer: lone,
  statementDate: "2026-11-03",
  dueDate: "2026-12-03",
  accountNumber: "RRMC-4471029",
  visits: [
    {
      date: "2026-10-19",
      label: "Outpatient imaging",
      dx: ["M25.561"],
      lines: [
        { rev: "0610", code: "73721", description: "Knee MRI without contrast", qty: 1, charge: 98_000, paid: 29_000, adjustment: 20_000, patient: 49_000 },
        { rev: "0510", code: "99213", description: "Office visit, established", qty: 1, charge: 12_000, paid: 5_000, adjustment: 3_000, patient: 4_000 },
        { rev: "0610", code: "73721", description: "Knee MRI without contrast", qty: 1, charge: 98_000, paid: 29_000, adjustment: 20_000, patient: 49_000 },
      ],
    },
    {
      date: "2026-10-23",
      label: "Emergency department",
      dx: ["J06.9"],
      lines: [
        { rev: "0450", code: "99285", description: "Emergency room visit (Level 5)", qty: 1, charge: 215_000, paid: 140_000, adjustment: 50_000, patient: 25_000 },
        { rev: "0300", code: "80053", description: "Metabolic blood panel", qty: 1, charge: 4_800, paid: 1_400, adjustment: 1_000, patient: 2_400, dx: ["E11.9"] },
        { rev: "0300", code: "82310", description: "Calcium test", qty: 1, charge: 4_500, paid: 1_300, adjustment: 1_000, patient: 2_200, dx: ["E11.9"] },
        { rev: "0300", code: "84132", description: "Potassium test", qty: 1, charge: 4_200, paid: 1_200, adjustment: 1_000, patient: 2_000, dx: ["E11.9"] },
      ],
    },
    {
      date: "2026-10-27",
      label: "Outpatient imaging",
      dx: ["R51.9", "G43.909"],
      lines: [
        { rev: "0611", code: "70553", description: "Brain MRI w/o and w/ contrast", qty: 1, charge: 345_000, paid: 0, adjustment: 0, patient: 345_000, remarks: ["CO-50", "N115"] },
      ],
    },
  ],
  eob: {
    payerName: "Lone Star Health Benefits",
    payerAddress: "PO Box 0147, Austin, TX 78767",
    claimNumber: lone.claimNumber,
    processedDate: "2026-10-31",
    lines: [
      { date: "2026-10-19", code: "73721", description: "Knee MRI without contrast", billed: 98_000, allowed: 78_000, paid: 29_000, owed: 49_000 },
      { date: "2026-10-19", code: "99213", description: "Office visit, established", billed: 12_000, allowed: 9_000, paid: 5_000, owed: 4_000 },
      { date: "2026-10-23", code: "99285", description: "Emergency room visit (Level 5)", billed: 215_000, allowed: 165_000, paid: 140_000, owed: 25_000 },
      { date: "2026-10-23", code: "80053", description: "Metabolic blood panel", billed: 4_800, allowed: 3_800, paid: 1_400, owed: 2_400 },
      { date: "2026-10-23", code: "82310", description: "Calcium test", billed: 4_500, allowed: 3_500, paid: 1_300, owed: 2_200 },
      { date: "2026-10-23", code: "84132", description: "Potassium test", billed: 4_200, allowed: 3_200, paid: 1_200, owed: 2_000 },
      { date: "2026-10-27", code: "70553", description: "Brain MRI w/o and w/ contrast", billed: 345_000, allowed: 0, paid: 0, remarks: ["CO-50", "N115"], owed: 345_000 },
    ],
  },
};

export const lakeshoreDuplicate: StatementData = {
  id: "lakeshore-duplicate",
  country: "US",
  currency: "USD",
  dateStyle: "us",
  facility: {
    name: "Lakeshore Diagnostic Imaging",
    street: "455 Harbor View Avenue, Suite 300",
    city: "Chicago",
    region: "IL",
    postal: "60611",
    phone: "(555) 013-2200",
    website: "pay.lakeshore-imaging.example",
    taxLabel: "Tax ID 00-0000452",
  },
  patient: { name: "Jordan Alvarez", dateOfBirth: "1981-07-14", street: "2210 Wren Court", cityLine: "Evanston, IL 60201", memberId: "PRV5521873", groupId: "GRP-11408" },
  payer: { name: "Prairie Valley Health Plan", claimNumber: "PVH-26-1180423" },
  statementDate: "2026-11-16",
  dueDate: "2026-12-16",
  accountNumber: "LDI-2087741",
  visits: [
    {
      date: "2026-11-02",
      label: "Outpatient imaging",
      dx: ["M54.50"],
      lines: [
        { rev: "0510", code: "99203", description: "Office visit, new patient", qty: 1, charge: 26_000, paid: 12_000, adjustment: 6_000, patient: 8_000 },
        { rev: "0610", code: "72148", description: "MRI lumbar spine w/o contrast", qty: 1, charge: 164_000, paid: 42_000, adjustment: 40_000, patient: 82_000 },
        { rev: "0610", code: "72148", description: "MRI lumbar spine w/o contrast", qty: 1, charge: 164_000, paid: 42_000, adjustment: 40_000, patient: 82_000 },
      ],
    },
  ],
};

export const northgateLabs: StatementData = {
  id: "northgate-unbundled-labs",
  country: "US",
  currency: "USD",
  dateStyle: "us",
  facility: {
    name: "Northgate Clinical Laboratory",
    street: "1800 Westlake Avenue N",
    city: "Seattle",
    region: "WA",
    postal: "98109",
    phone: "(555) 017-6600",
    website: "northgate-lab.example/pay",
    taxLabel: "Tax ID 00-0000390",
  },
  patient: { name: "Morgan Patel", dateOfBirth: "1977-11-02", street: "89 Pinehurst Lane", cityLine: "Seattle, WA 98115", memberId: "CSM4410982", groupId: "GRP-77120" },
  payer: { name: "Cascadia Mutual Health", claimNumber: "CMH-26-0093381" },
  statementDate: "2026-11-12",
  dueDate: "2026-12-12",
  accountNumber: "NCL-6630184",
  visits: [
    {
      date: "2026-10-28",
      label: "Office visit and lab work",
      dx: ["E11.9"],
      lines: [
        { rev: "0510", code: "99214", description: "Office visit, established", qty: 1, charge: 31_000, paid: 14_000, adjustment: 9_000, patient: 8_000 },
        { rev: "0300", code: "80053", description: "Comprehensive metabolic panel", qty: 1, charge: 14_800, paid: 4_000, adjustment: 6_000, patient: 4_800 },
        { rev: "0300", code: "82310", description: "Calcium, total (lab)", qty: 1, charge: 4_500, paid: 0, adjustment: 0, patient: 4_500 },
        { rev: "0300", code: "84132", description: "Potassium, serum (lab)", qty: 1, charge: 4_200, paid: 0, adjustment: 0, patient: 4_200 },
        { rev: "0305", code: "85025", description: "Blood count with differential", qty: 1, charge: 5_800, paid: 2_000, adjustment: 2_000, patient: 1_800, dx: ["R53.83"] },
        { rev: "0305", code: "85027", description: "Blood count, automated", qty: 1, charge: 4_600, paid: 0, adjustment: 0, patient: 4_600, dx: ["R53.83"] },
      ],
    },
  ],
};

export const mercyRidgeEr: StatementData = {
  id: "mercy-ridge-er",
  country: "US",
  currency: "USD",
  dateStyle: "us",
  facility: {
    name: "Mercy Ridge Hospital",
    street: "400 Oakridge Medical Parkway",
    city: "Columbus",
    region: "OH",
    postal: "43215",
    phone: "(555) 014-3300",
    website: "mercyridge.example/billpay",
    taxLabel: "Tax ID 00-0000268",
  },
  patient: { name: "Taylor Brooks", dateOfBirth: "1992-02-08", street: "742 Linden Street", cityLine: "Columbus, OH 43206", memberId: "BKY2290318", groupId: "GRP-50231" },
  payer: { name: "Buckeye Civic Health Plan", claimNumber: "BCH-26-7741026" },
  statementDate: "2026-10-14",
  dueDate: "2026-11-13",
  accountNumber: "MRH-9915570",
  visits: [
    {
      date: "2026-09-28",
      label: "Emergency department",
      dx: ["J06.9"],
      lines: [
        { rev: "0450", code: "99285", description: "Emergency room visit (Level 5)", qty: 1, charge: 215_000, paid: 90_000, adjustment: 65_000, patient: 60_000 },
        { rev: "0324", code: "71046", description: "Chest X-ray, 2 views", qty: 1, charge: 42_000, paid: 15_000, adjustment: 12_000, patient: 15_000 },
        { rev: "0302", code: "87880", description: "Rapid strep test (lab)", qty: 1, charge: 8_500, paid: 0, adjustment: 0, patient: 8_500 },
        { rev: "0636", code: "J7030", description: "Normal saline infusion, 1000 cc", qty: 1, charge: 9_500, paid: 0, adjustment: 0, patient: 9_500 },
      ],
    },
  ],
};

export const beaconDenial: StatementData = {
  id: "beacon-denied-mri",
  country: "US",
  currency: "USD",
  dateStyle: "us",
  facility: {
    name: "Beacon Neurology & Imaging",
    street: "850 Beacon Street",
    city: "Boston",
    region: "MA",
    postal: "02215",
    phone: "(555) 018-4400",
    website: "beacon-neuro.example/pay",
    taxLabel: "Tax ID 00-0000533",
  },
  patient: { name: "Avery Chen", dateOfBirth: "1986-09-21", street: "142 Larkspur Road", cityLine: "Brookline, MA 02446", memberId: "BSA6011482", groupId: "GRP-44901" },
  payer: { name: "Bay State Benefit Assurance", claimNumber: "BSA-26-3390175" },
  statementDate: "2026-11-24",
  dueDate: "2026-12-24",
  accountNumber: "BNI-3348120",
  visits: [
    {
      date: "2026-11-05",
      label: "Neurology visit and imaging",
      dx: ["R51.9", "G43.909"],
      lines: [
        { rev: "0510", code: "99204", description: "Office visit, new patient", qty: 1, charge: 39_000, paid: 18_000, adjustment: 11_000, patient: 10_000 },
        { rev: "0611", code: "70553", description: "MRI brain w/o and w/ contrast", qty: 1, charge: 345_000, paid: 0, adjustment: 0, patient: 345_000, remarks: ["CO-50", "N115"] },
      ],
    },
  ],
  eob: {
    payerName: "Bay State Benefit Assurance",
    payerAddress: "PO Box 0185, Boston, MA 02205",
    claimNumber: "BSA-26-3390175",
    processedDate: "2026-11-15",
    lines: [
      { date: "2026-11-05", code: "99204", description: "Office visit, new patient", billed: 39_000, allowed: 28_000, paid: 18_000, owed: 10_000 },
      { date: "2026-11-05", code: "70553", description: "MRI brain w/o and w/ contrast", billed: 345_000, allowed: 0, paid: 0, remarks: ["CO-50", "N115"], owed: 345_000 },
    ],
  },
};

export const cedarParkClean: StatementData = {
  id: "cedar-park-clean",
  country: "US",
  currency: "USD",
  dateStyle: "us",
  facility: {
    name: "Cedar Park Family Clinic",
    street: "1550 Larimer Street, Suite 210",
    city: "Denver",
    region: "CO",
    postal: "80202",
    phone: "(555) 016-1500",
    website: "cedarpark-clinic.example/pay",
    taxLabel: "Tax ID 00-0000641",
  },
  patient: { name: "Riley Johnson", dateOfBirth: "1990-05-17", street: "3301 Aspen Way", cityLine: "Denver, CO 80211", memberId: "RMH3019284", groupId: "GRP-20488" },
  payer: { name: "Rocky Mountain Health Partners", claimNumber: "RMH-26-5502913" },
  statementDate: "2026-11-09",
  dueDate: "2026-12-09",
  accountNumber: "CPF-1204478",
  visits: [
    {
      date: "2026-10-30",
      label: "Annual check-up",
      dx: ["E78.5"],
      lines: [
        { code: "99213", description: "Office visit, established", qty: 1, charge: 18_500, paid: 9_500, adjustment: 5_000, patient: 4_000 },
        { code: "80053", description: "Comprehensive metabolic panel", qty: 1, charge: 2_900, paid: 1_500, adjustment: 400, patient: 1_000 },
        { code: "85025", description: "Blood count with differential", qty: 1, charge: 2_100, paid: 1_100, adjustment: 400, patient: 600 },
      ],
    },
  ],
};

function inpatientLines(): StatementData["visits"] {
  const share = (charge: number) => {
    const patient = Math.round(charge * 0.12);
    const paid = Math.round(charge * 0.45);
    return { paid, adjustment: charge - paid - patient, patient };
  };
  const line = (rev: string, code: string, description: string, qty: number, charge: number, extra: Partial<StatementLine> = {}): StatementLine =>
    ({ rev, code, description, qty, charge, ...share(charge), ...extra });
  return [
    {
      date: "2026-10-05",
      label: "Emergency admission",
      dx: ["K35.80"],
      lines: [
        line("0450", "99284", "Emergency room visit (Level 4)", 1, 128_000),
        line("0300", "80053", "Comprehensive metabolic panel", 1, 16_400),
        line("0305", "85025", "Blood count with differential", 1, 6_200),
        line("0305", "85027", "Blood count, automated", 1, 4_900),
        line("0300", "81003", "Urinalysis, automated (lab)", 1, 3_800),
        line("0352", "74177", "CT abdomen and pelvis w/ contrast", 1, 412_000),
        line("0636", "J2405", "Ondansetron injection, 1 mg", 4, 6_400),
        line("0636", "J2270", "Morphine sulfate injection, 10 mg", 1, 4_100),
        line("0636", "J7030", "Normal saline infusion, 1000 cc", 2, 19_000),
        line("0260", "96374", "IV push, single drug", 1, 31_500),
        line("0360", "44970", "Laparoscopic appendectomy", 1, 1_480_000),
        line("0370", "", "Anesthesia, first 30 minutes", 1, 220_000),
        line("0370", "", "Anesthesia, each added 15 minutes", 4, 160_000),
        line("0710", "", "Recovery room, first hour", 1, 185_000),
        line("0272", "", "Sterile surgical supplies", 1, 96_000),
        line("0278", "", "Laparoscopic trocar kit", 1, 74_500),
        line("0636", "J0690", "Cefazolin sodium injection, 500 mg", 2, 8_800),
        line("0310", "88305", "Surgical pathology, tissue exam", 1, 38_000),
        line("0310", "88305", "Surgical pathology, tissue exam", 1, 38_000),
        line("0120", "", "Room and board, semi-private", 1, 342_000),
      ],
    },
    {
      date: "2026-10-06",
      label: "Inpatient day 2",
      dx: ["K35.80"],
      lines: [
        line("0120", "", "Room and board, semi-private", 1, 342_000),
        line("0300", "80048", "Basic metabolic panel", 1, 9_800),
        line("0305", "85025", "Blood count with differential", 1, 6_200),
        line("0636", "J0690", "Cefazolin sodium injection, 500 mg", 3, 13_200),
        line("0636", "J2405", "Ondansetron injection, 1 mg", 4, 6_400),
        line("0636", "J7030", "Normal saline infusion, 1000 cc", 2, 19_000),
        line("0250", "", "Acetaminophen 500 mg tablet", 4, 3_600),
        line("0250", "", "Oxycodone 5 mg tablet", 3, 5_700),
        line("0420", "97161", "Physical therapy evaluation", 1, 28_500),
        line("0270", "", "IV start kit", 1, 4_200),
        line("0270", "", "Compression stockings", 1, 6_800),
      ],
    },
    {
      date: "2026-10-07",
      label: "Inpatient day 3 and discharge",
      dx: ["K35.80"],
      lines: [
        line("0120", "", "Room and board, semi-private", 1, 342_000),
        line("0300", "80048", "Basic metabolic panel", 1, 9_800),
        line("0305", "85027", "Blood count, automated", 1, 4_900),
        line("0636", "J0690", "Cefazolin sodium injection, 500 mg", 2, 8_800),
        line("0250", "", "Acetaminophen 500 mg tablet", 4, 3_600),
        line("0250", "", "Oxycodone 5 mg tablet", 2, 3_800),
        line("0250", "", "Docusate sodium 100 mg capsule", 2, 1_400),
        line("0420", "97530", "Therapeutic activities, 15 min", 2, 19_000),
        line("0510", "99238", "Hospital discharge day", 1, 41_000),
        line("0250", "", "Discharge medications, oral", 1, 7_900),
        line("0270", "", "Wound care supplies", 1, 5_200),
        line("0730", "93005", "Electrocardiogram, tracing only", 1, 21_000),
        line("0730", "93010", "Electrocardiogram, interpretation", 1, 9_500),
      ],
    },
  ];
}

export const stBrigidInpatient: StatementData = {
  id: "st-brigid-inpatient",
  country: "US",
  currency: "USD",
  dateStyle: "us",
  facility: {
    name: "St. Brigid Community Hospital",
    street: "2900 Capitol Mall",
    city: "Sacramento",
    region: "CA",
    postal: "95814",
    phone: "(555) 019-2900",
    website: "stbrigid.example/billing",
    taxLabel: "Tax ID 00-0000786",
  },
  patient: { name: "Dana Whitfield", dateOfBirth: "1975-12-03", street: "18 Willow Bend Lane", cityLine: "Davis, CA 95616", memberId: "GSH7720196", groupId: "GRP-61055" },
  payer: { name: "Golden State Health Alliance", claimNumber: "GSH-26-2201847" },
  statementDate: "2026-10-29",
  dueDate: "2026-11-28",
  accountNumber: "SBC-5527713",
  visits: inpatientLines(),
};

export const harboursideAu: StatementData = {
  id: "harbourside-au",
  country: "AU",
  currency: "AUD",
  dateStyle: "day-month",
  amountColumns: "medicare",
  facility: {
    name: "Harbourside Medical Centre",
    street: "Level 2, 88 Harbour Street",
    city: "Sydney",
    region: "NSW",
    postal: "2000",
    phone: "(02) 5550 1088",
    website: "harbourside-medical.example",
    taxLabel: "ABN 00 000 000 088",
  },
  patient: { name: "Sam Okafor", dateOfBirth: "1988-06-30", street: "7/41 Bay Street", cityLine: "Glebe NSW 2037" },
  statementDate: "2026-10-31",
  dueDate: "2026-11-30",
  accountNumber: "HMC-208815",
  visits: [
    {
      date: "2026-10-14",
      label: "GP consultation",
      dx: [],
      lines: [
        { code: "23", description: "Standard GP consultation", qty: 1, charge: 19_500, paid: 4_505, patient: 14_995 },
        { code: "23", description: "Standard GP consultation", qty: 1, charge: 19_500, paid: 4_505, patient: 14_995 },
      ],
    },
    {
      date: "2026-10-21",
      label: "Follow-up consultation",
      dx: [],
      lines: [
        { code: "36", description: "Long GP consultation", qty: 1, charge: 21_000, paid: 8_710, patient: 12_290 },
      ],
    },
  ],
};

export const ALL_STATEMENTS = [
  riverbendStatement,
  lakeshoreDuplicate,
  northgateLabs,
  mercyRidgeEr,
  beaconDenial,
  cedarParkClean,
  stBrigidInpatient,
  harboursideAu,
];
