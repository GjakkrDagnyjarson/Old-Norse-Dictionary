import subprocess, re

# 1. Add dagnyjarson_def to openEntry SELECT in app.js
app = open("app.js").read()
app = re.sub(
    r"SELECT\s+id,\s*headword,\s*pos,\s*gender,\s*zoega_def,\s*cleasby_def,\s*onp_def,\s*wikt_def",
    "SELECT id, headword, pos, gender, zoega_def, cleasby_def, onp_def, wikt_def, dagnyjarson_def",
    app
)
open("app.js", "w").write(app)

# 2. Check all <script> blocks in index.html using node --check
html = open("index.html").read()
lines = html.splitlines()
print("index.html lines 1912-1925:")
for idx in range(1911, min(len(lines), 1925)):
    print(f"{idx+1}: {lines[idx]}")

scripts = re.findall(r"<script[^>]*>(.*?)</script>", html, flags=re.S)
for i, sc in enumerate(scripts):
    if not sc.strip():
        continue
    tmp = f"/tmp/sc_{i}.js"
    open(tmp, "w").write(sc)
    res = subprocess.run(["node", "--check", tmp], capture_output=True, text=True)
    if res.returncode != 0:
        print(f"Script block {i} syntax error:\n{res.stderr}")
    else:
        print(f"Script block {i}: OK")
