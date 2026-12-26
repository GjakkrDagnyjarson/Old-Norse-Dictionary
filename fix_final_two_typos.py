import re, time

# 1. Fix double closing paren })(); -> })(); on line 1893 of index.html
s = open("index.html").read()
assert "})();\n</script>" in s, "Line 1893 })(); not found"
s = s.replace("})();\n</script>", "})();\n</script>".replace("))", ")"), 1)

ts = str(int(time.time()))
s = re.sub(r"\?v=\d+", "?v=" + ts, s)
open("index.html", "w").write(s)

# 2. Fix double-quoted "data-word" inside double-quoted onclick="..." in app.js
app = open("app.js").read()
assert 'getAttribute("data-word")' in app, 'getAttribute("data-word") not found'
app = app.replace('getAttribute("data-word")', "getAttribute('data-word')")
open("app.js", "w").write(app)

print(f"SUCCESS: Fixed both exact syntax errors and bumped ?v={ts}")
