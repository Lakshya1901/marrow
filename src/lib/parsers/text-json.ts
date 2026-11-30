import { detectFacilityCountry } from "@/lib/pricing/country-detector";
import type {
  CareSetting,
  ClaimDocument,
  ClaimLineItem,
  CurrencyCode,
  FacilityLocation,
} from "@/types/marrow";

export function parseMoneyStringToMinor(raw: string | number | undefined): number {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return 0;
    return Math.round(raw * 100);
  }
  if (!raw) return 0;
  const trimmed = String(raw).trim();
  if (!trimmed) return 0;
  const neg = trimmed.startsWith("-") || (trimmed.startsWith("(") && trimmed.endsWith(")"));
  const clean = trimmed.replace(/[^0-9.]/g, "");
  if (!clean) return 0;
  const [whole, frac = ""] = clean.split(".");
  const padded = (frac + "00").slice(0, 2);
  const minor = Number.parseInt(whole || "0", 10) * 100 + Number.parseInt(padded, 10);
  return neg ? -minor : minor;
}

function normalizeSetting(raw: string | undefined): CareSetting {
  if (!raw) return "unknown";
  const lower = raw.toLowerCase();
  if (lower.includes("non") || lower.includes("office") || lower === "11") return "non_facility";
  if (lower.includes("lab") || lower === "81") return "laboratory";
  if (lower.includes("facility") || lower.includes("hospital") || lower.includes("er") || lower === "23" || lower === "22") {
    return "facility";
  }
  return "unknown";
}

