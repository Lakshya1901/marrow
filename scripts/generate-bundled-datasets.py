#!/usr/bin/env python3
"""
Extracts verified rates directly from fetched official government files in
/tmp/marrow-feeds/ and generates bundled JSON snapshots under src/data/.
"""
import csv
import json
import os
import xml.etree.ElementTree as ET
import zipfile

os.makedirs("src/data", exist_ok=True)

# ---------------------------------------------------------------------------
# 1. US CMS MPFS (RVU26D PPRRVU2026_Oct_nonQPP.csv) -> src/data/cms-mpfs.json
# ---------------------------------------------------------------------------
mpfs_targets = {
    "99281": "facility", "99282": "facility", "99283": "facility", "99284": "facility", "99285": "facility",
    "99202": "non_facility", "99203": "non_facility", "99204": "non_facility", "99205": "non_facility",
    "99212": "non_facility", "99213": "non_facility", "99214": "non_facility", "99215": "non_facility",
    "70450": "non_facility", "70551": "non_facility", "70552": "non_facility", "70553": "non_facility",
    "71045": "non_facility", "71046": "non_facility", "71047": "non_facility", "71048": "non_facility",
    "72148": "non_facility", "73721": "non_facility", "74176": "non_facility", "74177": "non_facility", "74178": "non_facility",
    "76700": "non_facility", "93000": "non_facility", "93005": "non_facility", "93010": "facility",
    "93306": "non_facility", "96372": "non_facility", "96374": "facility",
    "11102": "non_facility", "12001": "facility", "12002": "facility", "27447": "facility",
    "29125": "facility", "44970": "facility", "45378": "facility", "45380": "facility",
    "47562": "facility", "64483": "facility", "66984": "facility",
    "88141": "laboratory", "88304": "laboratory", "88305": "laboratory", "88307": "laboratory", "88312": "laboratory",
}

mpfs_rates = []
with zipfile.ZipFile("/tmp/marrow-feeds/us_rvu26d.zip") as z:
    raw = z.read("PPRRVU2026_Oct_nonQPP.csv").decode("latin1").splitlines()
    for row in csv.reader(raw[10:]):
        if len(row) < 26:
            continue
        code = row[0].strip()
        mod = row[1].strip()
        if code in mpfs_targets and mod == "":
            nf_tot = float(row[11] or 0)
            fac_tot = float(row[12] or 0)
            cf = float(row[25] or 33.4009)
            nf_cents = round(nf_tot * cf * 100)
            fac_cents = round(fac_tot * cf * 100)
            default_setting = mpfs_targets[code]
            unit_cents = fac_cents if default_setting == "facility" and fac_cents > 0 else nf_cents
            if unit_cents <= 0:
                continue
            mpfs_rates.append({
                "code": code,
                "codingSystem": "CPT",
                "description": row[2].strip(),
                "scheduleId": "US_CMS_MPFS",
                "countryCode": "US",
                "currency": "USD",
                "unitRateMinor": unit_cents,
                "facilityRateMinor": fac_cents,
                "nonFacilityRateMinor": nf_cents,
                "locality": "National (Unadjusted GPCI 1.0)",
                "setting": default_setting,
                "effectiveStart": "2025-01-01",
                "effectiveEnd": "2026-12-31",
                "releaseId": "RVU26D",
                "sourceUrl": "https://www.cms.gov/medicare/payment/fee-schedules/physician/pfs-relative-value-files/rvu26d",
                "amountMeaning": "allowed_fee",
            })

mpfs_rates.sort(key=lambda r: r["code"])
mpfs_snapshot = {
    "countryCode": "US",
    "countryName": "United States",
    "scheduleId": "US_CMS_MPFS",
    "scheduleName": "CMS Medicare Physician Fee Schedule (MPFS)",
    "codingSystems": ["CPT", "HCPCS"],
    "currency": "USD",
    "releaseId": "RVU26D",
    "effectivePeriod": "2026-10-01 to 2026-12-31 (2025-2026 baseline)",
    "sourceUrl": "https://www.cms.gov/medicare/payment/fee-schedules/physician/pfs-relative-value-files/rvu26d",
    "verifiedFromOfficialRelease": True,
    "verificationNote": "Extracted directly from CMS PPRRVU2026_Oct_nonQPP.csv (CF 33.4009) in rvu26d-updated-08-26-2026.zip.",
    "rates": mpfs_rates,
}
with open("src/data/cms-mpfs.json", "w") as f:
    json.dump(mpfs_snapshot, f, indent=2)
    f.write("\n")

