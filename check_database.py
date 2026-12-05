import sqlite3

c = sqlite3.connect("globaltech.db")

tables = ["branches", "products", "employees", "sales", "targets"]

# 1. Count records
print("===== RECORD COUNTS =====")

for table in tables:
    count = c.execute(
        "SELECT COUNT(*) FROM " + table
    ).fetchone()[0]

    print(table, ":", count, "records")


# 2. Check NULL values
print("\n===== NULL VALUES =====")

for table in tables:
    columns = c.execute(
        "PRAGMA table_info(" + table + ")"
    ).fetchall()

    for column in columns:
        col = column[1]

        sql = 'SELECT COUNT(*) FROM "' + table + \
              '" WHERE "' + col + '" IS NULL'

        null_count = c.execute(sql).fetchone()[0]

        if null_count > 0:
            print(table, "-", col, ":", null_count, "NULL values")


# 3. Check foreign keys
print("\n===== FOREIGN KEY CHECK =====")

for table in tables:
    result = c.execute(
        "PRAGMA foreign_key_check(" + table + ")"
    ).fetchall()

    if result:
        print(table, ":", result)
    else:
        print(table, ": OK")


# 4. Database integrity
print("\n===== DATABASE INTEGRITY =====")

print(c.execute("PRAGMA integrity_check").fetchone()[0])

c.close()