export function parseJsonToClaimDocument(rawJson: string, fallbackTitle = "Uploaded JSON Claim"): ClaimDocument {
  const data = JSON.parse(rawJson) as Record<string, unknown>;

  const rawFacility = (data.facility as Record<string, unknown> | undefined) ?? {};
  const facility: FacilityLocation = {
    name: typeof rawFacility.name === "string" ? rawFacility.name : (typeof data.facilityName === "string" ? data.facilityName : undefined),
    street: typeof rawFacility.street === "string" ? rawFacility.street : undefined,
    city: typeof rawFacility.city === "string" ? rawFacility.city : undefined,
    regionOrState:
      typeof rawFacility.regionOrState === "string"
        ? rawFacility.regionOrState
        : (typeof rawFacility.state === "string" ? rawFacility.state : undefined),
    postalCode:
      typeof rawFacility.postalCode === "string"
        ? rawFacility.postalCode
        : (typeof rawFacility.zip === "string" ? rawFacility.zip : undefined),
    countryCode: typeof rawFacility.countryCode === "string" ? rawFacility.countryCode : undefined,
    explicitServiceCountry:
      typeof rawFacility.explicitServiceCountry === "string"
        ? rawFacility.explicitServiceCountry
        : (typeof data.serviceCountry === "string" ? data.serviceCountry : undefined),
  };

  const detected = detectFacilityCountry(facility);
  const rawPatient = (data.patient as Record<string, unknown> | undefined) ?? {};
  const rawPayer = (data.payer as Record<string, unknown> | undefined) ?? {};

  const rawLines = Array.isArray(data.lineItems)
    ? data.lineItems
    : Array.isArray(data.items)
      ? data.items
      : Array.isArray(data.lines)
        ? data.lines
        : [];

  const claimDiagnoses = Array.isArray(data.diagnosisCodes)
    ? data.diagnosisCodes.map(String)
    : [];

  const lineItems: ClaimLineItem[] = rawLines.map((item, index) => {
    const row = (item ?? {}) as Record<string, unknown>;
    const billedMinor =
      typeof row.billedMinor === "number"
        ? Math.round(row.billedMinor)
        : typeof row.amountCents === "number"
          ? Math.round(row.amountCents)
          : parseMoneyStringToMinor(
              (row.billedAmount ?? row.charge ?? row.amount ?? 0) as string | number,
            );

    return {
      id: typeof row.id === "string" ? row.id : `line-${index + 1}`,
      lineNumber: typeof row.lineNumber === "number" ? row.lineNumber : index + 1,
      cptCode: String(row.cptCode ?? row.code ?? row.procedureCode ?? "00000").trim(),
      description: String(row.description ?? row.serviceDescription ?? "Medical service").trim(),
      modifiers: Array.isArray(row.modifiers) ? row.modifiers.map((m) => String(m).trim()).filter(Boolean) : [],
      units: typeof row.units === "number" && row.units > 0 ? row.units : 1,
      billedMinor,
      allowedMinor: typeof row.allowedMinor === "number" ? Math.round(row.allowedMinor) : undefined,
      paidMinor: typeof row.paidMinor === "number" ? Math.round(row.paidMinor) : undefined,
      patientRespMinor: typeof row.patientRespMinor === "number" ? Math.round(row.patientRespMinor) : undefined,
      serviceDate: String(row.serviceDate ?? data.serviceDateStart ?? "").trim(),
      setting: normalizeSetting(typeof row.setting === "string" ? row.setting : undefined),
      diagnosisCodes: Array.isArray(row.diagnosisCodes)
        ? row.diagnosisCodes.map(String)
        : [...claimDiagnoses],
      carcCodes: Array.isArray(row.carcCodes) ? row.carcCodes.map(String) : [],
      rarcCodes: Array.isArray(row.rarcCodes) ? row.rarcCodes.map(String) : [],
      placeOfService: typeof row.placeOfService === "string" ? row.placeOfService : undefined,
    };
  });

  const summedMinor = lineItems.reduce((sum, li) => sum + li.billedMinor, 0);
  const declaredTotalMinor =
    typeof data.totalBilledMinor === "number"
      ? Math.round(data.totalBilledMinor)
      : typeof data.totalCents === "number"
        ? Math.round(data.totalCents)
        : summedMinor;

  const dates = lineItems.map((l) => l.serviceDate).filter(Boolean).sort();
  const currency = (typeof data.currency === "string" ? data.currency.trim().toUpperCase() || "XXX" : "XXX") as CurrencyCode;

  return {
    id: typeof data.id === "string" ? data.id : `claim-${Date.now()}`,
    title: typeof data.title === "string" ? data.title : fallbackTitle,
    format: "json",
    currency,
    totalBilledMinor: summedMinor > 0 ? summedMinor : declaredTotalMinor,
    patientResponsibilityMinor:
      typeof data.patientResponsibilityMinor === "number"
        ? Math.round(data.patientResponsibilityMinor)
        : undefined,
    insurancePaidMinor: typeof data.insurancePaidMinor === "number"
      ? Math.round(data.insurancePaidMinor)
      : undefined,
    serviceDateStart:
      typeof data.serviceDateStart === "string" ? data.serviceDateStart : dates[0] || "",
    serviceDateEnd:
      typeof data.serviceDateEnd === "string" ? data.serviceDateEnd : dates[dates.length - 1] || "",
    facility,
    countryCode: detected.countryCode,
    countryResolution: detected.resolution,
    countryEvidence: detected.evidence,
    patient: {
      fullName: typeof rawPatient.fullName === "string" ? rawPatient.fullName : undefined,
      dateOfBirth: typeof rawPatient.dateOfBirth === "string" ? rawPatient.dateOfBirth : undefined,
      ssn: typeof rawPatient.ssn === "string" ? rawPatient.ssn : undefined,
      phone: typeof rawPatient.phone === "string" ? rawPatient.phone : undefined,
      email: typeof rawPatient.email === "string" ? rawPatient.email : undefined,
      streetAddress: typeof rawPatient.streetAddress === "string" ? rawPatient.streetAddress : undefined,
      memberId: typeof rawPatient.memberId === "string" ? rawPatient.memberId : undefined,
      policyId: typeof rawPatient.policyId === "string" ? rawPatient.policyId : undefined,
      accountNumber: typeof rawPatient.accountNumber === "string" ? rawPatient.accountNumber : undefined,
    },
    payer: rawPayer.name
      ? {
          name: String(rawPayer.name),
          mailingAddress: typeof rawPayer.mailingAddress === "string" ? rawPayer.mailingAddress : undefined,
          claimNumber: typeof rawPayer.claimNumber === "string" ? rawPayer.claimNumber : undefined,
        }
      : undefined,
    diagnosisCodes: claimDiagnoses,
    policyClauseIds: Array.isArray(data.policyClauseIds) ? data.policyClauseIds.map(String) : [],
    customPolicyClauseText:
      typeof data.customPolicyClauseText === "string" ? data.customPolicyClauseText : undefined,
    lineItems,
    rawUnredactedText: rawJson,
  };
}

