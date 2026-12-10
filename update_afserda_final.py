import sqlite3, shutil, gzip

conn = sqlite3.connect("opt.db")
cur = conn.cursor()
cur.execute("""
    UPDATE lemmas
    SET dagnyjarson_def = 'v. (afserðr, afsarð, afsurðu, afsorðinn) to fuck off. Crafted from attested Old Norse words (af- ''off, away'' + Class III strong verb serða), inflected with early Old Norse -it endings.'
    WHERE headword = 'afserða'
""")
conn.commit()
conn.close()

with open("opt.db", "rb") as fin, gzip.open("old_norse_db.gz", "wb") as fout:
    shutil.copyfileobj(fin, fout)

app = open("app.js").read()
old_s = "r.zoega_def || r.cleasby_def || r.onp_def || r.wikt_def ?"
new_s = "r.zoega_def || r.cleasby_def || r.onp_def || r.wikt_def || r.dagnyjarson_def ?"
assert old_s in app, "Condition not found"
app = app.replace(old_s, new_s, 1)
open("app.js", "w").write(app)
print("Updated afserða definition and wired FULL SCHOLARLY SOURCES!")
