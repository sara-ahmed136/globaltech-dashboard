"""
app.py - Flask backend for the GlobalTech dashboard.
All aggregation is done in SQL (views in globaltech.db); the browser only draws charts.

Run:  python app.py      then open  http://127.0.0.1:5000
"""
import os
import sqlite3

from flask import Flask, jsonify, render_template, request

app = Flask(__name__)
DB_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "globaltech.db")


def query(sql, params=()):
    """Run a SELECT and return a list of dicts (JSON-friendly)."""
    con = sqlite3.connect(DB_FILE)
    con.row_factory = sqlite3.Row
    try:
        return [dict(row) for row in con.execute(sql, params).fetchall()]
    finally:
        con.close()


def year_clause():
    """Builds the WHERE part from the URL filters. Returns (sql_fragment, params).
    ?year=2025   -> only that year      (default 'all')
    ?region=Europe -> only that region  (default 'all')
    Filters can be combined: /api/kpis?year=2025&region=Europe
    Values are passed as ? parameters (never pasted into the SQL) to prevent SQL injection."""
    clauses, params = [], []
    year = request.args.get("year", "all")
    if year.isdigit():
        clauses.append("year = ?")
        params.append(int(year))
    region = request.args.get("region", "all")
    if region != "all":
        clauses.append("region = ?")
        params.append(region)
    if clauses:
        return " WHERE " + " AND ".join(clauses) + " ", tuple(params)
    return "", ()


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/years")
def api_years():
    rows = query("SELECT DISTINCT year FROM sales ORDER BY year")
    return jsonify([r["year"] for r in rows])


@app.route("/api/regions")
def api_regions():
    rows = query("SELECT DISTINCT region FROM branches ORDER BY region")
    return jsonify([r["region"] for r in rows])


@app.route("/api/meta")
def api_meta():
    """Lists of branch names and product categories (used for checkboxes and series)."""
    branches = [r["name"] for r in query("SELECT name FROM branches ORDER BY branch_id")]
    categories = [r["category"] for r in query(
        "SELECT category FROM products GROUP BY category ORDER BY MIN(product_id)")]
    return jsonify({"branches": branches, "categories": categories})


@app.route("/api/kpis")
def api_kpis():
    where, params = year_clause()
    row = query(
        "SELECT SUM(revenue) AS revenue, SUM(profit) AS profit, SUM(quantity) AS units, "
        "ROUND(100.0 * SUM(profit) / SUM(revenue), 1) AS margin_pct "
        "FROM v_sales_detail" + where, params)[0]
    return jsonify(row)


@app.route("/api/branch_summary")
def api_branch_summary():
    where, params = year_clause()
    rows = query(
        "SELECT branch, region, SUM(revenue) AS revenue, SUM(profit) AS profit, "
        "SUM(quantity) AS units FROM v_sales_detail" + where +
        " GROUP BY branch_id ORDER BY revenue DESC", params)
    return jsonify(rows)


@app.route("/api/monthly_sales")
def api_monthly_sales():
    """Monthly value per branch, one row per month: {date, Cairo: .., Dubai: .., ...}.
    ?metric=revenue (default) | profit | quantity"""
    metric = request.args.get("metric", "revenue")
    if metric not in ("revenue", "profit", "quantity"):      # whitelist: column names can't be ? params
        metric = "revenue"
    where, params = year_clause()
    rows = query("SELECT year, month, branch, SUM(" + metric + ") AS value FROM v_sales_detail" +
                 where + " GROUP BY year, month, branch_id ORDER BY year, month", params)
    pivot = {}
    for r in rows:
        key = (r["year"], r["month"])
        entry = pivot.setdefault(key, {"date": "%d-%02d-01" % key})
        entry[r["branch"]] = round(r["value"], 2)
    return jsonify(list(pivot.values()))


