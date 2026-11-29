import type { ClaimDocument, ClaimLineItem, X12LoopMeta } from "@/types/marrow";
import { detectFacilityCountry } from "@/lib/pricing/country-detector";

function formatX12DateToIso(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  }
  return raw;
}

function formatIsoToX12Date(iso: string): string {
  const digits = iso.replace(/\D/g, "");
  return digits.length >= 8 ? digits.slice(0, 8) : "20250115";
}

function dollarsToMinor(raw: string | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const neg = trimmed.startsWith("-");
  const clean = trimmed.replace(/[^0-9.]/g, "");
  if (!clean) return 0;
  const [whole, frac = ""] = clean.split(".");
  const paddedFrac = (frac + "00").slice(0, 2);
  const value = Number.parseInt(whole || "0", 10) * 100 + Number.parseInt(paddedFrac, 10);
  return neg ? -value : value;
}

export function minorToX12Dollars(minor: number): string {
  const neg = minor < 0;
  const abs = Math.abs(Math.trunc(minor));
  const whole = Math.floor(abs / 100);
  const cents = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${whole}.${cents}`;
}

function normalizeIcd10FromHi(rawCode: string): string {
  const clean = rawCode.trim().toUpperCase();
  if (!clean) return clean;
  if (clean.includes(".") || clean.length <= 3) return clean;
  return `${clean.slice(0, 3)}.${clean.slice(3)}`;
}

function formatIcd10ForHi(code: string): string {
  return code.trim().toUpperCase().replace(/\./g, "");
}

export function detectX12Delimiters(edi: string): {
  elementSeparator: string;
  componentSeparator: string;
  segmentTerminator: string;
} {
  const trimmed = edi.trimStart();
  if (!trimmed.startsWith("ISA") || trimmed.length < 10) {
    return { elementSeparator: "*", componentSeparator: ":", segmentTerminator: "~" };
  }
  const elementSeparator = trimmed[3] || "*";
  // Standard fixed-width ISA header has component separator at index 104 and terminator at 105
  if (trimmed.length >= 106 && trimmed[3] === elementSeparator) {
    const candidateComp = trimmed[104];
    const candidateTerm = trimmed[105];
    if (candidateComp && candidateTerm && candidateComp !== elementSeparator) {
      return {
        elementSeparator,
        componentSeparator: candidateComp,
        segmentTerminator: candidateTerm,
      };
    }
  }
  // Fallback for compact ISA lines
  const tildeIdx = trimmed.indexOf("~");
  const segmentTerminator = tildeIdx !== -1 ? "~" : "\n";
  const isaLine = trimmed.split(segmentTerminator)[0] ?? "";
  const isaParts = isaLine.split(elementSeparator);
  const compSep = isaParts[16]?.trim()?.[0] || ":";
  return { elementSeparator, componentSeparator: compSep, segmentTerminator };
}

export function parseX12ToClaimDocument(ediInput: string, title = "Imported EDI X12 Claim"): ClaimDocument {
  const delimiters = detectX12Delimiters(ediInput);
  const { elementSeparator, componentSeparator, segmentTerminator } = delimiters;

  const rawSegments = ediInput
    .split(segmentTerminator)
    .map((s) => s.replace(/[\r\n]+/g, "").trim())
    .filter(Boolean);

  let transactionSetId: "835" | "837" = "835";
  let isaControlNumber = "000000001";
  let gsControlNumber = "1";
  let stControlNumber = "0001";
  let isaSegment = "";
  let gsSegment = "";
  let stSegment = "";
  let seSegment = "";
  let geSegment = "";
  let ieaSegment = "";

  let claimId = "x12-claim-1";
  let claimBilledMinor = 0;
  let patientRespMinor: number | undefined;
  let payerName: string | undefined;
  let facilityName: string | undefined;
  let facilityStreet: string | undefined;
  let facilityCity: string | undefined;
  let facilityState: string | undefined;
  let facilityPostal: string | undefined;
  let facilityCountry: string | undefined;
  let patientName: string | undefined;
  let memberId: string | undefined;
  let policyId: string | undefined;
  let accountNumber: string | undefined;
  let claimLevelServiceDate = "";
  let currentEntityRole = "";
  const claimDiagnoses: string[] = [];
  const lineItems: ClaimLineItem[] = [];
  let currentLine: ClaimLineItem | null = null;
  let claimLevelCarcs: string[] = [];

  for (const seg of rawSegments) {
    const els = seg.split(elementSeparator);
    const tag = els[0];

    if (tag === "ISA") {
      isaSegment = seg;
      isaControlNumber = (els[13] || "000000001").trim();
    } else if (tag === "GS") {
      gsSegment = seg;
      gsControlNumber = (els[6] || "1").trim();
    } else if (tag === "ST") {
      stSegment = seg;
      transactionSetId = els[1] === "837" ? "837" : "835";
      stControlNumber = (els[2] || "0001").trim();
    } else if (tag === "SE") {
      seSegment = seg;
    } else if (tag === "GE") {
      geSegment = seg;
    } else if (tag === "IEA") {
      ieaSegment = seg;
    } else if (tag === "CLP") {
      claimId = els[1] || claimId;
      claimBilledMinor = dollarsToMinor(els[3]);
      patientRespMinor = els[5] ? dollarsToMinor(els[5]) : undefined;
      currentEntityRole = "";
    } else if (tag === "CLM") {
      claimId = els[1] || claimId;
      claimBilledMinor = dollarsToMinor(els[2]);
      currentEntityRole = "";
    } else if (tag === "NM1") {
      const entityId = els[1];
      currentEntityRole = entityId;
      const last = els[3] || "";
      const first = els[4] || "";
      const fullName = [first, last].filter(Boolean).join(" ").trim();
      if (entityId === "QC" || entityId === "IL") {
        patientName = patientName || fullName;
        if (els[9]) memberId = memberId || els[9];
      } else if (entityId === "PR") {
        payerName = els[3] || payerName;
      } else if (entityId === "77" || entityId === "85" || entityId === "82") {
        if (entityId === "77" || !facilityName) {
          facilityName = els[3] || facilityName;
        }
      }
    } else if (tag === "N3") {
      if (currentEntityRole === "77" || currentEntityRole === "85" || !facilityStreet) {
        facilityStreet = els[1] || facilityStreet;
      }
    } else if (tag === "N4") {
      if (currentEntityRole === "77" || currentEntityRole === "85" || !facilityCity) {
        facilityCity = els[1] || facilityCity;
        facilityState = els[2] || facilityState;
        facilityPostal = els[3] || facilityPostal;
        if (els[4]) facilityCountry = els[4];
      }
    } else if (tag === "REF") {
      const qual = els[1];
      const val = els[2];
      if ((qual === "1W" || qual === "SY") && val) memberId = val;
      if ((qual === "1L" || qual === "IG") && val) policyId = val;
      if ((qual === "EA" || qual === "EJ" || qual === "6R") && val && !currentLine) accountNumber = val;
    } else if (tag === "HI") {
      for (let i = 1; i < els.length; i++) {
        if (!els[i]) continue;
        const parts = els[i].split(componentSeparator);
        const rawDx = parts[1] ?? parts[0];
        if (rawDx) {
          const formatted = normalizeIcd10FromHi(rawDx);
          if (!claimDiagnoses.includes(formatted)) claimDiagnoses.push(formatted);
        }
      }
    } else if (tag === "DTM" || tag === "DTP") {
      const qual = els[1];
      const dateRaw = tag === "DTP" ? els[3] : els[2];
      if (dateRaw) {
        const iso = formatX12DateToIso(dateRaw.split("-")[0]);
        if (qual === "472" || qual === "232" || qual === "150") {
          if (currentLine) {
            currentLine.serviceDate = iso;
          } else {
            claimLevelServiceDate = iso;
          }
        }
      }
    } else if (tag === "SVC") {
      const comp = (els[1] || "").split(componentSeparator);
      const cptCode = (comp[1] || comp[0] || "").trim();
      const modifiers = comp.slice(2).filter(Boolean);
      const billedMinor = dollarsToMinor(els[2]);
      const paidMinor = els[3] !== undefined ? dollarsToMinor(els[3]) : undefined;
      const units = Math.max(1, Number.parseFloat(els[5] || "1") || 1);
      const line: ClaimLineItem = {
        id: `x12-line-${lineItems.length + 1}`,
        lineNumber: lineItems.length + 1,
        cptCode,
        description: `EDI 835 Service ${cptCode}`,
        modifiers,
        units,
        billedMinor,
        paidMinor,
        serviceDate: claimLevelServiceDate || "2025-01-15",
        setting: "facility",
        diagnosisCodes: [...claimDiagnoses],
        carcCodes: [...claimLevelCarcs],
        rarcCodes: [],
      };
      lineItems.push(line);
      currentLine = line;
    } else if (tag === "SV1") {
      const comp = (els[1] || "").split(componentSeparator);
      const cptCode = (comp[1] || comp[0] || "").trim();
      const modifiers = comp.slice(2).filter(Boolean);
      const billedMinor = dollarsToMinor(els[2]);
      const units = Math.max(1, Number.parseFloat(els[4] || "1") || 1);
      const pos = els[5] || undefined;
      const dxPointers = (els[7] || "")
        .split(componentSeparator)
        .map((idx) => claimDiagnoses[Number.parseInt(idx, 10) - 1])
        .filter(Boolean);
      const line: ClaimLineItem = {
        id: `x12-line-${lineItems.length + 1}`,
        lineNumber: lineItems.length + 1,
        cptCode,
        description: `EDI 837P Service ${cptCode}`,
        modifiers,
        units,
        billedMinor,
        serviceDate: claimLevelServiceDate || "2025-01-15",
        setting: pos === "11" ? "non_facility" : pos === "81" ? "laboratory" : "facility",
        placeOfService: pos,
        diagnosisCodes: dxPointers.length > 0 ? dxPointers : [...claimDiagnoses],
        carcCodes: [],
        rarcCodes: [],
      };
      lineItems.push(line);
      currentLine = line;
    } else if (tag === "SV2") {
      const comp = (els[2] || "").split(componentSeparator);
      const cptCode = (comp[1] || comp[0] || "").trim();
      const modifiers = comp.slice(2).filter(Boolean);
      const billedMinor = dollarsToMinor(els[3]);
      const units = Math.max(1, Number.parseFloat(els[5] || "1") || 1);
      const line: ClaimLineItem = {
        id: `x12-line-${lineItems.length + 1}`,
        lineNumber: lineItems.length + 1,
        cptCode,
        description: `EDI 837I Service ${cptCode}`,
        modifiers,
        units,
        billedMinor,
        serviceDate: claimLevelServiceDate || "2025-01-15",
        setting: "facility",
        diagnosisCodes: [...claimDiagnoses],
        carcCodes: [],
        rarcCodes: [],
      };
      lineItems.push(line);
      currentLine = line;
    } else if (tag === "CAS") {
      const groupCode = (els[1] || "CO").trim().toUpperCase();
      // Triplets: reasonCode (2,5,8...), amount (3,6,9...), qty (4,7,10...)
      for (let i = 2; i < els.length; i += 3) {
        const reason = els[i]?.trim();
        if (!reason) continue;
        const formatted = `${groupCode}-${reason}`;
        if (currentLine) {
          if (!currentLine.carcCodes.includes(formatted)) currentLine.carcCodes.push(formatted);
        } else if (!claimLevelCarcs.includes(formatted)) {
          claimLevelCarcs.push(formatted);
        }
      }
    } else if (tag === "LQ" && els[1] === "HE" && els[2]) {
      const rarc = els[2].trim().toUpperCase();
      if (currentLine && !currentLine.rarcCodes.includes(rarc)) {
        currentLine.rarcCodes.push(rarc);
      }
    }
  }

  // Ensure line dates and diagnoses propagate if claim-level dates came later
  const dates = lineItems.map((l) => l.serviceDate).filter(Boolean).sort();
  const serviceDateStart = dates[0] || claimLevelServiceDate || "2025-01-15";
  const serviceDateEnd = dates[dates.length - 1] || serviceDateStart;
  const summedLineTotal = lineItems.reduce((sum, li) => sum + li.billedMinor, 0);
  const totalBilledMinor = summedLineTotal > 0 ? summedLineTotal : claimBilledMinor;

  const facility = {
    name: facilityName,
    street: facilityStreet,
    city: facilityCity,
    regionOrState: facilityState,
    postalCode: facilityPostal,
    countryCode: facilityCountry,
  };

  const detected = detectFacilityCountry(facility);

  const x12Meta: X12LoopMeta = {
    transactionSetId,
    elementSeparator,
    componentSeparator,
    segmentTerminator,
    isaControlNumber,
    gsControlNumber,
    stControlNumber,
    rawEnvelope: {
      isaSegment,
      gsSegment,
      stSegment,
      seSegment,
      geSegment,
      ieaSegment,
    },
    canonicalSegments: rawSegments,
  };

  return {
    id: claimId,
    title,
    format: transactionSetId === "837" ? "edi_837" : "edi_835",
    currency: "USD",
    totalBilledMinor,
    patientResponsibilityMinor: patientRespMinor,
    serviceDateStart,
    serviceDateEnd,
    facility,
    countryCode: detected.countryCode,
    countryResolution: detected.resolution,
    countryEvidence: detected.evidence,
    patient: {
      fullName: patientName,
      memberId,
      policyId,
      accountNumber,
    },
    payer: payerName ? { name: payerName, claimNumber: claimId } : undefined,
    diagnosisCodes: claimDiagnoses,
    policyClauseIds: [],
    lineItems,
    rawUnredactedText: ediInput,
    x12Meta,
  };
}

export function serializeClaimDocumentToX12(doc: ClaimDocument): string {
  const e = doc.x12Meta?.elementSeparator ?? "*";
  const c = doc.x12Meta?.componentSeparator ?? ":";
  const t = doc.x12Meta?.segmentTerminator ?? "~";
  const txType = doc.x12Meta?.transactionSetId ?? (doc.format === "edi_837" ? "837" : "835");
  const isaCtrl = (doc.x12Meta?.isaControlNumber ?? "000000001").padStart(9, "0").slice(0, 9);
  const gsCtrl = doc.x12Meta?.gsControlNumber ?? "1";
  const stCtrl = (doc.x12Meta?.stControlNumber ?? "0001").padStart(4, "0");

  const segments: string[] = [];

  segments.push(
    doc.x12Meta?.rawEnvelope?.isaSegment ||
      `ISA${e}00${e}          ${e}00${e}          ${e}ZZ${e}MARROW         ${e}ZZ${e}RECEIVER       ${e}250115${e}1200${e}^${e}00501${e}${isaCtrl}${e}0${e}P${e}${c}`,
  );
  segments.push(
    doc.x12Meta?.rawEnvelope?.gsSegment ||
      `GS${e}${txType === "835" ? "HP" : "HC"}${e}MARROW${e}RECEIVER${e}20250115${e}1200${e}${gsCtrl}${e}X${e}${txType === "835" ? "005010X221A1" : "005010X222A1"}`,
  );

  const stSegments: string[] = [];
  stSegments.push(`ST${e}${txType}${e}${stCtrl}`);

  if (doc.payer?.name) {
    stSegments.push(`NM1${e}PR${e}2${e}${doc.payer.name}`);
  }
  if (doc.facility?.name || doc.facility?.city || doc.facility?.regionOrState) {
    stSegments.push(`NM1${e}77${e}2${e}${doc.facility?.name || "Treating Facility"}`);
    if (doc.facility?.street) stSegments.push(`N3${e}${doc.facility.street}`);
    if (doc.facility?.city || doc.facility?.regionOrState || doc.facility?.postalCode || doc.facility?.countryCode) {
      stSegments.push(
        `N4${e}${doc.facility.city || ""}${e}${doc.facility.regionOrState || ""}${e}${doc.facility.postalCode || ""}${doc.facility.countryCode ? `${e}${doc.facility.countryCode}` : ""}`,
      );
    }
  }

  const totalDollars = minorToX12Dollars(doc.totalBilledMinor);

  if (txType === "835") {
    const totalPaidMinor = doc.lineItems.reduce((sum, li) => sum + (li.paidMinor ?? 0), 0);
    const respStr =
      doc.patientResponsibilityMinor !== undefined
        ? minorToX12Dollars(doc.patientResponsibilityMinor)
        : "0.00";
    stSegments.push(
      `CLP${e}${doc.id}${e}1${e}${totalDollars}${e}${minorToX12Dollars(totalPaidMinor)}${e}${respStr}${e}12`,
    );
  } else {
    stSegments.push(`CLM${e}${doc.id}${e}${totalDollars}${e}${e}${e}23${c}B${c}1${e}Y${e}A${e}Y${e}Y`);
  }

  if (doc.patient?.fullName || doc.patient?.memberId) {
    const nameParts = (doc.patient?.fullName || "DOE JANE").trim().split(/\s+/);
    const last = nameParts.length > 1 ? nameParts[nameParts.length - 1] : nameParts[0];
    const first = nameParts.length > 1 ? nameParts.slice(0, -1).join(" ") : "";
    stSegments.push(
      `NM1${e}${txType === "835" ? "QC" : "IL"}${e}1${e}${last}${e}${first}${e}${e}${e}${e}MI${e}${doc.patient?.memberId || ""}`,
    );
  }
  if (doc.patient?.policyId) {
    stSegments.push(`REF${e}1L${e}${doc.patient.policyId}`);
  }
  if (doc.patient?.accountNumber) {
    stSegments.push(`REF${e}EA${e}${doc.patient.accountNumber}`);
  }

  if (doc.diagnosisCodes.length > 0) {
    const hiElements = doc.diagnosisCodes.map((dx, i) => `${i === 0 ? "ABK" : "ABF"}${c}${formatIcd10ForHi(dx)}`);
    stSegments.push(`HI${e}${hiElements.join(e)}`);
  }

  for (const li of doc.lineItems) {
    const composite = ["HC", li.cptCode, ...li.modifiers].join(c);
    const billed = minorToX12Dollars(li.billedMinor);

    if (txType === "835") {
      const paid = minorToX12Dollars(li.paidMinor ?? 0);
      stSegments.push(`SVC${e}${composite}${e}${billed}${e}${paid}${e}${e}${li.units}`);
      stSegments.push(`DTM${e}472${e}${formatIsoToX12Date(li.serviceDate)}`);
    } else {
      const pos = li.placeOfService || (li.setting === "non_facility" ? "11" : li.setting === "laboratory" ? "81" : "23");
      const dxPointers = li.diagnosisCodes
        .map((dx) => doc.diagnosisCodes.indexOf(dx) + 1)
        .filter((n) => n > 0);
      stSegments.push(
        `SV1${e}${composite}${e}${billed}${e}UN${e}${li.units}${e}${pos}${e}${e}${dxPointers.join(c) || "1"}`,
      );
      stSegments.push(`DTP${e}472${e}D8${e}${formatIsoToX12Date(li.serviceDate)}`);
    }

    for (const carc of li.carcCodes) {
      const [grp, code] = carc.includes("-") ? carc.split("-") : ["CO", carc];
      stSegments.push(`CAS${e}${grp}${e}${code}${e}${billed}${e}${li.units}`);
    }
    for (const rarc of li.rarcCodes) {
      stSegments.push(`LQ${e}HE${e}${rarc}`);
    }
  }

  const seCount = stSegments.length + 1;
  stSegments.push(`SE${e}${seCount}${e}${stCtrl}`);

  segments.push(...stSegments);
  segments.push(`GE${e}1${e}${gsCtrl}`);
  segments.push(`IEA${e}1${e}${isaCtrl}`);

  return segments.map((s) => `${s}${t}`).join("\n");
}
