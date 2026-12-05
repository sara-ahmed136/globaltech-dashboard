"""
generate_data.py
Builds the SQLite database for "GlobalTech Electronics" (fictional multinational)
and exports every table to Excel (for the report snapshots).

Run:  python generate_data.py
Output: globaltech.db, globaltech_data.xlsx
"""
import os
import random
import sqlite3

import numpy as np
import pandas as pd

random.seed(42)
np.random.seed(42)

DB_FILE = "globaltech.db"
XLSX_FILE = "globaltech_data.xlsx"

# --------------------------------------------------------------------------
# 1. Master data (what the "client" provides)
# --------------------------------------------------------------------------
# branch_id, name, country, region, lat, lon, opening_year, size multiplier
BRANCHES = [
    (1, "Cairo",    "Egypt",          "Middle East & Africa", 30.04,  31.24, 2010, 1.00),
    (2, "Dubai",    "UAE",            "Middle East & Africa", 25.20,  55.27, 2012, 1.35),
    (3, "London",   "United Kingdom", "Europe",               51.51,  -0.13, 2008, 1.50),
    (4, "Berlin",   "Germany",        "Europe",               52.52,  13.40, 2013, 1.20),
    (5, "New York", "USA",            "North America",        40.71, -74.01, 2009, 1.80),
    (6, "Toronto",  "Canada",         "North America",        43.65, -79.38, 2015, 0.90),
    (7, "Tokyo",    "Japan",          "Asia Pacific",         35.68, 139.69, 2011, 1.40),
    (8, "Sydney",   "Australia",      "Asia Pacific",         -33.87, 151.21, 2016, 0.85),
]

# product_id, name, category, unit_price, unit_cost (USD)
PRODUCTS = [
    (1,  "Nova X Smartphone",    "Smartphones", 899, 610),
    (2,  "Nova Lite Smartphone", "Smartphones", 449, 300),
    (3,  "Nova Pro Max",         "Smartphones", 1199, 820),
    (4,  "AeroBook 14",          "Laptops",     1099, 780),
    (5,  "AeroBook Pro 16",      "Laptops",     1799, 1290),
    (6,  "AeroBook Air",         "Laptops",     899, 640),
    (7,  "Pulse Tablet 10",      "Tablets",     499, 340),
    (8,  "Pulse Tablet Pro",     "Tablets",     799, 560),
    (9,  "Pulse Mini",           "Tablets",     329, 225),
    (10, "Wave Earbuds",         "Accessories", 129, 62),
    (11, "Wave Headphones",      "Accessories", 249, 130),
    (12, "PowerBank 20K",        "Accessories", 49, 24),
    (13, "Fast Charger 65W",     "Accessories", 39, 17),
    (14, "Smart Watch S2",       "Wearables",   299, 175),
    (15, "Smart Watch Ultra",    "Wearables",   549, 340),
    (16, "FitBand 5",            "Wearables",   89, 45),
]

ROLES = [("Sales Associate", 14000), ("Senior Sales", 22000), ("Technician", 18000),
         ("Marketing", 24000), ("Accountant", 26000), ("Store Manager", 48000)]

# Branch-specific taste per category (relative weights)
CAT_PREF = {
    "Cairo":    {"Smartphones": 1.4, "Laptops": 0.8, "Tablets": 0.9, "Accessories": 1.3, "Wearables": 0.7},
    "Dubai":    {"Smartphones": 1.1, "Laptops": 1.0, "Tablets": 0.9, "Accessories": 0.9, "Wearables": 1.5},
    "London":   {"Smartphones": 1.0, "Laptops": 1.3, "Tablets": 1.0, "Accessories": 1.0, "Wearables": 1.0},
    "Berlin":   {"Smartphones": 0.9, "Laptops": 1.4, "Tablets": 1.0, "Accessories": 1.0, "Wearables": 0.9},
    "New York": {"Smartphones": 1.3, "Laptops": 1.1, "Tablets": 1.0, "Accessories": 1.1, "Wearables": 1.2},
    "Toronto":  {"Smartphones": 1.0, "Laptops": 1.1, "Tablets": 1.2, "Accessories": 1.0, "Wearables": 0.9},
    "Tokyo":    {"Smartphones": 1.0, "Laptops": 1.0, "Tablets": 1.3, "Accessories": 1.2, "Wearables": 1.4},
    "Sydney":   {"Smartphones": 1.1, "Laptops": 0.9, "Tablets": 0.9, "Accessories": 1.0, "Wearables": 1.1},
}