@app.route("/api/category_by_branch")
def api_category_by_branch():
    """Revenue per category for each branch: {branch, Smartphones: .., Laptops: .., ...}."""
    where, params = year_clause()
    rows = query("SELECT branch, category, SUM(revenue) AS revenue FROM v_sales_detail" +
                 where + " GROUP BY branch_id, category", params)
    pivot = {}
    for r in rows:
        entry = pivot.setdefault(r["branch"], {"branch": r["branch"]})
        entry[r["category"]] = round(r["revenue"], 2)
    out = sorted(pivot.values(),
                 key=lambda d: -sum(v for k, v in d.items() if k != "branch"))
    return jsonify(out)


@app.route("/api/top_products")
def api_top_products():
    """Best products. ?metric=revenue|profit|quantity  ?limit=10  (+ year / region filters)."""
    metric = request.args.get("metric", "revenue")
    if metric not in ("revenue", "profit", "quantity"):
        metric = "revenue"
    limit = request.args.get("limit", "10")
    limit = int(limit) if limit.isdigit() and 1 <= int(limit) <= 50 else 10
    where, params = year_clause()
    rows = query("SELECT product, category, SUM(" + metric + ") AS value FROM v_sales_detail" +
                 where + " GROUP BY product_id ORDER BY value DESC LIMIT ?", params + (limit,))
    return jsonify(rows)


@app.route("/api/employees_vs_profit")
def api_employees_vs_profit():
    """One point per branch: number of employees vs revenue and profit (for the scatter plot)."""
    where, params = year_clause()
    rows = query(
        "SELECT d.branch, d.region, e.num_employees, SUM(d.revenue) AS revenue, SUM(d.profit) AS profit "
        "FROM v_sales_detail d "
        "JOIN (SELECT branch_id, COUNT(*) AS num_employees FROM employees GROUP BY branch_id) e "
        "ON e.branch_id = d.branch_id" + where + " GROUP BY d.branch_id", params)
    return jsonify(rows)


@app.route("/api/targets_vs_actual")
def api_targets_vs_actual():
    """Actual revenue vs yearly target per branch, with achievement percentage."""
    year = request.args.get("year", "all")
    sub, sub_params = "", ()
    if year.isdigit():                                   # targets are stored per year
        sub, sub_params = " AND t.year = ?", (int(year),)
    where, params = year_clause()
    rows = query(
        "SELECT d.branch, d.region, SUM(d.revenue) AS actual, "
        "(SELECT SUM(t.target_revenue) FROM targets t WHERE t.branch_id = d.branch_id" + sub + ") AS target "
        "FROM v_sales_detail d" + where + " GROUP BY d.branch_id ORDER BY actual DESC",
        sub_params + params)
    for r in rows:
        r["achievement_pct"] = round(100.0 * r["actual"] / r["target"], 1) if r["target"] else None
    return jsonify(rows)


@app.route("/api/growth")
def api_growth():
    """Year-over-year revenue growth. ?by=branch (default) | category   (+ ?region= filter).
    Needs several years of data, so the ?year= filter is not used here."""
    column = "category" if request.args.get("by") == "category" else "branch"
    region = request.args.get("region", "all")
    where, params = "", ()
    if region != "all":
        where, params = " WHERE region = ? ", (region,)
    rows = query("SELECT " + column + " AS name, year, SUM(revenue) AS revenue FROM v_sales_detail" +
                 where + " GROUP BY " + column + ", year ORDER BY name, year", params)
    revenue = {}                                          # name -> {year: revenue}
    for r in rows:
        revenue.setdefault(r["name"], {})[r["year"]] = round(r["revenue"], 2)
    out = []
    for name, by_year in revenue.items():
        years = sorted(by_year)
        growth = {}
        for prev, cur in zip(years, years[1:]):           # compare each year with the one before
            growth[str(cur)] = round(100.0 * (by_year[cur] - by_year[prev]) / by_year[prev], 1)
        out.append({"name": name,
                    "revenue": {str(y): by_year[y] for y in years},
                    "growth_pct": growth})
    out.sort(key=lambda d: -d["revenue"][max(d["revenue"])])
    return jsonify(out)


if __name__ == "__main__":
    app.run(debug=True)
