# Marrow — Repository Structure Steering

## Canonical Directory Layout

```text
marrow/
├── .kiro/
│   ├── steering/
│   │   ├── product.md
│   │   ├── tech.md
│   │   ├── structure.md
│   │   └── healthcare-compliance.md
│   ├── specs/
│   │   └── marrow-platform/
│   │       ├── requirements.md
│   │       ├── design.md
│   │       └── tasks.md
│   ├── hooks/                       # Save-time Vitest/fast-check, PII scan, and AI-import guards
│   └── settings/
│       └── mcp.json                 # Phase 2 local CMS/NCCI/CARC MCP server registration
├── src/
│   ├── app/                         # Next.js App Router pages, layout, global styles
│   ├── components/                  # UI components (shadcn/ui primitives, Forensic Dashboard,
│   │                                # InferenceRouteBadge, RedactionDiffViewer, PacketExporter)
│   ├── lib/
│   │   ├── ai/                      # hybrid-router.ts, prompt builders, JSON schema parsers (firebase/ai only)
│   │   ├── firebase/                # client.ts (initializeApp, App Check, optional Remote Config)
│   │   ├── audit/                   # Pure TypeScript deterministic rules, risk scoring, engine (zero I/O)
│   │   ├── privacy/                 # redactor.ts, RedactionDiff builder, pre-cloud payload guard
│   │   ├── parsers/                 # Bill TXT/JSON/PDF-text normalizers; Phase 2 EDI X12 835/837 parser+serializer
│   │   └── packets/                 # 3-packet Markdown + jspdf PDF builders (Appeal, Dispute, Regulator)
│   ├── data/                        # Seeded static datasets (cms-mpfs.json, ncci-pairs.json,
│   │   │                            # carc-rarc.json, sample-policies.json)
│   │   └── fixtures/                # 4 one-click synthetic sample cases + Phase 2 synthetic .edi/.x12 fixtures
│   └── types/                       # Shared domain TypeScript interfaces (ClaimDocument, AuditReport, etc.)
├── mcp-server/                      # Phase 2 local CMS/NCCI/CARC MCP server
├── .env.example                     # Clean Firebase Config, App Check, and Remote Config env template
├── vitest.config.ts
└── package.json
```

## Module Boundary Rules
1. **Commit `.kiro/`:** Never add `.kiro/` to `.gitignore`; all steering docs, specs, hooks, and MCP configs live in version control.
2. **Audit Engine Isolation (`src/lib/audit/`):**
   - Must NEVER import from `src/lib/ai/`, `src/lib/firebase/`, or browser DOM APIs.
   - Must execute deterministically in both Node (Vitest) and browser environments without Firebase credentials.
3. **AI Isolation (`src/lib/ai/`):**
   - Only `src/lib/ai/` and `src/lib/firebase/` may import `firebase/*` SDK packages.
   - Runtime AI calls inside `src/lib/ai/` MUST use `firebase/ai` exclusively.
   - The hybrid router validates the final outbound fields for Route B and Route C before calling the SDK. The original bill, local X12 representation and before-values in the redaction diff stay on the browser side of that boundary.
4. **Privacy Shield (`src/lib/privacy/`):**
   - Pure TypeScript, deterministic, testable without browser or network dependencies.
5. **Parsers (`src/lib/parsers/`):**
   - Normalize incoming JSON, TXT, extracted PDF text, or Phase 2 X12 835/837 streams into `ClaimDocument`.
   - Parsers never execute billing fraud math or risk scoring.
6. **Packet Builders (`src/lib/packets/`):**
   - Consume only `AuditReport`, PII-redacted claim summaries, and optional Route C drafted prose; never raw unredacted PII.
7. **Fixtures & Reference Datasets (`src/data/`):**
   - Static JSON/X12 artifacts only; no external database calls required.
   - `src/data/fixtures/` contains strictly synthetic names, IDs, and contact placeholders.
8. **Co-located Tests:**
   - Vitest unit and `fast-check` property tests live beside source modules in `__tests__/` or `*.test.ts` files under `src/lib/`.
