# The editor's test runner. The same file runs in the browser (Pyodide, in a worker)
# and at build time (scripts/bake.py, CPython), so both give the same results.
#
# Feedback wording for syntax errors, failed asserts and wrong arguments follows the
# paper's Boxes 1 to 4 (arXiv 2507.05065v1). Wording for other error kinds, and for
# code that fails while it is being defined, is this demo's own.
import traceback


def _only(e):
    return "".join(traceback.format_exception_only(type(e), e)).rstrip()


def verify(code, tests):
    tests = list(tests)
    n = len(tests)
    try:
        compiled = compile(code, "<string>", "exec")
    except SyntaxError as e:
        return {
            "kind": "syntax",
            "passed": [False] * n,
            "feedback": "The syntax of the proposed solution was not correct. Here is the stack trace:\n" + _only(e),
        }
    g = {"__name__": "__candidate__"}
    try:
        exec(compiled, g)
    except Exception as e:
        return {
            "kind": "define",
            "passed": [False] * n,
            "feedback": "The code failed before any test ran. Here is the error:\n" + _only(e),
        }
    passed = []
    lines = []
    for i, t in enumerate(tests, 1):
        try:
            exec(t, g)
            passed.append(True)
        except AssertionError:
            passed.append(False)
            lines.append("Test number %d was not successful!\nThe code of the failed test was:\n%s" % (i, t))
        except TypeError as e:
            passed.append(False)
            msg = "You defined the function with the wrong number, or wrong type, of arguments. Here is the stack_trace:\n" + _only(e)
            if msg not in lines:
                lines.append(msg)
        except Exception as e:
            passed.append(False)
            lines.append("Test number %d raised an error:\n%s" % (i, _only(e)))
    kind = "pass" if all(passed) else "fail"
    return {"kind": kind, "passed": passed, "feedback": "\n".join(lines)}


def call(code, fname, arg):
    g = {"__name__": "__candidate__"}
    try:
        exec(compile(code, "<string>", "exec"), g)
        return {"ok": True, "value": g[fname](arg)}
    except Exception as e:
        return {"ok": False, "value": _only(e)}