# ---------------------------------------------------------------------------
# 2. US CMS CLFS (26clabq4 PUF_CLFS_CY2026_Q4V1.csv) -> src/data/cms-clfs.json
# ---------------------------------------------------------------------------
clfs_targets = {
    "80048", "80053", "80061", "80076", "81001", "81003", "82310", "82465",
    "82565", "82728", "82947", "83036", "84132", "84295", "84439", "84443",
    "84478", "85025", "85027", "85610", "86592", "86803", "87070", "87086",
    "87491", "87591",
}
clfs_rates = []
with zipfile.ZipFile("/tmp/marrow-feeds/us_26clabq4.zip") as z:
    lines = z.read("PUF_CLFS_CY2026_Q4V1.csv").decode("latin1").splitlines()[4:]
    for row in csv.DictReader(lines):
        code = row["HCPCS"].strip()
        mod = row["MOD"].strip()
        if code in clfs_targets and mod == "":
            cents = round(float(row["RATE"]) * 100)
            clfs_rates.append({
                "code": code,
                "codingSystem": "CPT",
                "description": row["SHORTDESC"].strip(),
                "scheduleId": "US_CMS_CLFS",
                "countryCode": "US",
                "currency": "USD",
                "unitRateMinor": cents,
                "locality": "National Clinical Lab Limit",
                "setting": "laboratory",
                "effectiveStart": "2025-01-01",
                "effectiveEnd": "2026-12-31",
                "releaseId": "26CLABQ4",
                "sourceUrl": "https://www.cms.gov/medicare/payment/fee-schedules/clinical-laboratory-fee-schedule-clfs/files/26clabq4",
                "amountMeaning": "allowed_fee",
            })

clfs_rates.sort(key=lambda r: r["code"])
clfs_snapshot = {
    "countryCode": "US",
    "countryName": "United States",
    "scheduleId": "US_CMS_CLFS",
    "scheduleName": "CMS Clinical Laboratory Fee Schedule (CLFS)",
    "codingSystems": ["CPT", "HCPCS"],
    "currency": "USD",
    "releaseId": "26CLABQ4",
    "effectivePeriod": "2026-01-01 to 2026-12-31",
    "sourceUrl": "https://www.cms.gov/medicare/payment/fee-schedules/clinical-laboratory-fee-schedule-clfs/files/26clabq4",
    "verifiedFromOfficialRelease": True,
    "verificationNote": "Extracted directly from CMS PUF_CLFS_CY2026_Q4V1.csv inside 26clabq4.zip.",
    "rates": clfs_rates,
}
with open("src/data/cms-clfs.json", "w") as f:
    json.dump(clfs_snapshot, f, indent=2)
    f.write("\n")

# ---------------------------------------------------------------------------
# 3. Australia MBS (MBS-XML-20261101.XML)
# ---------------------------------------------------------------------------
au_targets = {
    "3": "non_facility", "23": "non_facility", "36": "non_facility", "44": "non_facility",
    "104": "non_facility", "110": "non_facility", "5000": "non_facility", "5020": "non_facility",
    "55028": "non_facility", "56001": "non_facility", "58503": "non_facility",
    "63001": "non_facility", "65070": "laboratory", "66500": "laboratory",
}
au_rates = []
tree = ET.parse("/tmp/marrow-feeds/au_mbs_20261101.xml")
for child in tree.getroot():
    inum = (child.findtext("ItemNum") or "").strip()
    if inum in au_targets:
        fee_txt = child.findtext("ScheduleFee")
        if not fee_txt:
            continue
        cents = round(float(fee_txt) * 100)
        desc = " ".join((child.findtext("Description") or "").split())[:140]
        au_rates.append({
            "code": inum,
            "codingSystem": "MBS",
            "description": desc,
            "scheduleId": "AU_MBS",
            "countryCode": "AU",
            "currency": "AUD",
            "unitRateMinor": cents,
            "locality": "Australia National MBS",
            "setting": au_targets[inum],
            "effectiveStart": "2025-01-01",
            "effectiveEnd": "2026-12-31",
            "releaseId": "MBS-XML-20261101",
            "sourceUrl": "https://www.mbsonline.gov.au/internet/mbsonline/publishing.nsf/Content/Downloads",
            "amountMeaning": "allowed_fee",
        })

