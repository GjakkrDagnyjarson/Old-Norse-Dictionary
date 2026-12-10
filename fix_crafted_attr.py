import sqlite3, shutil, gzip

conn = sqlite3.connect("opt.db")
cur = conn.cursor()

cur.execute("""
    UPDATE lemmas
    SET zoega_def = '',
        cleasby_def = '',
        onp_def = '',
        wikt_def = '[CRAFTED] v. (afserðr, afsarð, afsurðu, afsorðinn) to fuck off, depart abruptly. Crafted from attested Old Norse elements (af- ''off, away'' + Class III strong verb serða), inflected with early Old Norse -it endings.'
    WHERE headword = 'afserða'
""")

cur.execute("""
    UPDATE lemmas
    SET zoega_def = '',
        cleasby_def = '',
        onp_def = '',
        wikt_def = '[CRAFTED] adj. (pp. of afserða) fucked off, departed, gone away. Crafted from attested Old Norse elements (af- + past participle sorðinn of serða), declining across all strong and weak adjective cases and genders.'
    WHERE headword = 'afsorðinn'
""")

conn.commit()
conn.close()

with open("opt.db", "rb") as fin, gzip.open("old_norse_db.gz", "wb") as fout:
    shutil.copyfileobj(fin, fout)

app = open("app.js").read()
old_line = "${r.wikt_def ? `<div><div class=\"sec-head\">WIKTIONARY (CC BY-SA 3.0)</div><div class=\"sec-body\">${fmtRawDef(r.wikt_def)}</div></div>` : ''}"
new_line = "${r.wikt_def ? (r.wikt_def.startsWith('[CRAFTED]') ? `<div><div class=\"sec-head\">CRAFTED OLD NORSE (NÝYRÐI)</div><div class=\"sec-body\">${fmtRawDef(r.wikt_def.replace(/^\\[CRAFTED\\]\\s*/, ''))}</div></div>` : `<div><div class=\"sec-head\">WIKTIONARY (CC BY-SA 3.0)</div><div class=\"sec-body\">${fmtRawDef(r.wikt_def)}</div></div>`) : ''}"
assert old_line in app, "wikt_def line not found"
app = app.replace(old_line, new_line, 1)
open("app.js", "w").write(app)
print("Updated crafted provenance header cleanly!")