export function parseTextBillToClaimDocument(
  rawText: string,
  title = "Uploaded Text Bill",
  options: { fromScan?: boolean } = {},
): ClaimDocument {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const matchField = (re: RegExp): string | undefined => {
    for (const line of lines) {
      const m = line.match(re);
      if (m?.[1]) return m[1].trim();
    }
    return undefined;
  };

  const fullName = matchField(/^(?:Patient(?:\s*Name)?|Subscriber)\s*:\s*(.+)$/i);
  const dateOfBirth = matchField(/^(?:DOB|Date\s*of\s*Birth)\s*:\s*(.+)$/i);
  const ssn = matchField(/^SSN\s*:\s*(.+)$/i);
  const phone = matchField(/^(?:Phone|Tel(?:ephone)?)\s*:\s*(.+)$/i);
  const email = matchField(/^Email\s*:\s*(.+)$/i);
  const streetAddress = matchField(/^(?:Patient\s*Address|Home\s*Address|Address)\s*:\s*(.+)$/i);
  const memberId = matchField(/^(?:Member\s*ID|Subscriber\s*ID)\s*:\s*(.+)$/i);
  const policyId = matchField(/^(?:Policy\s*ID|Group\s*ID)\s*:\s*(.+)$/i);
  const accountNumber = matchField(/^(?:Account(?:\s*(?:ID|No|#))?|MRN)\s*:\s*(.+)$/i);
  const payerName = matchField(/^(?:Payer|Insurer|Insurance)\s*:\s*(.+)$/i);

  const facilityName = matchField(/^(?:Facility|Provider|Hospital|Clinic)\s*:\s*(.+)$/i);
  const facilityAddressRaw = matchField(/^(?:Facility\s*Address|Service\s*Location|Treating\s*Address|Billing\s*Office)\s*:\s*(.+)$/i);
  const explicitServiceCountry = matchField(/^(?:Service\s*Country|Country\s*of\s*(?:Care|Service))\s*:\s*(.+)$/i);
  const currencyMatch = matchField(/^Currency\s*:\s*([A-Z]{3})$/i);

  let facilityCity: string | undefined;
  let facilityState: string | undefined;
  let facilityPostal: string | undefined;
  let facilityCountryCode: string | undefined;
  if (facilityAddressRaw) {
    const parts = facilityAddressRaw.split(",").map((p) => p.trim());
    if (parts.length >= 2) {
      facilityCity = parts[parts.length - 2];
      const tail = parts[parts.length - 1];
      const stateZip = tail.match(/^([A-Z]{2})\s+(\d{5}(?:-\d{4})?|[A-Z]\d[A-Z]\s?\d[A-Z]\d)$/i);
      if (stateZip) {
        facilityState = stateZip[1].toUpperCase();
        facilityPostal = stateZip[2].toUpperCase();
      } else {
        facilityCountryCode = tail;
      }
    }
  }

  const headerAddress = facilityAddressRaw ?? lines.slice(0, 18)
    .filter((line) => !/^(?:patient|member|subscriber|home|account)\b/i.test(line))
    .find((line) => /,\s*[A-Z]{2}\s+\d{5}(?:-\d{4})?\s*$/i.test(line));
  const usPostal = headerAddress?.match(/\b([A-Z]{2})\s+(\d{5}(?:-\d{4})?)\s*$/i);
  if (usPostal) {
    facilityState ??= usPostal[1].toUpperCase();
    facilityPostal ??= usPostal[2];
  }

  const facility: FacilityLocation = {
    name: facilityName,
    street: facilityAddressRaw,
    city: facilityCity,
    regionOrState: facilityState,
    postalCode: facilityPostal,
    countryCode: facilityCountryCode,
    explicitServiceCountry,
  };
  const detected = detectFacilityCountry(facility);

  const claimDiagnoses = new Set<string>();
  const dxHeader = matchField(/^(?:ICD-?10|Diagnos(?:is|es))\s*:\s*(.+)$/i);
  if (dxHeader) {
    for (const token of dxHeader.split(/[\s,;]+/)) {
      if (/^[A-TV-Z]\d{2}(?:\.[A-Z0-9]{1,4})?$/i.test(token)) {
        claimDiagnoses.add(token.toUpperCase());
      }
    }
  }

  const lineItems: ClaimLineItem[] = [];
  const defaultServiceDate = matchField(/^(?:Service\s*Date|Date\s*of\s*Service|DOS)\s*:\s*(\d{4}-\d{2}-\d{2})/i) ?? "";
  let ambiguousCharges = 0;

  for (const line of lines) {
    // Match lines containing CPT/HCPCS/service code + monetary figure
    // e.g. "2025-01-15 | 99285 | Mod 25 | ER Visit Level 5 | $4,250.00 | Dx: R07.9 | CARC: CO-50"
    const dateMatch = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const amountPattern = options.fromScan
      ? /(?<![\d.,])(?<sign>[-−(])?\s*(?:[$€£₹]|USD|AUD|CAD|EUR|GBP|NZD|SGD|INR)?\s*([0-9,]+\.\d{2})\b/gi
      : /(?:\$|USD|AUD|CAD|EUR|GBP|NZD|SGD|INR)?\s*([0-9,]+\.\d{2})\b/g;
    const amounts = [...line.matchAll(amountPattern)];
    const moneyMatch = amounts[0];
    const chargeText = line.replace(dateMatch?.[0] ?? "", "");
    const codeText = options.fromScan ? chargeText.replace(amountPattern, " ") : chargeText;
    const codeMatch = codeText.match(options.fromScan
      ? /\b(?:(?:CPT|HCPCS)\s*[:#]?\s*)?(\d{5}|[A-Z]\d{4}|\d{4}[A-Z])\b/i
      : /\b(?:CPT|HCPCS|Code|Item)?\s*[:#]?\s*([A-Z]?\d{4,5}[A-Z]?)\b/i);
    if (!moneyMatch || (!codeMatch && !options.fromScan)) continue;
    if (/^(?:DOB|SSN|Phone|Email|Patient|Member|Policy|Account|Total|Amount\s*Due|Facility|Payer)/i.test(line)) {
      continue;
    }
    const hasLabeledShare = options.fromScan && amounts.length === 2 &&
      /\bbilled\s*:?\s*$/i.test(line.slice(0, amounts[0].index)) &&
      /\b(?:your share|patient responsibility)\s*:?\s*$/i.test(line.slice(0, amounts[1].index)) &&
      !amounts[1].groups?.sign;
    if (options.fromScan) {
      if (/^(?:sub[ -]?total|(?:bill|grand)\s+total|balance|previous\s+balance|amount|insurance|pay(?:ment|ments|\s+by)|adjustment|discount|tax|copay|deductible|statement|invoice|service\s+date|provider|hospital|clinic|billing office)\b/i.test(line) ||
        !/\p{L}/u.test(codeText.replace(codeMatch?.[0] ?? "", ""))) continue;
      if ((!hasLabeledShare && amounts.length !== 1) || moneyMatch.groups?.sign || /[-−)]\s*$/.test(line)) {
        ambiguousCharges += 1;
        continue;
      }
    }

    const cptCode = codeMatch?.[1].toUpperCase() ?? "";
    const billedMinor = parseMoneyStringToMinor(moneyMatch[options.fromScan ? 2 : 1]);
    const share = hasLabeledShare ? parseMoneyStringToMinor(amounts[1][2]) : undefined;
    const serviceDate = dateMatch?.[1] ?? defaultServiceDate;

    const modMatch = line.match(/\b(?:Mod(?:ifiers?)?)[:\s]+([A-Z0-9]{2}(?:[\s,]+[A-Z0-9]{2})*)/i);
    const modifiers = modMatch ? modMatch[1].split(/[\s,]+/).map((m) => m.toUpperCase()) : [];

    const unitMatch = line.match(/\b(?:Units?|Qty)[:\s]+(\d+(?:\.\d+)?)/i);
    const units = unitMatch ? Math.max(1, Number.parseFloat(unitMatch[1])) : 1;

    const lineDxMatches = line.match(/\b[A-TV-Z]\d{2}(?:\.[A-Z0-9]{1,4})?\b/g) ?? [];
    lineDxMatches.forEach((d) => claimDiagnoses.add(d.toUpperCase()));

    const carcMatches = line.match(/\b(?:CO|PR|OA|PI)-\d{1,3}\b/g) ?? [];
    const rarcMatches = line.match(/\b(?:N\d{1,4}|M\d{1,4}|MA\d{1,4})\b/g) ?? [];

    const description = line
      .replace(dateMatch?.[0] ?? "", "")
      .replace(moneyMatch[0], "")
      .replace(hasLabeledShare ? /\bBilled\s*:?\s*|\b(?:Your share|Patient responsibility)\s*:?[^|]*$/gi : /$^/, "")
      .replace(options.fromScan ? codeMatch?.[0] ?? "" : "", "")
      .replace(/\b(?:CPT|HCPCS|Mod(?:ifiers?)?|Units?|Qty|Dx|CARC|RARC)\b[:\s]*/gi, "")
      .replace(/\|/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || `Service ${cptCode}`;

    lineItems.push({
      id: `txt-line-${lineItems.length + 1}`,
      lineNumber: lineItems.length + 1,
      cptCode,
      description,
      modifiers,
      units,
      billedMinor,
      patientRespMinor: share != null && share <= billedMinor ? share : undefined,
      serviceDate,
      setting: /office|clinic/i.test(line) ? "non_facility" : /lab|panel|assay|blood/i.test(line) ? "laboratory" : "facility",
      diagnosisCodes: lineDxMatches.length > 0 ? lineDxMatches.map((d) => d.toUpperCase()) : Array.from(claimDiagnoses),
      carcCodes: carcMatches.map((c) => c.toUpperCase()),
      rarcCodes: rarcMatches.map((r) => r.toUpperCase()),
    });
  }

  const insurancePaid = matchField(/^(?:Amount (?:paid by insurance|insurance paid)|Insurance (?:paid|payment)|Plan paid)\s*:\s*(\$?[\d,]+\.\d{2})$/i);
  const statedShare = matchField(/^(?:Your share(?: of the bill)?|Patient responsibility|Amount due)\s*:\s*(\$?[\d,]+\.\d{2})$/i);
  const scannedCurrencies = options.fromScan
    ? new Set(rawText.match(/\b(?:USD|AUD|CAD|EUR|GBP|NZD|SGD|INR)\b/g) ?? [])
    : new Set<string>();
  const scannedCurrency = scannedCurrencies.size === 1 ? [...scannedCurrencies][0] : undefined;
  const totalBilledMinor = lineItems.reduce((sum, li) => sum + li.billedMinor, 0);
  const dates = lineItems.map((l) => l.serviceDate).filter(Boolean).sort();

  return {
    id: `txt-claim-${Date.now()}`,
    title,
    format: "txt",
    extractionIncomplete: ambiguousCharges ? {
      isIncomplete: true,
      reason: "Some rows had unclear amounts.",
      omittedPagesOrLines: ambiguousCharges,
    } : undefined,
    currency: (currencyMatch?.toUpperCase() || scannedCurrency || (detected.countryCode === "US" && rawText.includes("$") ? "USD" : "XXX")) as CurrencyCode,
    totalBilledMinor,
    insurancePaidMinor: insurancePaid ? parseMoneyStringToMinor(insurancePaid) : undefined,
    patientResponsibilityMinor: statedShare ? parseMoneyStringToMinor(statedShare) : undefined,
    serviceDateStart: dates[0] || defaultServiceDate,
    serviceDateEnd: dates[dates.length - 1] || defaultServiceDate,
    facility,
    countryCode: detected.countryCode,
    countryResolution: detected.resolution,
    countryEvidence: detected.evidence,
    patient: {
      fullName,
      dateOfBirth,
      ssn,
      phone,
      email,
      streetAddress,
      memberId,
      policyId,
      accountNumber,
    },
    payer: payerName ? { name: payerName } : undefined,
    diagnosisCodes: Array.from(claimDiagnoses),
    policyClauseIds: [],
    lineItems,
    rawUnredactedText: rawText,
  };
}
