#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "..", "src", "data");

function loadJson(filename) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, filename), "utf8"));
}

const mpfs = loadJson("cms-mpfs.json");
const clfs = loadJson("cms-clfs.json");
const ncciPairs = loadJson("ncci-pairs.json");
const carcRarc = loadJson("carc-rarc.json");
const intlSchedules = loadJson("verified-intl-schedules.json");

const server = new McpServer({
  name: "marrow-cms-ncci-carc",
  version: "0.1.0",
});

server.registerTool(
  "lookup_cms_rate",
  {
    title: "Lookup CMS MPFS / CLFS Rate",
    description:
      "Look up published CMS Medicare Physician Fee Schedule (MPFS) or Clinical Laboratory Fee Schedule (CLFS) allowances in integer cents by CPT/HCPCS code or keyword.",
    inputSchema: {
      code: z.string().optional().describe("5-character CPT or HCPCS code (e.g. 99285, 80053, 70553)"),
      query: z.string().optional().describe("Optional keyword search across procedure descriptions"),
    },
  },
  async ({ code, query }) => {
    const allRates = [...mpfs.rates, ...clfs.rates];
    const codeUpper = code?.trim().toUpperCase();
    const queryLower = query?.trim().toLowerCase();

    const matches = allRates.filter((r) => {
      if (codeUpper && r.code.toUpperCase() === codeUpper) return true;
      if (queryLower && r.description.toLowerCase().includes(queryLower)) return true;
      return !codeUpper && !queryLower;
    });

    const formatted = matches.slice(0, 20).map((r) => ({
      code: r.code,
      description: r.description,
      scheduleId: r.scheduleId,
      releaseId: r.releaseId,
      currency: r.currency,
      unitRateUsd: `$${(r.unitRateMinor / 100).toFixed(2)}`,
      unitRateMinor: r.unitRateMinor,
      facilityRateMinor: r.facilityRateMinor ?? null,
      nonFacilityRateMinor: r.nonFacilityRateMinor ?? null,
      locality: r.locality,
      setting: r.setting,
      effectivePeriod: `${r.effectiveStart} to ${r.effectiveEnd}`,
      sourceUrl: r.sourceUrl,
    }));

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ count: matches.length, results: formatted }, null, 2),
        },
      ],
    };
  },
);

server.registerTool(
  "check_ncci_unbundling",
  {
    title: "Check CMS NCCI Unbundling Pairs",
    description:
      "Check whether two CPT codes form a mutually exclusive / bundled CMS NCCI Procedure-to-Procedure pair, or list all NCCI pairs involving a single CPT code.",
    inputSchema: {
      codeA: z.string().describe("First CPT code (e.g. 80053)"),
      codeB: z.string().optional().describe("Optional second CPT code (e.g. 82310)"),
    },
  },
  async ({ codeA, codeB }) => {
    const a = codeA.trim().toUpperCase();
    const b = codeB?.trim().toUpperCase();

    const matches = ncciPairs.filter((p) => {
      if (b) {
        return (
          (p.column1 === a && p.column2 === b) ||
          (p.column1 === b && p.column2 === a)
        );
      }
      return p.column1 === a || p.column2 === a;
    });

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              conflictFound: matches.length > 0,
              pairs: matches,
            },
            null,
            2,
          ),
        },
      ],
    };
  },
);

server.registerTool(
  "lookup_carc_rarc",
  {
    title: "Lookup X12 CARC / RARC Denial Code",
    description:
      "Look up official X12 Claim Adjustment Reason Code (CARC) or Remittance Advice Remark Code (RARC) definitions and patient defense context.",
    inputSchema: {
      code: z.string().optional().describe("CARC or RARC code (e.g. CO-50, CO-97, PR-1, N19)"),
    },
  },
  async ({ code }) => {
    const target = code?.trim().toUpperCase();
    const matches = target
      ? carcRarc.filter((c) => c.code.toUpperCase() === target || c.code.toUpperCase().endsWith(`-${target}`))
      : carcRarc;

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ count: matches.length, codes: matches }, null, 2),
        },
      ],
    };
  },
);

server.registerTool(
  "list_pricing_schedules",
  {
    title: "List Verified Pricing Schedules",
    description:
      "List all verified bundled public pricing schedules across countries, including currency, release ID, effective period, and rate count.",
    inputSchema: {
      countryCode: z.string().optional().describe("Optional ISO 3166-1 alpha-2 country code (e.g. US, AU, CA, SG)"),
    },
  },
  async ({ countryCode }) => {
    const all = [mpfs, clfs, ...intlSchedules];
    const upper = countryCode?.trim().toUpperCase();
    const filtered = upper ? all.filter((s) => s.countryCode === upper) : all;

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            filtered.map((s) => ({
              countryCode: s.countryCode,
              countryName: s.countryName,
              scheduleId: s.scheduleId,
              scheduleName: s.scheduleName,
              currency: s.currency,
              releaseId: s.releaseId,
              effectivePeriod: s.effectivePeriod,
              rateCount: s.rates.length,
              verifiedFromOfficialRelease: s.verifiedFromOfficialRelease,
              sourceUrl: s.sourceUrl,
            })),
            null,
            2,
          ),
        },
      ],
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
