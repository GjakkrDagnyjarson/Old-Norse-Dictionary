import sqlite3, shutil, gzip

conn = sqlite3.connect("opt.db")
cur = conn.cursor()

entries = [
    {
        "headword": "þjúlsa",
        "pos": "noun • f.",
        "dagnyjarson_def": """f. (-u, -ur) pulse, rhythmic surge or throb of blood. Crafted from attested Old Norse root þjót- ('to surge, rush, throb') + derivational suffix -sa.""",
        "forms": [
            ("þjúlsa",     "NOM", "SG", "INDEF"),
            ("þjúlsan",    "NOM", "SG", "DEF"),
            ("þjúlsu",     "ACC", "SG", "INDEF"),
            ("þjúlsuna",   "ACC", "SG", "DEF"),
            ("þjúlsu",     "DAT", "SG", "INDEF"),
            ("þjúlsunni",  "DAT", "SG", "DEF"),
            ("þjúlsu",     "GEN", "SG", "INDEF"),
            ("þjúlsunnar", "GEN", "SG", "DEF"),
            ("þjúlsur",    "NOM", "PL", "INDEF"),
            ("þjúlsurnar", "NOM", "PL", "DEF"),
            ("þjúlsur",    "ACC", "PL", "INDEF"),
            ("þjúlsurnar", "ACC", "PL", "DEF"),
            ("þjúlsum",    "DAT", "PL", "INDEF"),
            ("þjúlsunum",  "DAT", "PL", "DEF"),
            ("þjúlsna",    "GEN", "PL", "INDEF"),
            ("þjúlsnanna", "GEN", "PL", "DEF"),
        ]
    },
    {
        "headword": "innsýkja",
        "pos": "verb (weak II)",
        "dagnyjarson_def": """v. (innsýki, innsýkta, innsýktr) to infect; umbrella term for spreading sickness, wound-blight, poison, or taint into a body or mind. Crafted from attested Old Norse words (inn 'in, into' + sýkja 'to sicken, afflict').""",
        "forms": [
            ("innsýki",    "PRES", "1SG", "VERB"),
            ("innsýkir",   "PRES", "2SG", "VERB"),
            ("innsýkir",   "PRES", "3SG", "VERB"),
            ("innsýkjum",  "PRES", "1PL", "VERB"),
            ("innsýkið",   "PRES", "2PL", "VERB"),
            ("innsýkja",   "PRES", "3PL", "VERB"),
            ("innsýkta",   "PAST", "1SG", "VERB"),
            ("innsýktir",  "PAST", "2SG", "VERB"),
            ("innsýkti",   "PAST", "3SG", "VERB"),
            ("innsýktum",  "PAST", "1PL", "VERB"),
            ("innsýktuð",  "PAST", "2PL", "VERB"),
            ("innsýktu",   "PAST", "3PL", "VERB"),
            ("innsýkjandi","PART", "SG",  "pres"),
            ("innsýktr",   "PART", "SG",  "past"),
            ("innsýkt",    "PART", "SG",  "past"),
        ]
    }
]

for item in entries:
    hw = item["headword"]
    existing = cur.execute("SELECT id FROM lemmas WHERE headword = ?", (hw,)).fetchone()
    if existing:
        lid = existing[0]
        cur.execute("UPDATE lemmas SET normalized_search = ?, pos = ?, dagnyjarson_def = ? WHERE id = ?", (hw, item["pos"], item["dagnyjarson_def"], lid))
    else:
        cur.execute("INSERT INTO lemmas (headword, normalized_search, pos, dagnyjarson_def) VALUES (?, ?, ?, ?)", (hw, hw, item["pos"], item["dagnyjarson_def"]))
        lid = cur.lastrowid
    cur.execute("DELETE FROM wordforms WHERE lemma_id = ?", (lid,))
    cur.executemany(
        "INSERT INTO wordforms (lemma_id, form, normalized_form, case_name, number, definiteness) VALUES (?, ?, ?, ?, ?, ?)",
        [(lid, f, f, c, n, d) for (f, c, n, d) in item["forms"]]
    )
    print(f"Saved {hw} (id={lid}) with {len(item['forms'])} forms")

conn.commit()
conn.close()

with open("opt.db", "rb") as f_in, gzip.open("old_norse_db.gz", "wb") as f_out:
    shutil.copyfileobj(f_in, f_out)
print("Compressed old_norse_db.gz successfully!")