au_snapshot = {
    "countryCode": "AU",
    "countryName": "Australia",
    "scheduleId": "AU_MBS",
    "scheduleName": "Australian Medicare Benefits Schedule (MBS)",
    "codingSystems": ["MBS"],
    "currency": "AUD",
    "releaseId": "MBS-XML-20261101",
    "effectivePeriod": "2026-11-01 to 2026-12-31",
    "sourceUrl": "https://www.mbsonline.gov.au/internet/mbsonline/publishing.nsf/Content/Downloads-20261101",
    "verifiedFromOfficialRelease": True,
    "verificationNote": "Extracted directly from Department of Health MBS-XML-20261101.XML.",
    "rates": sorted(au_rates, key=lambda r: int(r["code"])),
}

# ---------------------------------------------------------------------------
# 4. Canada Ontario OHIP (moh-ohip-fee-schedule-master-text-2026-11-09.txt)
# ---------------------------------------------------------------------------
ohip_desc = {
    "A001": ("Minor assessment (office/family practice)", "non_facility"),
    "A003": ("General assessment (office/family practice)", "non_facility"),
    "A007": ("Intermediate assessment or well-baby care", "non_facility"),
    "G001": ("Venipuncture / blood collection", "laboratory"),
    "H101": ("Emergency department minor assessment (weekday)", "facility"),
    "H102": ("Emergency department comprehensive assessment (weekday)", "facility"),
    "H103": ("Emergency department multiple systems assessment (weekday)", "facility"),
    "H104": ("Emergency department re-assessment (weekday)", "facility"),
    "H152": ("Emergency department comprehensive assessment (weekend/holiday)", "facility"),
    "L393": ("Laboratory diagnostic assay (OHIP L393)", "laboratory"),
}
ca_rates = []
with open("/tmp/marrow-feeds/ca_ohip_master_20261109.txt") as f:
    for line in f:
        code = line[0:4]
        if code in ohip_desc:
            eff = line[4:12]
            exp = line[12:20]
            if exp != "99999999":
                continue
            fee_raw = int(line[20:31]) # 4 decimals -> divide by 100 to get cents
            cents = round(fee_raw / 100)
            if cents <= 0:
                continue
            desc, setting = ohip_desc[code]
            ca_rates.append({
                "code": code,
                "codingSystem": "OHIP",
                "description": desc,
                "scheduleId": "CA_ON_OHIP",
                "countryCode": "CA",
                "currency": "CAD",
                "unitRateMinor": cents,
                "locality": "Ontario (OHIP)",
                "setting": setting,
                "effectiveStart": f"{eff[0:4]}-{eff[4:6]}-{eff[6:8]}",
                "effectiveEnd": "2027-03-31",
                "releaseId": "OHIP-FSM-2026-11-09",
                "sourceUrl": "https://www.ontario.ca/page/ohip-schedule-benefits-and-fees",
                "amountMeaning": "allowed_fee",
            })

ca_snapshot = {
    "countryCode": "CA",
    "countryName": "Canada",
    "scheduleId": "CA_ON_OHIP",
    "scheduleName": "Ontario · OHIP Schedule of Benefits",
    "codingSystems": ["OHIP"],
    "currency": "CAD",
    "releaseId": "OHIP-FSM-2026-11-09",
    "effectivePeriod": "2026-04-01 to 2027-03-31",
    "sourceUrl": "https://www.ontario.ca/page/ohip-schedule-benefits-and-fees",
    "verifiedFromOfficialRelease": True,
    "verificationNote": "Extracted directly from moh-ohip-fee-schedule-master-text-2026-11-09.txt.",
    "requiresSchemeDetail": {
        "prompt": "Confirm province/territory of care (only Ontario OHIP insured services are scoped)",
        "field": "regionOrState",
        "options": ["Ontario (ON)", "Other Canadian Province / Territory (Out of Scope)"],
    },
    "rates": sorted(ca_rates, key=lambda r: r["code"]),
}

