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
    """Reads ?year=2025 from the URL. Returns (sql_fragment, params). 'all' = no filter."""
    year = request.args.get("year", "all")
    if year.isdigit():
        return " WHERE year = ? ", (int(year),)
    return "", ()


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/years")
def api_years():
    rows = query("SELECT DISTINCT year FROM sales ORDER BY year")
    return jsonify([r["year"] for r in rows])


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


if __name__ == "__main__":
    app.run(debug=True)
