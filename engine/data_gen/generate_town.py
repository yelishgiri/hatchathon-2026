"""Generate a synthetic small-town ledger with planted audit issues.

Client: Town of Magnolia Springs, MS (fictional). Fiscal year Oct 1 2025 - Sep 30 2026.

Outputs (in the output directory):
  general_ledger.csv      QuickBooks Desktop style "General Ledger" report export
                          (account section headers, Total rows, comma amounts)
  vendors.csv             Vendor contact list
  employees.csv           Employee list
  budget.csv              Adopted expenditure budget by fund / account
  bank_<last4>.pdf        Bank statements, one per cash account, full fiscal year
  answer_key.json         The planted anomalies (used by tests and the demo scorecard)

All names, addresses and numbers are fictional. Run:
    python data_gen/generate_town.py --out sample_data
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import random
from collections import defaultdict
from pathlib import Path

FY_START = dt.date(2025, 10, 1)
FY_END = dt.date(2026, 9, 30)
TOWN = "Town of Magnolia Springs"
BANK = "First Magnolia Bank"

FUNDS = {"10": "General Fund", "20": "Street Fund", "40": "Water & Sewer Fund"}
CASH = {
    "10": ("10-1010", "Cash - Operating (FMB x4410)", "4410"),
    "20": ("20-1010", "Cash - Street (FMB x4428)", "4428"),
    "40": ("40-1010", "Cash - Water & Sewer (FMB x4436)", "4436"),
}
OPENING = {"10": 412_350.22, "20": 88_400.10, "40": 156_780.45}

ACCOUNTS = {
    "10-1010": CASH["10"][1],
    "20-1010": CASH["20"][1],
    "40-1010": CASH["40"][1],
    "10-1100": "Accounts Receivable",
    "10-4010": "Ad Valorem Tax Revenue",
    "10-4020": "Sales Tax Revenue",
    "10-4030": "Fines & Forfeitures",
    "10-4040": "Licenses & Permits",
    "10-4050": "Grant Revenue",
    "10-5100": "Salaries & Wages",
    "10-5200": "Utilities",
    "10-5300": "Supplies",
    "10-5400": "Professional Services",
    "10-5500": "Repairs & Maintenance",
    "10-5600": "Insurance",
    "10-5700": "Fuel",
    "10-5800": "Capital Outlay",
    "10-5900": "Bank Service Charges",
    "20-4060": "State Street Aid / Gas Tax",
    "20-5100": "Salaries & Wages",
    "20-5300": "Supplies",
    "20-5500": "Street Repairs & Maintenance",
    "20-5700": "Fuel",
    "40-4100": "Water Sales",
    "40-4110": "Sewer Charges",
    "40-4120": "Tap Fees",
    "40-5100": "Salaries & Wages",
    "40-5200": "Utilities - Pumping",
    "40-5300": "Chemicals & Supplies",
    "40-5500": "Repairs & Maintenance",
    "40-5900": "Bank Service Charges",
}

VENDORS = [
    # name, address, city, phone, created
    (
        "Magnolia Electric Co-op",
        "1200 Power Line Rd",
        "Magnolia Springs",
        "601-555-0110",
        "2014-03-02",
    ),
    ("Longleaf Telephone Co", "88 Exchange St", "Hattiesburg", "601-555-0142", "2015-06-11"),
    ("Longleaf Fuel & Supply", "4410 Hwy 49 N", "Hattiesburg", "601-555-0177", "2016-01-20"),
    ("Pinecrest Office Supply", "301 Main St", "Magnolia Springs", "601-555-0123", "2013-09-14"),
    ("Harlan & Pierce, PLLC", "500 Court Sq Ste 2", "Hattiesburg", "601-555-0190", "2012-02-07"),
    ("Gulf States Municipal Insurance", "77 Riverside Dr", "Jackson", "601-555-0155", "2011-07-30"),
    ("Delta Pump & Pipe", "912 Industrial Pkwy", "Laurel", "601-555-0168", "2017-04-18"),
    ("Southern Water Chemicals", "45 Commerce Blvd", "Gulfport", "228-555-0131", "2016-10-05"),
    ("Gulf Asphalt Paving", "2300 Quarry Rd", "Purvis", "601-555-0184", "2018-05-22"),
    ("Bayou Equipment Rental", "610 Rental Row", "Petal", "601-555-0119", "2019-08-01"),
    ("Hub City Hardware", "1415 Broadway Dr", "Hattiesburg", "601-555-0137", "2014-11-12"),
    ("Pine Ridge Auto & Fleet", "73 Garage Ln", "Magnolia Springs", "601-555-0146", "2015-03-03"),
    ("Coastal Uniform Co", "19 Textile Ave", "Biloxi", "228-555-0162", "2020-01-15"),
    ("Mid-South Code Services", "260 Inspector Way", "Laurel", "601-555-0129", "2021-06-09"),
    ("Tri-County Waste Haulers", "8800 Landfill Rd", "Sumrall", "601-555-0151", "2016-12-01"),
    ("Statewide Police Equipment", "1 Patrol Pl", "Jackson", "601-555-0188", "2018-02-26"),
    ("PayGulf Payroll Services", "400 Payroll Plz", "Hattiesburg", "601-555-0100", "2019-01-02"),
    # Planted shell vendor: created late in the year, shares an employee's address.
    (
        "Riverbend Consulting Group",
        "418 Cypress Lane",
        "Magnolia Springs",
        "601-555-0199",
        "2026-07-20",
    ),
]

EMPLOYEES = [
    ("Carl Whitfield", "Deputy Town Clerk", "418 Cypress Ln.", "Magnolia Springs", "601-555-0199"),
    ("Dorothy Reyes", "Town Clerk", "12 Azalea Ct", "Magnolia Springs", "601-555-0203"),
    ("Marcus Lee", "Police Chief", "905 Oak Hollow Dr", "Magnolia Springs", "601-555-0211"),
    ("Janet Ruiz", "Patrol Officer", "77 Pecan St", "Purvis", "601-555-0219"),
    ("Earl Tatum", "Public Works Supervisor", "3 Mill Pond Rd", "Magnolia Springs", "601-555-0227"),
    ("Kevin Boone", "Street Crew", "1440 County Rd 30", "Sumrall", "601-555-0235"),
    ("Alicia Grant", "Water Operator", "61 Spring Branch Rd", "Magnolia Springs", "601-555-0243"),
    ("Tom Nguyen", "Water Operator", "220 Elm St", "Petal", "601-555-0251"),
    ("Brenda Hall", "Court Clerk", "18 Dogwood Dr", "Magnolia Springs", "601-555-0259"),
    ("Luis Ortega", "Maintenance", "509 Hwy 589", "Purvis", "601-555-0267"),
]

USERS = ["dreyes", "cwhitfield"]


class Ledger:
    def __init__(self, seed: int = 42):
        self.rng = random.Random(seed)
        self.txns: list[dict] = []
        self.next_no = 1001
        self.check_no = {"10": 10230, "20": 3100, "40": 5100}
        self.invoice_seq = defaultdict(lambda: self.rng.randint(1000, 9000))
        # bank_overrides: trans_no -> dict(amount=..., skip=True, lag=...)
        self.bank_overrides: dict[int, dict] = {}
        self.bank_only: dict[str, list[dict]] = defaultdict(list)

    # -- helpers ---------------------------------------------------------
    def weekday_in_month(self, year: int, month: int, lo: int = 1, hi: int = 28) -> dt.date:
        while True:
            d = dt.date(year, month, self.rng.randint(lo, hi))
            if d.weekday() < 5:
                return d

    def amt(self, lo: float, hi: float) -> float:
        v = round(self.rng.uniform(lo, hi), 2)
        if v == int(v):  # keep normal amounts off round dollars
            v += 0.37
        return v

    def entered(
        self, d: dt.date, user: str | None = None, lag_days: int | None = None
    ) -> tuple[str, str]:
        lag = self.rng.choice([0, 0, 0, 1, 1, 2]) if lag_days is None else lag_days
        e = d + dt.timedelta(days=lag)
        while e.weekday() >= 5 and lag_days is None:
            e += dt.timedelta(days=1)
        ts = dt.datetime.combine(
            e, dt.time(self.rng.randint(8, 16), self.rng.randint(0, 59), self.rng.randint(0, 59))
        )
        return ts.strftime("%m/%d/%Y %H:%M:%S"), user or self.rng.choice(USERS)

    def invoice(self, vendor: str) -> str:
        self.invoice_seq[vendor] += self.rng.randint(1, 40)
        return str(self.invoice_seq[vendor])

    def add(self, ttype, date, num, name, memo, lines, user=None, entered=None) -> int:
        no = self.next_no
        self.next_no += 1
        ent, usr = entered if entered else self.entered(date, user)
        self.txns.append(
            dict(
                trans_no=no,
                type=ttype,
                date=date,
                num=num,
                name=name,
                memo=memo,
                lines=lines,
                entered=ent,
                user=usr if user is None else user,
            )
        )
        return no

    def check(
        self, fund, date, vendor, exp_acct, amount, memo=None, cash_fund=None, skip_number=False
    ) -> int:
        cf = cash_fund or fund
        memo = memo if memo is not None else f"Inv #{self.invoice(vendor)}"
        no = self.add(
            "Check",
            date,
            "CHK",
            vendor,
            memo,
            [(exp_acct, amount, 0.0), (CASH[cf][0], 0.0, amount)],
        )
        self.txns[-1]["cash_fund"] = cf
        self.txns[-1]["skip_before"] = skip_number
        return no

    def number_checks(self):
        """Assign check numbers in date order per bank account (as a real checkbook would)."""
        for t in self.txns:
            if t["num"] == "CHK":
                cf = t["cash_fund"]
                if t.get("skip_before"):
                    self.check_no[cf] += 1
                    t["missing_before"] = str(self.check_no[cf])
                self.check_no[cf] += 1
                t["num"] = str(self.check_no[cf])

    def deposit(self, fund, date, payer, rev_acct, amount, memo="Deposit") -> int:
        return self.add(
            "Deposit",
            date,
            "",
            payer,
            memo,
            [(CASH[fund][0], amount, 0.0), (rev_acct, 0.0, amount)],
        )

    def eft(self, fund, date, payee, exp_acct, amount, memo) -> int:
        return self.add(
            "Check",
            date,
            "EFT",
            payee,
            memo,
            [(exp_acct, amount, 0.0), (CASH[fund][0], 0.0, amount)],
        )


def months():
    d = FY_START
    while d <= FY_END:
        yield d.year, d.month
        d = dt.date(d.year + (d.month == 12), d.month % 12 + 1, 1)


def build(seed: int = 42):
    L = Ledger(seed)
    r = L.rng
    key: list[dict] = []

    # ---------------- normal activity ----------------
    # Biweekly payroll every other Friday
    d = dt.date(2025, 10, 3)
    while d <= FY_END:
        L.eft("10", d, "PayGulf Payroll Services", "10-5100", L.amt(9800, 10600), "Payroll")
        L.eft("20", d, "PayGulf Payroll Services", "20-5100", L.amt(1900, 2200), "Payroll")
        L.eft("40", d, "PayGulf Payroll Services", "40-5100", L.amt(4200, 4700), "Payroll")
        d += dt.timedelta(days=14)

    for y, m in months():
        # General fund expenses
        L.check(
            "10",
            L.weekday_in_month(y, m, 3, 12),
            "Magnolia Electric Co-op",
            "10-5200",
            L.amt(1800, 2600),
        )
        L.check(
            "10",
            L.weekday_in_month(y, m, 3, 12),
            "Longleaf Telephone Co",
            "10-5200",
            L.amt(300, 450),
        )
        L.check(
            "10",
            L.weekday_in_month(y, m, 1, 10),
            "Harlan & Pierce, PLLC",
            "10-5400",
            1250.37,
            memo=f"Retainer {dt.date(y, m, 1):%b %Y}",
        )
        L.check(
            "10",
            L.weekday_in_month(y, m, 10, 26),
            "Longleaf Fuel & Supply",
            "10-5700",
            L.amt(600, 1400),
        )
        L.check(
            "10",
            L.weekday_in_month(y, m, 5, 25),
            "Tri-County Waste Haulers",
            "10-5400",
            L.amt(2100, 2600),
        )
        for _ in range(r.randint(2, 4)):
            L.check(
                "10",
                L.weekday_in_month(y, m),
                r.choice(["Pinecrest Office Supply", "Hub City Hardware", "Coastal Uniform Co"]),
                "10-5300",
                L.amt(80, 1800),
            )
        for _ in range(r.randint(1, 2)):
            L.check(
                "10",
                L.weekday_in_month(y, m),
                r.choice(["Pine Ridge Auto & Fleet", "Hub City Hardware"]),
                "10-5500",
                L.amt(150, 3500),
            )
        if m in (1, 4, 7, 10):
            L.check(
                "10",
                L.weekday_in_month(y, m, 5, 20),
                "Gulf States Municipal Insurance",
                "10-5600",
                L.amt(3000, 4800),
            )
        if m in (3, 9):
            L.check(
                "10",
                L.weekday_in_month(y, m, 5, 20),
                "Mid-South Code Services",
                "10-5400",
                L.amt(900, 1600),
            )

        # General fund revenue
        L.deposit(
            "10",
            L.weekday_in_month(y, m, 12, 18),
            "MS Department of Revenue",
            "10-4020",
            L.amt(18000, 24000),
            "Sales tax diversion",
        )
        for wk in range(4):
            L.deposit(
                "10",
                L.weekday_in_month(y, m, 1 + wk * 7, 7 + wk * 7),
                "Municipal Court",
                "10-4030",
                L.amt(400, 1500),
                "Court fines",
            )
        if r.random() < 0.6:
            L.deposit(
                "10",
                L.weekday_in_month(y, m),
                "Privilege License Payments",
                "10-4040",
                L.amt(150, 900),
                "Licenses & permits",
            )
        if m in (1, 2, 3):
            L.deposit(
                "10",
                L.weekday_in_month(y, m, 10, 25),
                "County Tax Collector",
                "10-4010",
                L.amt(30000, 60000),
                "Ad valorem settlement",
            )

        # Street fund
        L.deposit(
            "20",
            L.weekday_in_month(y, m, 10, 20),
            "MS Department of Revenue",
            "20-4060",
            L.amt(3000, 4000),
            "Gas tax / street aid",
        )
        L.check(
            "20",
            L.weekday_in_month(y, m, 10, 26),
            "Longleaf Fuel & Supply",
            "20-5700",
            L.amt(250, 600),
        )
        if r.random() < 0.7:
            L.check("20", L.weekday_in_month(y, m), "Hub City Hardware", "20-5300", L.amt(60, 700))
        if m in (11, 3, 5, 8):
            L.check(
                "20", L.weekday_in_month(y, m), "Gulf Asphalt Paving", "20-5500", L.amt(5200, 9800)
            )

        # Water & sewer fund
        for wk in range(4):
            dd = L.weekday_in_month(y, m, 1 + wk * 7, 7 + wk * 7)
            L.deposit(
                "40",
                dd,
                "Utility Billing Collections",
                "40-4100",
                L.amt(4200, 6000),
                "Water billing deposit",
            )
            L.deposit(
                "40",
                dd,
                "Utility Billing Collections",
                "40-4110",
                L.amt(1300, 2000),
                "Sewer billing deposit",
            )
        L.check(
            "40",
            L.weekday_in_month(y, m, 3, 12),
            "Magnolia Electric Co-op",
            "40-5200",
            L.amt(2600, 3900),
        )
        L.check(
            "40", L.weekday_in_month(y, m), "Southern Water Chemicals", "40-5300", L.amt(900, 2400)
        )
        if r.random() < 0.7:
            L.check(
                "40", L.weekday_in_month(y, m), "Delta Pump & Pipe", "40-5500", L.amt(300, 2800)
            )

        # Bank service charges, recorded on the last business day
        last = dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(days=1)
        while last.weekday() >= 5:
            last -= dt.timedelta(days=1)
        for f in ("10", "40"):
            L.add(
                "Check",
                last,
                "",
                BANK,
                "Service charge",
                [
                    (f"{f}-5900", 25.0 if f == "10" else 18.0, 0.0),
                    (CASH[f][0], 0.0, 25.0 if f == "10" else 18.0),
                ],
            )

    # Capital outlay, board-approved
    L.check(
        "10",
        dt.date(2026, 1, 13),
        "Statewide Police Equipment",
        "10-5800",
        28_744.18,
        memo="Patrol vehicle - board approved 12/9",
    )
    L.check(
        "10",
        dt.date(2026, 5, 19),
        "Statewide Police Equipment",
        "10-5800",
        12_380.64,
        memo="Radios - board approved 4/14",
    )
    L.deposit(
        "10",
        dt.date(2026, 4, 9),
        "State Grant Program",
        "10-4050",
        15_118.40,
        "Public safety grant",
    )

    # Normal weekday reclass journal entries
    for d in (dt.date(2025, 12, 17), dt.date(2026, 3, 25), dt.date(2026, 6, 24)):
        a = L.amt(120, 900)
        L.add(
            "General Journal",
            d,
            f"JE{d:%m%y}",
            "",
            "Reclass supplies coded to repairs",
            [("10-5300", a, 0.0), ("10-5500", 0.0, a)],
            user="dreyes",
        )

    # A voided check (present in sequence, zero amount, never clears)
    L.check("10", dt.date(2026, 1, 21), "Hub City Hardware", "10-5300", 0.0, memo="VOID")

    # ---------------- planted anomalies ----------------
    def plant(aid, title, test_id, trans=None, extra=None):
        key.append(
            dict(id=aid, title=title, expected_test=test_id, trans_nos=trans or [], **(extra or {}))
        )

    t1 = L.check(
        "10", dt.date(2026, 2, 10), "Longleaf Fuel & Supply", "10-5700", 1386.42, memo="Inv #4471"
    )
    t2 = L.check(
        "10",
        dt.date(2026, 2, 24),
        "Longleaf Fuel & Supply",
        "10-5700",
        1386.42,
        memo="INV-4471 fuel",
    )
    plant("A01", "Duplicate payment of Longleaf Fuel invoice 4471", "T01", [t1, t2])

    t1 = L.check(
        "40", dt.date(2026, 5, 6), "Delta Pump & Pipe", "40-5500", 2914.80, memo="Inv 88213"
    )
    t2 = L.check(
        "40",
        dt.date(2026, 5, 29),
        "Delta Pump & Pipe",
        "40-5500",
        2914.80,
        memo="Invoice #88213 pump repair",
    )
    plant("A02", "Duplicate payment of Delta Pump invoice 88213", "T01", [t1, t2])

    gap_txn = L.check(
        "10", dt.date(2026, 4, 7), "Pinecrest Office Supply", "10-5300", 341.19, skip_number=True
    )

    shell = [
        L.check("10", d, "Riverbend Consulting Group", "10-5400", a, memo=m)
        for d, a, m in [
            (dt.date(2026, 8, 4), 4375.00, "Consulting - grant writing"),
            (dt.date(2026, 8, 28), 4620.00, "Consulting - phase 2"),
            (dt.date(2026, 9, 18), 4810.00, "Consulting - final"),
        ]
    ]
    plant(
        "A04",
        "Vendor Riverbend Consulting shares deputy clerk's address and phone",
        "T08",
        shell,
        {"vendor": "Riverbend Consulting Group"},
    )
    plant(
        "A05",
        "New vendor (created Jul 2026) paid $13,805 in its first 60 days",
        "T09",
        shell,
        {"vendor": "Riverbend Consulting Group"},
    )

    split = [
        L.check("20", d, "Bayou Equipment Rental", "20-5500", a)
        for d, a in [
            (dt.date(2026, 6, 8), 4975.00),
            (dt.date(2026, 6, 9), 4960.00),
            (dt.date(2026, 6, 11), 4990.00),
        ]
    ]
    plant(
        "A06",
        "Three Bayou Equipment payments just under the $5,000 quote threshold in 4 days",
        "T03",
        split,
    )

    post = [
        L.add(
            "General Journal",
            FY_END,
            "ADJ-01",
            "",
            "Adjust revenue",
            [("10-1100", 12_480.55, 0.0), ("10-4020", 0.0, 12_480.55)],
            user="admin",
            entered=L.entered(dt.date(2026, 11, 3), "admin", lag_days=0),
        ),
        L.add(
            "General Journal",
            FY_END,
            "ADJ-02",
            "",
            "Move repairs",
            [("40-5500", 6_215.30, 0.0), ("20-5500", 0.0, 6_215.30)],
            user="admin",
            entered=L.entered(dt.date(2026, 11, 3), "admin", lag_days=0),
        ),
    ]
    plant(
        "A07", "Two journal entries back-dated to 9/30 but entered on 11/3 by 'admin'", "T06", post
    )

    t = L.add(
        "General Journal",
        dt.date(2026, 3, 15),
        "JE0315",
        "",
        "Court revenue adj",
        [("10-1100", 25_000.00, 0.0), ("10-4030", 0.0, 25_000.00)],
        user="cwhitfield",
        entered=L.entered(dt.date(2026, 3, 15), "cwhitfield", lag_days=0),
    )
    plant("A08", "Round $25,000 manual entry to revenue posted on a Sunday", "T05", [t])

    L.bank_only["10"].append(
        dict(date=dt.date(2026, 7, 14), desc="ONLINE TRANSFER TO XXXXX8841", amount=-1850.00)
    )
    plant(
        "A09",
        "$1,850 online transfer out of General Fund bank account not recorded in the books",
        "T10",
        [],
        {"bank_amount": -1850.00, "bank_date": "2026-07-14"},
    )

    t = L.check("10", dt.date(2026, 3, 3), "Pinecrest Office Supply", "10-5300", 612.18)
    L.bank_overrides[t] = {"skip": True}
    plant(
        "A10",
        "Check to Pinecrest from March never cleared the bank (stale / possibly fictitious)",
        "T10",
        [t],
    )

    t = L.deposit(
        "40", dt.date(2026, 4, 17), "Utility Billing Collections", "40-4120", 3420.15, "Tap fees"
    )
    L.bank_overrides[t] = {"amount": 3240.15}
    plant(
        "A11",
        "Tap fee deposit recorded as $3,420.15 but bank shows $3,240.15 (transposition)",
        "T10",
        [t],
    )

    plant(
        "A12",
        "Street Fund repairs over budget by ~18% (even after the 'Move repairs' entry)",
        "T11",
        [],
        {"fund": "20", "account_code": "20-5500"},
    )

    L.txns.sort(key=lambda x: (x["date"], x["trans_no"]))
    L.number_checks()
    missing = next(x for x in L.txns if x["trans_no"] == gap_txn)["missing_before"]
    key.insert(
        2,
        dict(
            id="A03",
            title=f"Check #{missing} missing from the General Fund sequence",
            expected_test="T02",
            trans_nos=[],
            check_no=missing,
        ),
    )
    return L, key


# ---------------------------------------------------------------- writers
def fmt_money(v: float) -> str:
    return "" if v == 0 else f"{v:,.2f}"


def write_gl(L: Ledger, path: Path):
    by_acct = defaultdict(list)
    for t in L.txns:
        for i, (acct, dr, cr) in enumerate(t["lines"]):
            others = [a for j, (a, _, _) in enumerate(t["lines"]) if j != i]
            split = f"{others[0]} · {ACCOUNTS[others[0]]}" if len(others) == 1 else "-SPLIT-"
            by_acct[acct].append((t, dr, cr, split))
    header = [
        "",
        "Trans #",
        "Type",
        "Entered/Last Modified",
        "Last modified by",
        "Date",
        "Num",
        "Name",
        "Memo",
        "Split",
        "Debit",
        "Credit",
        "Balance",
    ]
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow([TOWN])
        w.writerow(["General Ledger"])
        w.writerow(["As of September 30, 2026"])
        w.writerow([])
        w.writerow(header)
        for acct in sorted(by_acct):
            label = f"{acct} · {ACCOUNTS[acct]}"
            w.writerow([label] + [""] * (len(header) - 1))
            bal = OPENING.get(acct[:2], 0.0) if acct.endswith("1010") else 0.0
            tot_dr = tot_cr = 0.0
            for t, dr, cr, split in by_acct[acct]:
                bal += dr - cr
                tot_dr += dr
                tot_cr += cr
                w.writerow(
                    [
                        "",
                        t["trans_no"],
                        t["type"],
                        t["entered"],
                        t["user"],
                        t["date"].strftime("%m/%d/%Y"),
                        t["num"],
                        t["name"],
                        t["memo"],
                        split,
                        fmt_money(dr),
                        fmt_money(cr),
                        f"{bal:,.2f}",
                    ]
                )
            w.writerow(
                [f"Total {label}"]
                + [""] * 9
                + [fmt_money(tot_dr), fmt_money(tot_cr), f"{bal:,.2f}"]
            )
        w.writerow(["TOTAL"] + [""] * 12)


def write_masters(out: Path):
    with (out / "vendors.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Vendor", "Address", "City", "State", "Phone", "Created"])
        for v in VENDORS:
            w.writerow([v[0], v[1], v[2], "MS", v[3], v[4]])
    with (out / "employees.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Employee", "Title", "Address", "City", "State", "Phone"])
        for e in EMPLOYEES:
            w.writerow([e[0], e[1], e[2], e[3], "MS", e[4]])


def write_budget(L: Ledger, out: Path):
    actual = defaultdict(float)
    for t in L.txns:
        for acct, dr, cr in t["lines"]:
            if acct[3] == "5":
                actual[acct] += dr - cr
    rng = random.Random(7)
    with (out / "budget.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Fund", "Account", "Description", "Adopted Budget"])
        for acct in sorted(actual):
            if acct == "20-5500":
                b = actual[acct] / 1.18  # planted overrun
            else:
                b = actual[acct] * rng.uniform(1.03, 1.25)
            b = round(b / 100) * 100
            w.writerow([FUNDS[acct[:2]], acct, ACCOUNTS[acct], f"{b:,.2f}"])


def bank_items(L: Ledger, fund: str) -> list[dict]:
    cash = CASH[fund][0]
    rng = random.Random(int(fund) * 101)
    items = []
    for t in L.txns:
        ov = L.bank_overrides.get(t["trans_no"], {})
        if ov.get("skip"):
            continue
        for acct, dr, cr in t["lines"]:
            if acct != cash or (dr == 0 and cr == 0):
                continue
            amount = ov.get("amount", dr - cr)
            if t["type"] == "Deposit":
                lag, desc = rng.choice([0, 0, 1]), "DEPOSIT"
            elif t["num"] == "EFT":
                lag, desc = 0, "ACH DEBIT PAYGULF PAYROLL"
            elif t["num"] == "":
                lag, desc = 0, "SERVICE CHARGE"
            else:
                lag, desc = rng.randint(2, 12), f"CHECK {t['num']}"
            bd = t["date"] + dt.timedelta(days=lag)
            while bd.weekday() >= 5:
                bd += dt.timedelta(days=1)
            items.append(dict(date=bd, desc=desc, amount=round(amount, 2)))
    items += L.bank_only.get(fund, [])
    items = [i for i in items if i["date"] <= FY_END]
    items.sort(key=lambda i: (i["date"], i["amount"] > 0))
    return items


def write_bank_pdf(L: Ledger, fund: str, path: Path):
    from reportlab.lib.pagesizes import letter
    from reportlab.pdfgen import canvas

    items = bank_items(L, fund)
    acct_label = {"10": "General Fund Operating", "20": "Street Fund", "40": "Water & Sewer Fund"}[
        fund
    ]
    last4 = CASH[fund][2]
    c = canvas.Canvas(str(path), pagesize=letter)
    W, H = letter
    bal = OPENING[fund]

    def page_header(page):
        c.setFont("Helvetica-Bold", 14)
        c.drawString(50, H - 50, BANK)
        c.setFont("Helvetica", 9)
        c.drawString(50, H - 66, f"Account Holder: {TOWN} - {acct_label}")
        c.drawString(50, H - 78, f"Account Number: ******{last4}")
        c.drawString(50, H - 90, f"Statement Period: 10/01/2025 - 09/30/2026    Page {page}")
        c.setFont("Helvetica-Bold", 9)
        c.drawString(50, H - 115, "Date")
        c.drawString(120, H - 115, "Description")
        c.drawRightString(450, H - 115, "Amount")
        c.drawRightString(550, H - 115, "Balance")
        c.setFont("Helvetica", 9)

    page = 1
    page_header(page)
    y = H - 132
    c.drawString(50, y, f"Beginning Balance {OPENING[fund]:,.2f}")
    y -= 14
    for it in items:
        if y < 60:
            c.showPage()
            page += 1
            page_header(page)
            y = H - 132
        bal += it["amount"]
        c.drawString(50, y, it["date"].strftime("%m/%d/%Y"))
        c.drawString(120, y, it["desc"])
        c.drawRightString(450, y, f"{it['amount']:,.2f}")
        c.drawRightString(550, y, f"{bal:,.2f}")
        y -= 13
    if y < 80:
        c.showPage()
        page += 1
        page_header(page)
        y = H - 132
    c.setFont("Helvetica-Bold", 9)
    c.drawString(50, y - 6, f"Ending Balance {bal:,.2f}")
    c.save()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="sample_data")
    ap.add_argument("--seed", type=int, default=42)
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    L, key = build(a.seed)
    write_gl(L, out / "general_ledger.csv")
    write_masters(out)
    write_budget(L, out)
    for f in CASH:
        write_bank_pdf(L, f, out / f"bank_{CASH[f][2]}.pdf")
    meta = dict(
        client=TOWN,
        fiscal_year_start=str(FY_START),
        fiscal_year_end=str(FY_END),
        approval_threshold=5000.0,
        anomalies=key,
    )
    (out / "answer_key.json").write_text(json.dumps(meta, indent=2))
    print(f"Wrote {len(L.txns)} transactions and {len(key)} planted anomalies to {out}/")


if __name__ == "__main__":
    main()