# ---------------------------------------------------------------------------
# 5. Singapore MOH Fee Benchmarks (feebenchmarks.xlsx - sheet2 Surgeon ranges)
# ---------------------------------------------------------------------------
sg_rates = []
with zipfile.ZipFile("/tmp/marrow-feeds/sg_moh_feebenchmarks.xlsx") as z:
    shared = []
    root = ET.fromstring(z.read("xl/sharedStrings.xml"))
    ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    for si in root.findall("s:si", ns):
        shared.append("".join(si.itertext()))
    sroot = ET.fromstring(z.read("xl/worksheets/sheet2.xml"))
    sg_targets = {"SA700T", "SB701K", "SB810K", "SF701I", "SF702C", "SG700A"}
    for row in sroot.findall(".//s:row", ns):
        vals = []
        for c in row.findall("s:c", ns):
            t = c.attrib.get("t")
            v = c.find("s:v", ns)
            if v is not None and v.text is not None:
                vals.append(shared[int(v.text)] if t == "s" else v.text)
            else:
                vals.append("")
        if len(vals) >= 8 and vals[3].strip() in sg_targets:
            code = vals[3].strip()
            try:
                low_cents = round(float(vals[6]) * 100)
                high_cents = round(float(vals[7]) * 100)
            except ValueError:
                continue
            sg_rates.append({
                "code": code,
                "codingSystem": "MOH",
                "description": f"{vals[4].strip()} (Surgeon Fee Benchmark)",
                "scheduleId": "SG_MOH_BENCHMARKS",
                "countryCode": "SG",
                "currency": "SGD",
                "unitRateMinor": high_cents,
                "rangeMinMinor": low_cents,
                "rangeMaxMinor": high_cents,
                "locality": "Singapore Private Sector (Surgeon)",
                "setting": "facility",
                "effectiveStart": "2025-01-01",
                "effectiveEnd": "2026-12-31",
                "releaseId": "MOH-FB-2026-06",
                "sourceUrl": "https://www.moh.gov.sg/managing-expenses/bills-and-fee-benchmarks/hospital-bills-and-fee-benchmarks/",
                "amountMeaning": "fee_range",
            })

sg_snapshot = {
    "countryCode": "SG",
    "countryName": "Singapore",
    "scheduleId": "SG_MOH_BENCHMARKS",
    "scheduleName": "MOH Private-Sector Surgeon Fee Benchmarks (TOSP)",
    "codingSystems": ["MOH"],
    "currency": "SGD",
    "releaseId": "MOH-FB-2026-06",
    "effectivePeriod": "2026-06-01 to 2026-12-31",
    "sourceUrl": "https://www.moh.gov.sg/managing-expenses/bills-and-fee-benchmarks/hospital-bills-and-fee-benchmarks/",
    "verifiedFromOfficialRelease": True,
    "verificationNote": "Extracted directly from Singapore MOH feebenchmarks.xlsx (Single Coded TOSP Surgeon Fee Benchmarks).",
    "requiresSchemeDetail": {
        "prompt": "Confirm billed component (this snapshot covers Surgeon Fee Benchmarks; Hospital & Anaesthetist components differ)",
        "field": "tariffTier",
        "options": ["Surgeon Component", "Anaesthetist Component (Out of Scope)", "Hospital Component (Out of Scope)"],
    },
    "rates": sg_rates,
}

with open("src/data/verified-intl-schedules.json", "w") as f:
    json.dump([au_snapshot, ca_snapshot, sg_snapshot], f, indent=2)
    f.write("\n")

print(f"Generated: cms-mpfs.json ({len(mpfs_rates)} rates), cms-clfs.json ({len(clfs_rates)} rates), AU ({len(au_rates)} rates), CA ({len(ca_rates)} rates), SG ({len(sg_rates)} rates)")