# Base monthly units for a "1.0" branch & "1.0" product, popularity per product
POPULARITY = {1: 1.2, 2: 1.6, 3: 0.8, 4: 1.0, 5: 0.5, 6: 1.1, 7: 1.0, 8: 0.6, 9: 0.9,
              10: 2.2, 11: 1.2, 12: 2.8, 13: 3.0, 14: 1.0, 15: 0.5, 16: 1.8}
# Price-sensitive: expensive items sell fewer units automatically via POPULARITY.

# Seasonality by month (Nov/Dec holiday peak, summer dip)
SEASON = {1: 0.85, 2: 0.85, 3: 0.95, 4: 0.95, 5: 1.0, 6: 0.95,
          7: 0.9, 8: 0.95, 9: 1.05, 10: 1.1, 11: 1.45, 12: 1.5}

YEARS = [2024, 2025, 2026]
YEARLY_GROWTH = {2024: 1.00, 2025: 1.12, 2026: 1.22}


# --------------------------------------------------------------------------
# 2. Build DataFrames
# --------------------------------------------------------------------------
def build_branches():
    return pd.DataFrame(
        [(b[0], b[1], b[2], b[3], b[4], b[5], b[6]) for b in BRANCHES],
        columns=["branch_id", "name", "country", "region", "lat", "lon", "opening_year"])


def build_products():
    return pd.DataFrame(PRODUCTS, columns=["product_id", "name", "category", "unit_price", "unit_cost"])


def build_employees():
    rows, emp_id = [], 1
    for b in BRANCHES:
        n_emp = int(round(12 * b[7] + random.randint(-1, 3)))   # headcount ~ branch size
        for i in range(n_emp):
            role, base = ROLES[0] if i > 0 else ROLES[-1]          # first one is manager
            if i > 0:
                role, base = random.choice(ROLES[:-1])
            salary = round(base * random.uniform(0.9, 1.15), -2)
            rows.append((emp_id, b[0], f"Employee {emp_id:03d}", role, salary))
            emp_id += 1
    return pd.DataFrame(rows, columns=["employee_id", "branch_id", "full_name", "role", "monthly_salary"])


def build_sales():
    cat_of = {p[0]: p[2] for p in PRODUCTS}
    rows, sale_id = [], 1
    for y in YEARS:
        for m in range(1, 13):
            for b in BRANCHES:
                for p in PRODUCTS:
                    mean_units = (
                        18 * b[7] * POPULARITY[p[0]]
                        * CAT_PREF[b[1]][cat_of[p[0]]]
                        * SEASON[m] * YEARLY_GROWTH[y]
                    )
                    units = max(0, int(np.random.normal(mean_units, mean_units * 0.18)))
                    # Occasional shock month to give the anomaly-detection feature something to find
                    if random.random() < 0.004:
                        units = int(units * 0.35)
                    discount = random.choice([0, 0, 0, 0.03, 0.05, 0.10])
                    revenue = round(units * p[3] * (1 - discount), 2)
                    cost = round(units * p[4], 2)
                    rows.append((sale_id, f"{y}-{m:02d}-01", y, m, b[0], p[0],
                                 units, revenue, cost, round(revenue - cost, 2)))
                    sale_id += 1
    return pd.DataFrame(rows, columns=["sale_id", "sale_date", "year", "month", "branch_id",
                                       "product_id", "quantity", "revenue", "cost", "profit"])


def build_targets(sales):
    """Yearly revenue target per branch = actual * random factor (so some meet it, some miss)."""
    actual = sales.groupby(["branch_id", "year"])["revenue"].sum().reset_index()
    actual["target_revenue"] = (actual["revenue"] * np.random.uniform(0.88, 1.12, len(actual))).round(-3)
    actual = actual.drop(columns="revenue")
    actual.insert(0, "target_id", range(1, len(actual) + 1))
    return actual


