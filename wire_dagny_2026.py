import sqlite3, shutil, gzip

# 1. Update opt.db entries with clean wording ("Crafted from attested Old Norse words...")
conn = sqlite3.connect("opt.db")
cur = conn.cursor()

cur.execute("""
    UPDATE lemmas
    SET zoega_def = '', cleasby_def = '', onp_def = '', wikt_def = '',
        dagnyjarson_def = 'v. (afserðr, afsarð, afsurðu, afsorðinn) to fuck off, depart abruptly. Crafted from attested Old Norse words (af- ''off, away'' + Class III strong verb serða), inflected with early Old Norse -it endings.'
    WHERE headword = 'afserða'
""")

cur.execute("""
    UPDATE lemmas
    SET zoega_def = '', cleasby_def = '', onp_def = '', wikt_def = '',
        dagnyjarson_def = 'adj. (pp. of afserða) fucked off, departed, gone away. Crafted from attested Old Norse words (af- + past participle sorðinn of serða), declining across all strong and weak adjective cases and genders.'
    WHERE headword = 'afsorðinn'
""")

conn.commit()
conn.close()

with open("opt.db", "rb") as fin, gzip.open("old_norse_db.gz", "wb") as fout:
    shutil.copyfileobj(fin, fout)

# 2. Update app.js:
# - Make simplifyDef(r) use r.dagnyjarson_def (stripping the "Crafted from..." note from MEANING bullets so MEANING shows pure definitions)
# - Open FULL SCHOLARLY SOURCES when r.dagnyjarson_def is present
# - Display header DAGNÝJARSON (2026)
app = open("app.js").read()

old_raw = "let raw = r.zoega_def || r.cleasby_def || r.wikt_def || r.onp_def || '';"
new_raw = "let raw = r.zoega_def || r.cleasby_def || r.wikt_def || r.onp_def || (r.dagnyjarson_def ? r.dagnyjarson_def.replace(/Crafted from attested Old Norse words.*$/i, '') : '');"
assert old_raw in app, "simplifyDef raw line not found"
app = app.replace(old_raw, new_raw, 1)

old_cond = "${r.zoega_def || r.cleasby_def || r.onp_def || r.wikt_def ? `"
new_cond = "${r.zoega_def || r.cleasby_def || r.onp_def || r.wikt_def || r.dagnyjarson_def ? `"
assert old_cond in app, "FULL SCHOLARLY SOURCES condition not found"
app = app.replace(old_cond, new_cond, 1)

app = app.replace("DAGNÝJARSON — CRAFTED OLD NORSE (NÝYRÐI)", "DAGNÝJARSON (2026)")

open("app.js", "w").write(app)
print("Updated MEANING and DAGNÝJARSON (2026) cleanly!")
