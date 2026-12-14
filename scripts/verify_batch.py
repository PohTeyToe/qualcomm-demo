# Reads [{code, tests}] as JSON on stdin, prints the verifier's result for each.
import json, sys, os, platform
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "py"))
from verifier import verify
jobs = json.load(sys.stdin)
print(json.dumps({"python": platform.python_version(), "results": [verify(j["code"], j["tests"]) for j in jobs]}))