# --------------------------------------------------------------------------
# 3. SQL schema (relational, with FKs, indexes and views)
# --------------------------------------------------------------------------
SCHEMA = """
PRAGMA foreign_keys = ON;

CREATE TABLE branches (
    branch_id     INTEGER PRIMARY KEY,
    name          TEXT NOT NULL UNIQUE,
    country       TEXT NOT NULL,
    region        TEXT NOT NULL,
    lat           REAL NOT NULL,
    lon           REAL NOT NULL,
    opening_year  INTEGER NOT NULL
);

CREATE TABLE products (
    product_id  INTEGER PRIMARY KEY,
    name        TEXT NOT NULL UNIQUE,
    category    TEXT NOT NULL,
    unit_price  REAL NOT NULL CHECK (unit_price > 0),
    unit_cost   REAL NOT NULL CHECK (unit_cost > 0)
);

CREATE TABLE employees (
    employee_id    INTEGER PRIMARY KEY,
    branch_id      INTEGER NOT NULL REFERENCES branches(branch_id),
    full_name      TEXT NOT NULL,
    role           TEXT NOT NULL,
    monthly_salary REAL NOT NULL
);

CREATE TABLE sales (
    sale_id     INTEGER PRIMARY KEY,
    sale_date   TEXT NOT NULL,                 -- first day of month, YYYY-MM-DD
    year        INTEGER NOT NULL,
    month       INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
    branch_id   INTEGER NOT NULL REFERENCES branches(branch_id),
    product_id  INTEGER NOT NULL REFERENCES products(product_id),
    quantity    INTEGER NOT NULL,
    revenue     REAL NOT NULL,
    cost        REAL NOT NULL,
    profit      REAL NOT NULL
);

CREATE TABLE targets (
    target_id      INTEGER PRIMARY KEY,
    branch_id      INTEGER NOT NULL REFERENCES branches(branch_id),
    year           INTEGER NOT NULL,
    target_revenue REAL NOT NULL,
    UNIQUE (branch_id, year)
);

CREATE INDEX idx_sales_branch  ON sales(branch_id);
CREATE INDEX idx_sales_product ON sales(product_id);
CREATE INDEX idx_sales_period  ON sales(year, month);

-- Views used by the Flask API (aggregation is done in SQL, not in JavaScript)
CREATE VIEW v_sales_detail AS
SELECT s.sale_id, s.sale_date, s.year, s.month,
       b.branch_id, b.name AS branch, b.country, b.region,
       p.product_id, p.name AS product, p.category,
       s.quantity, s.revenue, s.cost, s.profit
FROM sales s
JOIN branches b ON b.branch_id = s.branch_id
JOIN products p ON p.product_id = s.product_id;

CREATE VIEW v_monthly_sales AS
SELECT year, month, branch_id, branch,
       SUM(quantity) AS units, SUM(revenue) AS revenue, SUM(profit) AS profit
FROM v_sales_detail
GROUP BY year, month, branch_id;

CREATE VIEW v_branch_summary AS
SELECT b.branch_id, b.name AS branch, b.country, b.region, b.lat, b.lon,
       (SELECT COUNT(*) FROM employees e WHERE e.branch_id = b.branch_id) AS num_employees,
       SUM(d.revenue) AS revenue, SUM(d.profit) AS profit, SUM(d.quantity) AS units,
       ROUND(100.0 * SUM(d.profit) / SUM(d.revenue), 2) AS margin_pct
FROM branches b
JOIN v_sales_detail d ON d.branch_id = b.branch_id
GROUP BY b.branch_id;
"""


# --------------------------------------------------------------------------
# 4. Main
# --------------------------------------------------------------------------
def main():
    branches, products = build_branches(), build_products()
    employees, sales = build_employees(), build_sales()
    targets = build_targets(sales)

    if os.path.exists(DB_FILE):
        os.remove(DB_FILE)
    con = sqlite3.connect(DB_FILE)
    con.executescript(SCHEMA)
    for name, df in [("branches", branches), ("products", products), ("employees", employees),
                     ("sales", sales), ("targets", targets)]:
        df.to_sql(name, con, if_exists="append", index=False)
    con.commit()

    print("Row counts:")
    for t in ["branches", "products", "employees", "sales", "targets"]:
        print(f"  {t:10s} {con.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0]}")
    print("\nBranch summary (view v_branch_summary):")
    print(pd.read_sql("SELECT branch, num_employees, ROUND(revenue/1e6,2) AS rev_M, "
                      "ROUND(profit/1e6,2) AS profit_M, margin_pct FROM v_branch_summary "
                      "ORDER BY revenue DESC", con).to_string(index=False))
    con.close()

    # Excel export (one sheet per table) -> screenshots for the PDF report
    with pd.ExcelWriter(XLSX_FILE, engine="openpyxl") as xw:
        for name, df in [("Branches", branches), ("Products", products), ("Employees", employees),
                         ("Sales", sales), ("Targets", targets)]:
            df.to_excel(xw, sheet_name=name, index=False)
            ws = xw.sheets[name]
            for col in ws.columns:
                width = max(len(str(c.value)) if c.value is not None else 0 for c in col[:200])
                ws.column_dimensions[col[0].column_letter].width = min(width + 3, 30)
    print(f"\nCreated {DB_FILE} and {XLSX_FILE}")


if __name__ == "__main__":
    main()
