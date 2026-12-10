import re, subprocess, os

s = open("index.html").read()
s = re.sub(r'style\.cssText\s*=\s*[\'"]1796802315text\s*=\s*[\'"]([^\'"]+)[\'"][\'"]', r"style.cssText = '\1'", s)
open("index.html", "w").write(s)

scripts = re.findall(r"<script[^>]*>(.*?)</script>", s, flags=re.S)
for i, sc in enumerate(scripts):
    if not sc.strip():
        continue
    open("_sc.js", "w").write(sc)
    r = subprocess.run(["node", "--check", "_sc.js"], capture_output=True, text=True)
    assert r.returncode == 0, f"Script {i} failed:\n{r.stderr}"
if os.path.exists("_sc.js"):
    os.remove("_sc.js")
print("ALL index.html SCRIPTS 100% CLEAN!")
